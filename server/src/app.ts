import {clearRewardStates} from './services/rewardState';
import {monitor,recordWire} from './ws/gateway';
import Fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import { extractClientIp, isLoopbackIp } from './config';
import { verifyAuthToken } from './utils/jwt';
import { runMigrations } from './migrate';
import { prepareIisUpgrade } from './iisUpgrade';
import { scanRoleStorage } from './roleStorageMaintenance';
import { scanHistory } from './historyStorageMaintenance';
import { versionService } from './services/versionService';
import { registerRoutes } from './routes';
import { wsHub } from './ws/wsHub';
import { fieldPresence } from './ws/fieldPresence';
import { townPresence } from './ws/townPresence';
import { startPositionWriter } from './services/positionWriter';
import { drainSettlements } from './services/killSettlement';
import { startCommandCleanup } from './services/commandRetention';
import { startBinlogCheck } from './binlogCheck';
import { recoverMonsterKills } from './services/monsterRewardJournal';

interface RateBucket {
    count: number;
    resetAt: number;
}

function rateLimitForPath(url: string): { max: number; windowMs: number } | null {
    if (url.startsWith('/api/v1/health')) return null;
    if (url.startsWith('/api/v1/auth/login')) return { max: 30, windowMs: 60_000 };
    if (url.startsWith('/api/v1/role/action')) return { max: 180, windowMs: 60_000 };
    if (url.startsWith('/api/v1/role/save')) return { max: 120, windowMs: 60_000 };
    if (url.startsWith('/api/v1/')) return { max: 300, windowMs: 60_000 };
    return null;
}

export async function createServerApp(options: { logger?: boolean } = {}): Promise<FastifyInstance> {
    const verifyUpgrade = await prepareIisUpgrade();
    await runMigrations(async () => {
        const storage = await scanRoleStorage('startup');
        if (storage.changed) console.info('Role storage upgrade verified:', storage.changed, 'roles', storage.sha256);
        const history = await scanHistory('startup');
        if (history.scanned) console.info('History storage upgrade verified:', history);
        await verifyUpgrade?.();
    });
    await versionService.refresh();
    versionService.startPolling();
    wsHub.startReaper();

    const app = Fastify({
        // Do not retain query strings from obsolete URLs or bodies containing credentials.
        logger:options.logger===false?false:{serializers:{req(req){
            return {method:req.method,url:String(req.url).split('?')[0]};
        }}},
        bodyLimit: 512 * 1024,
    });

    const isProd = process.env.NODE_ENV === 'production';
    const rateBuckets = new Map<string, RateBucket>();
    const rateCleanup = setInterval(() => {
        const now = Date.now();
        for (const [k, b] of rateBuckets.entries()) {
            if (b.resetAt <= now) rateBuckets.delete(k);
        }
    }, 60_000);
    rateCleanup.unref?.();

    app.addHook('onRequest', async (req, reply) => {
        const rule = rateLimitForPath(req.url);
        if (!rule) return;
        const ip = extractClientIp(req.ip, req.headers) || 'unknown';
        // Relax loopback rate limits outside production so local test suites can run rapidly.
        if (!isProd && isLoopbackIp(ip)) return;
        const routeGroup = req.url.split('?')[0];
        let subject = `ip:${ip}`;
        const authHeader = req.headers.authorization;
        if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
            const verified = verifyAuthToken(authHeader.slice(7).trim());
            if (verified?.uid) {
                subject = `uid:${verified.uid}`;
            }
        }
        const key = `${subject}:${routeGroup}`;
        const now = Date.now();
        let bucket = rateBuckets.get(key);
        if (!bucket || bucket.resetAt <= now) {
            bucket = { count: 0, resetAt: now + rule.windowMs };
            rateBuckets.set(key, bucket);
        }
        bucket.count += 1;
        if (bucket.count > rule.max) {
            return reply.code(429).send({
                error: 'RATE_LIMITED',
                message: '请求过于频繁，请稍后再试',
            });
        }
    });

    await app.register(cors, {
        origin: true,
        methods: ['GET', 'HEAD', 'POST', 'PUT', 'OPTIONS'],
        allowedHeaders: [
            'Content-Type',
            'Authorization',
            'X-Client-Version',
            'X-Client-Platform',
        ],
    });

    // IIS ARR 3.0 aborts WebSocket connections (1006) when permessage-deflate is negotiated.
    // Keep it disabled by default; opt in via WS_PER_MESSAGE_DEFLATE=true behind Nginx/direct TLS.
    const enableWsDeflate = process.env.WS_PER_MESSAGE_DEFLATE === 'true';
    await app.register(websocket, {
        options: {
            maxPayload: 256 * 1024,
            perMessageDeflate: enableWsDeflate
                ? {
                      threshold: 256,
                      serverNoContextTakeover: true,
                      clientNoContextTakeover: true,
                      zlibDeflateOptions: {
                          level: 2,
                      },
                  }
                : false,
        },
    });

    const stopMonitor=monitor();
    app.addHook('onResponse',async (_req,reply)=>{recordWire(Number(reply.getHeader('content-length')||0)+360);});
    await registerRoutes(app);

    const recoverRewards = () => recoverMonsterKills((userId, result) => {
        wsHub.sendToUser(userId, {
            type: 'role.sync', saveRevision: result.saveRevision, economySnapshot: result.economySnapshot,
        });
    });
    await recoverRewards();
    let recovery: Promise<void> | undefined;
    const stopPositions = startPositionWriter();
    const stopCommandCleanup = startCommandCleanup();
    const stopBinlogCheck = startBinlogCheck(app.log);
    const rewardTimer = setInterval(() => {
        if (!recovery) recovery = recoverRewards().catch(err => app.log.error(err)).finally(() => { recovery = undefined; });
    }, 5000);
    rewardTimer.unref();

    app.addHook('onClose', async () => {
        stopBinlogCheck();
        stopMonitor();
        clearInterval(rateCleanup);
        clearInterval(rewardTimer);
        versionService.stopPolling();
        wsHub.closeAll(1001, 'SERVER_SHUTDOWN');
        fieldPresence.clear();
        townPresence.clear();
        await Promise.all([drainSettlements(), stopPositions(), recovery, stopCommandCleanup()]);
        clearRewardStates();
    });

    return app;
}
