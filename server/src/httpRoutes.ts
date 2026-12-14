import { worldMetrics } from './ws/worldClock';
import { systemMetrics, admit, RULESET } from './ws/gateway';
import { FastifyInstance, FastifyRequest } from 'fastify';
import { RowDataPacket } from 'mysql2/promise';
import { getPool } from './db';
import { extractClientIp, isLoopbackIp, nowUnix } from './config';
import { versionService } from './services/versionService';
import { AuthProviderError } from './auth/authProviders';
import { loginWithCode, resumeWithToken, updatePlayerProfile } from './services/authService';
import { getActiveAnnouncement } from './services/announcementService';
import { commitRolePrefsAndLocation, commitRoleSave, RoleServiceError, setInitialRoleName } from './services/roleService';
import { verifyAuthToken } from './utils/jwt';
import { wsHub } from './ws/wsHub';
import { townPresence } from './ws/townPresence';
import { fieldPresence } from './ws/fieldPresence';
import { clientIp, bearerToken, dispatchRoleAction } from './requestContext';

export function registerHTTP(app:FastifyInstance){
    app.get('/api/v1/health', async () => ({
        ok: true,
        serverTime: nowUnix(),
        onlineCount: wsHub.onlineCount,
        townOnlineCount: townPresence.count,
        fieldOnlineCount: fieldPresence.count,
        bandwidth: wsHub.getBandwidthStats(),
        performance:systemMetrics,world:worldMetrics,
    }));

    app.get('/api/v1/announcement', async () => ({
        ok: true,
        serverTime: nowUnix(),
        announcement: await getActiveAnnouncement(),
    }));

    app.get('/api/v1/rankings/level', async (req, reply) => {
        const auth = verifyAuthToken(bearerToken(req));
        if (!auth) return reply.code(401).send({ ok: false, errorCode: 'UNAUTHORIZED' });
        const pool = getPool();
        // Login currently selects the user's role on realm 1. Never accept the realm from the URL.
        const [roles] = await pool.execute<RowDataPacket[]>(
            `SELECT r.server_id FROM game_user u JOIN game_role r ON r.user_id = u.id
             WHERE u.id = ? AND u.active_session_id = ? AND u.status = 1 AND u.delete_time IS NULL
               AND r.server_id = 1 AND r.delete_time IS NULL`, [auth.uid, auth.sid]
        );
        if (!roles.length) return reply.code(401).send({ ok: false, errorCode: 'SESSION_INVALID' });
        const [leaders] = await pool.execute<RowDataPacket[]>(
            `SELECT r.role_name, r.level FROM game_role r JOIN game_user u ON u.id = r.user_id
             WHERE r.server_id = ? AND r.delete_time IS NULL AND r.name_set = 1 AND r.role_name <> ''
               AND u.status = 1 AND u.delete_time IS NULL
             ORDER BY r.level DESC, r.experience_milli DESC, r.create_time ASC, r.id ASC LIMIT 5`,
            [roles[0].server_id]
        );
        return reply.header('Cache-Control', 'no-store').send({
            ok: true, entries: leaders.map((row, i) => ({ rank: i + 1, name: row.role_name, level: row.level })),
        });
    });

    app.get('/api/v1/bootstrap', async req => {
        const query = (req.query || {}) as Record<string, string | undefined>;
        const platform = String(
            query.platform || req.headers['x-client-platform'] || 'all'
        ).trim();
        const clientVersion = String(
            query.clientVersion || req.headers['x-client-version'] || ''
        ).trim();
        const evaluation = versionService.evaluate(platform, clientVersion);
        return {
            ok: evaluation.action === 'ok' || evaluation.action === 'soft_update',
            serverTime: nowUnix(),
            version: evaluation,
            announcement: await getActiveAnnouncement(),
        };
    });

    app.post('/api/v1/auth/login', async (req, reply) => {
        const body = (req.body || {}) as {
            platform?: string;
            code?: string;
            token?: string;
            clientVersion?: string;
            nickname?: string;
            avatar?: string;
        };
        const tokenPayload = body.token && !body.code ? verifyAuthToken(body.token) : null;
        const platform = String(
            body.platform || tokenPayload?.platform || req.headers['x-client-platform'] || 'dev'
        ).trim();
        const clientVersion = String(
            body.clientVersion || req.headers['x-client-version'] || ''
        ).trim();

        const evaluation = versionService.evaluate(platform, clientVersion);
        if (evaluation.action === 'maintenance') {
            return reply.code(503).send({
                ok: false,
                errorCode: 'SERVER_MAINTENANCE',
                message: evaluation.message,
                version: evaluation,
            });
        }
        if (evaluation.action === 'force_update') {
            return reply.code(426).send({
                ok: false,
                errorCode: 'VERSION_OUTDATED',
                message: evaluation.message,
                version: evaluation,
            });
        }

        try {
            const ip = clientIp(req);
            const slot = tokenPayload ? null : admit(String((body as any).ticket||''));
            if(slot)return reply.code(202).send({ok:false,errorCode:'WAIT',...slot});
            const [result, announcement] = await Promise.all([
                body.token && !body.code
                    ? resumeWithToken({ token: body.token, clientVersion, ip })
                    : loginWithCode({
                          platform,
                          code: String(body.code || ''),
                          clientVersion,
                          ip,
                          nickname: body.nickname,
                          avatar: body.avatar,
                      }),
                getActiveAnnouncement(),
            ]);
            return {
                ok: true,
                serverTime: nowUnix(),
                version: evaluation,
                announcement,
                rules:RULESET,
                ...result,
            };
        } catch (error) {
            if (error instanceof AuthProviderError) {
                return reply.code(error.statusCode).send({
                    ok: false,
                    errorCode: error.errorCode,
                    message: error.message,
                });
            }
            req.log.error(error);
            return reply.code(500).send({
                ok: false,
                errorCode: 'INTERNAL_ERROR',
                message: '登录服务繁忙，请稍后重试',
            });
        }
    });

    app.post('/api/v1/auth/profile', async (req, reply) => {
        const auth = verifyAuthToken(bearerToken(req));
        if (!auth) {
            return reply.code(401).send({
                ok: false,
                errorCode: 'UNAUTHORIZED',
                message: '未登录或凭证已过期',
            });
        }
        const clientVersion = String(req.headers['x-client-version'] || '').trim();
        const evaluation = versionService.evaluate(auth.platform, clientVersion);
        if (evaluation.action === 'maintenance') {
            return reply.code(503).send({
                ok: false,
                errorCode: 'SERVER_MAINTENANCE',
                message: evaluation.message,
                version: evaluation,
            });
        }
        if (evaluation.action === 'force_update') {
            return reply.code(426).send({
                ok: false,
                errorCode: 'VERSION_OUTDATED',
                message: evaluation.message,
                version: evaluation,
            });
        }
        const body = (req.body || {}) as { nickname?: string; avatar?: string };
        try {
            const profile = await updatePlayerProfile({
                userId: auth.uid,
                sessionId: auth.sid,
                platform: auth.platform,
                nickname: String(body.nickname || ''),
                avatar: String(body.avatar || ''),
            });
            wsHub.updateNickname(auth.uid, profile.nickname);
            townPresence.updateNickname(auth.uid, profile.nickname);
            fieldPresence.updateNickname(auth.uid, profile.nickname);
            return { ok: true, profile };
        } catch (error) {
            if (error instanceof AuthProviderError) {
                return reply.code(error.statusCode).send({
                    ok: false,
                    errorCode: error.errorCode,
                    message: error.message,
                });
            }
            req.log.error(error);
            return reply.code(500).send({
                ok: false,
                errorCode: 'INTERNAL_ERROR',
                message: '更新资料失败',
            });
        }
    });

    app.post('/api/v1/role/name', async (req, reply) => {
        const auth = verifyAuthToken(bearerToken(req));
        if (!auth) {
            return reply.code(401).send({
                ok: false,
                errorCode: 'UNAUTHORIZED',
                message: '未登录或凭证已过期',
            });
        }
        const clientVersion = String(req.headers['x-client-version'] || '').trim();
        const evaluation = versionService.evaluate(auth.platform, clientVersion);
        if (evaluation.action === 'maintenance') {
            return reply.code(503).send({
                ok: false,
                errorCode: 'SERVER_MAINTENANCE',
                message: evaluation.message,
                version: evaluation,
            });
        }
        if (evaluation.action === 'force_update') {
            return reply.code(426).send({
                ok: false,
                errorCode: 'VERSION_OUTDATED',
                message: evaluation.message,
                version: evaluation,
            });
        }
        const body = (req.body || {}) as { roleName?: string };
        try {
            const out = await setInitialRoleName({
                userId: auth.uid,
                sessionId: auth.sid,
                roleName: String(body.roleName || ''),
            });
            wsHub.updateNickname(auth.uid, out.roleName);
            townPresence.updateNickname(auth.uid, out.roleName);
            fieldPresence.updateNickname(auth.uid, out.roleName);
            return { ok: true, roleName: out.roleName };
        } catch (error) {
            if (error instanceof RoleServiceError) {
                return reply.code(error.statusCode).send({
                    ok: false,
                    errorCode: error.errorCode,
                    message: error.message,
                });
            }
            req.log.error(error);
            return reply.code(500).send({
                ok: false,
                errorCode: 'INTERNAL_ERROR',
                message: '设置角色名失败，请稍后重试',
            });
        }
    });

    app.post('/api/v1/role/action', async (req, reply) => {
        const auth = verifyAuthToken(bearerToken(req));
        if (!auth) {
            return reply.code(401).send({
                ok: false,
                errorCode: 'UNAUTHORIZED',
                message: '登录凭证已失效',
            });
        }
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
            string,
            any
        >;
        const clientVersion = String(
            body.clientVersion || req.headers['x-client-version'] || ''
        ).trim();
        const evaluation = versionService.evaluate(auth.platform, clientVersion);
        if (evaluation.action === 'maintenance') {
            return reply.code(503).send({
                ok: false,
                errorCode: 'SERVER_MAINTENANCE',
                message: evaluation.message,
                version: evaluation,
            });
        }
        if (evaluation.action === 'force_update') {
            return reply.code(426).send({
                ok: false,
                errorCode: 'VERSION_OUTDATED',
                message: evaluation.message,
                version: evaluation,
            });
        }

        try {
            const actionName = String(body.action || '').trim();
            const reqId = String(body.reqId || '').trim() || undefined;
            const out=await dispatchRoleAction(auth,clientVersion,clientIp(req),reqId,actionName,body.params);
            return {
                ok: true,
                serverTime: nowUnix(),
                ...out,
            };
        } catch (error) {
            if (error instanceof RoleServiceError) {
                return reply.code(error.statusCode).send({
                    ok: false,
                    errorCode: error.errorCode,
                    message: error.message,
                    ...(error.extra || {}),
                });
            }
            req.log.error(error);
            return reply.code(500).send({
                ok: false,
                errorCode: 'INTERNAL_ERROR',
                message: '角色服务异常，请稍后重试',
            });
        }
    });

    const handleSaveHttp = async (req: FastifyRequest, reply: any) => {
        let body: any = req.body;
        if (typeof body === 'string') {
            try {
                body = JSON.parse(body);
            } catch {
                return reply
                    .code(400)
                    .send({ ok: false, errorCode: 'BAD_JSON', message: '无效的请求格式' });
            }
        }
        body = body || {};
        const token = bearerToken(req) || (typeof body.token === 'string' ? body.token : null);
        const auth = verifyAuthToken(token);
        if (!auth) {
            return reply
                .code(401)
                .send({ ok: false, errorCode: 'UNAUTHORIZED', message: '登录凭证已失效' });
        }

        const clientVersion = String(
            body.clientVersion || req.headers['x-client-version'] || ''
        ).trim();
        const evaluation = versionService.evaluate(auth.platform, clientVersion);
        if (evaluation.action === 'maintenance') {
            return reply.code(503).send({
                ok: false,
                errorCode: 'SERVER_MAINTENANCE',
                message: evaluation.message,
                version: evaluation,
            });
        }
        if (evaluation.action === 'force_update') {
            return reply.code(426).send({
                ok: false,
                errorCode: 'VERSION_OUTDATED',
                message: evaluation.message,
                version: evaluation,
            });
        }

        try {
            const saved =
                body.prefsOnly === true
                    ? await commitRolePrefsAndLocation({
                          userId: auth.uid,
                          sessionId: auth.sid,
                          clientVersion,
                          combatRecord:
                              typeof body.combatRecord === 'string' ? body.combatRecord : undefined,
                          mapId: body.mapId,
                          posX: body.posX,
                          posY: body.posY,
                          ip: clientIp(req),
                      })
                    : await commitRoleSave({
                          userId: auth.uid,
                          sessionId: auth.sid,
                          clientVersion,
                          baseRevision: Number(body.baseRevision),
                          savePayload: String(body.savePayload || ''),
                          mapId: body.mapId,
                          posX: body.posX,
                          posY: body.posY,
                          reason: body.reason,
                          ip: clientIp(req),
                      });
            return {
                ok: true,
                serverTime: nowUnix(),
                ...saved,
            };
        } catch (error) {
            if (error instanceof RoleServiceError) {
                return reply.code(error.statusCode).send({
                    ok: false,
                    errorCode: error.errorCode,
                    message: error.message,
                    ...(error.extra || {}),
                });
            }
            req.log.error(error);
            return reply.code(500).send({
                ok: false,
                errorCode: 'INTERNAL_ERROR',
                message: '存档服务异常，请稍后重试',
            });
        }
    };

    app.put('/api/v1/role/save', handleSaveHttp);
    app.post('/api/v1/role/save', handleSaveHttp);
    app.post('/api/v1/role/save-beacon', handleSaveHttp);

    // Local loopback trigger to refresh game_version cache immediately on demand
    app.post('/api/v1/internal/refresh-version', async (req, reply) => {
        const directIp = req.ip || '';
        const resolvedIp = extractClientIp(directIp, req.headers);
        if (!isLoopbackIp(directIp) || !isLoopbackIp(resolvedIp)) {
            return reply.code(403).send({ ok: false, errorCode: 'FORBIDDEN' });
        }
        const changed = await versionService.refresh();
        return { ok: true, changed };
    });

}
