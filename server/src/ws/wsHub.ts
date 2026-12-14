import {OutboundQueue,Priority} from './OutboundQueue';
import type {BinaryFieldTickData,BinaryMoveTuple} from '../../../Project/assets/scripts/core/PresenceBinaryCodec';
import {EgressBudget} from './egressBudget';
import {encodeV2} from '../../../Project/assets/scripts/core/ProtocolV2';
import {recordWire,systemMetrics,recordQueue} from './gateway';
import type { WebSocket } from 'ws';
import { versionService } from '../services/versionService';

export interface ConnectedClient {
    ws: WebSocket;
    userId: number;
    nickname: string;
    sessionId: string;
    platform: string;
    clientVersion: string;
    connectedAt: number;
    lastSeenAt: number;
    notifiedSoftVersion?: string;
    supportsBinary?: boolean;
}

export interface BandwidthStats {
    egressKBps: number;
    loadLevel: 0 | 1 | 2;
    softLimitKBps: number;
    hardLimitKBps: number;
    topTypes: Array<{ type: string; kbps: number }>;
}

const WS_EPHEMERAL_DROP_BYTES = 64 * 1024;
const WS_BACKPRESSURE_CLOSE_BYTES = 2 * 1024 * 1024;
const EGRESS_WINDOW_SEC = 3;
const WS_BANDWIDTH_SOFT_KBPS = Math.max(64, Number(process.env.WS_BANDWIDTH_SOFT_KBPS) || 128);
const WS_BANDWIDTH_HARD_KBPS = Math.max(
    WS_BANDWIDTH_SOFT_KBPS + 20,
    Number(process.env.WS_BANDWIDTH_HARD_KBPS) || 168
);

interface EgressBucket {
    sec: number;
    totalBytes: number;
    byType: Map<string, number>;
}

class WsHub {
    private readonly budget = new EgressBudget(Math.max(1, Number(process.env.WS_EGRESS_MBPS) || 2) * 125);
    private readonly quotas=new WeakMap<WebSocket,{at:number;balance:number}>();
    private clientsByUser = new Map<number, ConnectedClient>();
    private disconnectListeners = new Set<(userId: number) => void>();
    private reaperTimer: ReturnType<typeof setInterval> | null = null;
    private egressBuckets: EgressBucket[] = Array.from({ length: EGRESS_WINDOW_SEC }, () => ({
        sec: 0,
        totalBytes: 0,
        byType: new Map<string, number>(),
    }));
    private cachedLoadLevel: 0 | 1 | 2 = 0;
    private cachedLoadAtMs = 0;

    private recordEgress(tag: string, bytes: number): void {
        if (bytes <= 0) return;
        const sec = Math.floor(Date.now() / 1000);
        const slot = this.egressBuckets[sec % EGRESS_WINDOW_SEC];
        if (slot.sec !== sec) {
            slot.sec = sec;
            slot.totalBytes = 0;
            slot.byType.clear();
        }
        slot.totalBytes += bytes;
        slot.byType.set(tag, (slot.byType.get(tag) ?? 0) + bytes);
    }

    getBandwidthStats(): BandwidthStats {
        const nowSec = Math.floor(Date.now() / 1000);
        let totalBytes = 0;
        const sums = new Map<string, number>();
        for (const slot of this.egressBuckets) {
            if (slot.sec > 0 && nowSec - slot.sec < EGRESS_WINDOW_SEC) {
                totalBytes += slot.totalBytes;
                for (const [k, v] of slot.byType.entries()) {
                    sums.set(k, (sums.get(k) ?? 0) + v);
                }
            }
        }
        const egressKBps = Math.round((totalBytes / EGRESS_WINDOW_SEC / 1024) * 100) / 100;
        const loadLevel = this.budget.level(Date.now(), systemMetrics.wireBps,
            egressKBps >= WS_BANDWIDTH_SOFT_KBPS, egressKBps >= WS_BANDWIDTH_HARD_KBPS);
        this.cachedLoadLevel = loadLevel;
        this.cachedLoadAtMs = Date.now();
        const topTypes = [...sums.entries()]
            .map(([type, bytes]) => ({
                type,
                kbps: Math.round((bytes / EGRESS_WINDOW_SEC / 1024) * 100) / 100,
            }))
            .sort((a, b) => b.kbps - a.kbps)
            .slice(0, 6);
        return {
            egressKBps,
            loadLevel,
            softLimitKBps: WS_BANDWIDTH_SOFT_KBPS,
            hardLimitKBps: WS_BANDWIDTH_HARD_KBPS,
            topTypes,
        };
    }

    getBandwidthLoadLevel(): 0 | 1 | 2 {
        const now = Date.now();
        if (now - this.cachedLoadAtMs >= 250) {
            return this.getBandwidthStats().loadLevel;
        }
        return this.cachedLoadLevel;
    }

    supportsBinary(userId: number): boolean {
        return this.clientsByUser.get(userId)?.supportsBinary === true;
    }

    constructor() {
        versionService.onPolicyChange(() => {
            this.enforceVersionPolicies();
        });
    }

    startReaper(intervalMs = 15000, staleTimeoutSec = 50): void {
        if (this.reaperTimer) return;
        const pingAfterSec = Math.max(15, Math.floor(staleTimeoutSec / 2));
        this.reaperTimer = setInterval(() => {
            const nowSec = Math.floor(Date.now() / 1000);
            for (const [userId, client] of this.clientsByUser.entries()) {
                const idleSec = nowSec - client.lastSeenAt;
                if (client.ws.readyState !== client.ws.OPEN || idleSec >= staleTimeoutSec) {
                    try {
                        client.ws.terminate();
                    } catch {
                        // Ignore terminate errors.
                    }
                    this.unregister(userId, client.ws);
                } else if (idleSec >= pingAfterSec) {
                    try {
                        client.ws.ping();
                    } catch {
                        // Ignore ping errors on closing sockets.
                    }
                }
            }
        }, intervalMs);
        this.reaperTimer.unref?.();
    }

    stopReaper(): void {
        if (this.reaperTimer) {
            clearInterval(this.reaperTimer);
            this.reaperTimer = null;
        }
    }

    closeAll(code = 1001, reason = 'SERVER_SHUTDOWN'): void {
        this.stopReaper();
        for (const [userId, client] of [...this.clientsByUser.entries()]) {
            try {
                this.flush(client.ws);
                client.ws.close(code, reason);
            } catch {
                // Ignore close errors.
            }
            this.clientsByUser.delete(userId);
            this.notifyDisconnect(userId);
        }
    }

    onDisconnect(listener: (userId: number) => void): () => void {
        this.disconnectListeners.add(listener);
        return () => this.disconnectListeners.delete(listener);
    }

    private notifyDisconnect(userId: number): void {
        for (const listener of this.disconnectListeners) {
            try {
                listener(userId);
            } catch {
                // Keep hub cleanup resilient.
            }
        }
    }

    private readonly queues=new WeakMap<WebSocket,OutboundQueue>();
    private queue(ws:WebSocket,uid?:number){
        let queue=this.queues.get(ws);
        if(!queue){
            queue=new OutboundQueue(data=>this.write(ws,data,uid),(tag,bytes)=>this.recordEgress(tag,bytes),
                ()=>Math.max(this.getBandwidthLoadLevel(),systemMetrics.p95Ms>25?1:0,(this.quotas.get(ws)?.balance??0)<-512?2:0),recordQueue,now=>this.budget.spectatorWait(now));
            this.queues.set(ws,queue);
        }
        return queue;
    }
    private write(ws:WebSocket,data:Uint8Array,uid?:number){
        if(ws.readyState!==ws.OPEN)return;
        try{
            ws.send(data,{binary:true});
            const total = data.byteLength + Math.ceil(data.byteLength / 1420) * 66;
            recordWire(total);
            this.budget.spend(total, Date.now());
            const quota = this.quotas.get(ws);
            if (quota) quota.balance = Math.max(-2048, quota.balance - total);
        }catch{if(uid!==undefined)this.unregister(uid,ws);}
    }
    private flush(ws:WebSocket){this.queues.get(ws)?.flush();}
    private accept(ws:WebSocket,uid?:number,discard=false){
        if(ws.readyState!==ws.OPEN)return false;
        if(ws.bufferedAmount>WS_BACKPRESSURE_CLOSE_BYTES){
            ws.terminate();if(uid!==undefined)this.unregister(uid,ws);return false;
        }
        const now=Date.now();
        const quota=this.quotas.get(ws)??{at:now,balance:2048};
        const share=200000/Math.max(1,this.clientsByUser.size);
        quota.balance=Math.min(2048,quota.balance+share*Math.max(0,now-quota.at)/1000);
        quota.at=now;this.quotas.set(ws,quota);
        return !(discard&&ws.bufferedAmount>WS_EPHEMERAL_DROP_BYTES);
    }
    replaceRun(uid:number,move:BinaryMoveTuple,town:boolean,now:number){
        const ws=this.clientsByUser.get(uid)?.ws;
        return !!ws && !!this.queues.get(ws)?.replaceRun(move,town,now);
    }
    sendTownMoves(uid:number,moves:BinaryMoveTuple[],peers:ReadonlyMap<number,{slot?:number}>,priority:Priority,turn=false) {
        const ws=this.clientsByUser.get(uid)?.ws;
        if(ws && this.accept(ws,uid))this.queue(ws,uid).townMoves(moves,peers,priority,Date.now(),turn);
    }
    sendTick(uid:number,tick:BinaryFieldTickData,priority:Priority,turn=false){
        const ws=this.clientsByUser.get(uid)?.ws;
        if(ws&&this.accept(ws,uid))this.queue(ws,uid).tick(tick,priority,Date.now(),turn);
    }
    private transmit(ws:WebSocket,data:Uint8Array,tag:string,uid?:number,droppable=false,payload?:Record<string,unknown>){
        if(this.accept(ws,uid,droppable&&!payload))this.queue(ws,uid).send(data,tag,payload,uid);
    }
    send(ws:WebSocket,payload:Record<string,unknown>,userId?:number,options?:{droppable?:boolean}):void {
        this.transmit(ws,encodeV2(payload,Date.now()),String(payload.type),userId,options?.droppable,payload);
    }
    sendBinary(ws:WebSocket,data:Uint8Array,tag:string,userId?:number,options?:{droppable?:boolean}):void {
        this.transmit(ws,encodeV2(data,Date.now()),tag,userId,options?.droppable);
    }
    sendBinaryToUser(
        userId: number,
        data: Uint8Array,
        tag: string,
        options?: { droppable?: boolean }
    ): void {
        const client = this.clientsByUser.get(userId);
        if (client) {
            this.sendBinary(client.ws, data, tag, userId, options);
        }
    }

    sendToUser(
        userId: number,
        payload: Record<string, unknown>,
        options?: { droppable?: boolean }
    ): void {
        const client = this.clientsByUser.get(userId);
        if (client) {
            this.send(client.ws, payload, userId, options);
        }
    }

    broadcastToUsers(
        userIds: Iterable<number>,
        payload: Record<string, unknown>,
        excludeUserId?: number,
        options?: { droppable?: boolean }
    ): void {
        const wire=encodeV2(payload,Date.now());
        for(const id of userIds){
            if(id===excludeUserId)continue;
            const peer=this.clientsByUser.get(id);
            if(peer)this.transmit(peer.ws,wire,String(payload.type),id,options?.droppable,payload);
        }
    }

    broadcastBinaryOrJson(
        userIds: Iterable<number>,
        binaryData: Uint8Array,
        buildJsonPayload: () => Record<string, unknown>,
        tag: string,
        excludeUserId?: number,
        options?: { droppable?: boolean }
    ): void {
        const wire=encodeV2(binaryData,Date.now());
        let fallback:Uint8Array|undefined;
        for(const id of userIds){
            if(id===excludeUserId)continue;
            const peer=this.clientsByUser.get(id);
            if(!peer)continue;
            if(!peer.supportsBinary)fallback??=encodeV2(buildJsonPayload(),Date.now());
            this.transmit(peer.ws,peer.supportsBinary?wire:fallback!,tag,id,options?.droppable);
        }
    }
    sessionFor(userId: number) { return this.clientsByUser.get(userId)?.sessionId; }
    isCurrent(userId:number,ws:WebSocket){return this.clientsByUser.get(userId)?.ws===ws;}
    updateNickname(userId: number, nickname: string): void {
        const client = this.clientsByUser.get(userId);
        if (client) {
            client.nickname = nickname;
        }
    }

    register(client: ConnectedClient): void {
        const existing = this.clientsByUser.get(client.userId);
        if (existing && existing.ws !== client.ws) {
            if (existing.sessionId !== client.sessionId) {
                this.send(existing.ws, {
                    type: 'session.kicked',
                    code: 'SESSION_REPLACED',
                    message: '您的账号已在其他设备或新窗口登录，当前连接已下线。',
                });
            }
            try {
                existing.ws.close(4001, 'SESSION_REPLACED');
            } catch {
                // Ignore close error.
            }
        }
        this.clientsByUser.set(client.userId, client);
    }

    unregister(userId: number, ws: WebSocket): boolean {
        const current = this.clientsByUser.get(userId);
        this.queues.get(ws)?.dispose();this.queues.delete(ws);
        if (current && current.ws === ws) {
            this.clientsByUser.delete(userId);
            this.notifyDisconnect(userId);
            return true;
        }
        return false;
    }

    kickReplacedSession(userId: number, activeSessionId: string): void {
        const existing = this.clientsByUser.get(userId);
        if (existing && existing.sessionId !== activeSessionId) {
            this.send(existing.ws, {
                type: 'session.kicked',
                code: 'SESSION_REPLACED',
                message: '您的账号已在其他设备或新窗口登录，当前连接已下线。',
            });
            try {
                existing.ws.close(4001, 'SESSION_REPLACED');
            } catch {
                // Ignore close error.
            }
            this.clientsByUser.delete(userId);
            this.notifyDisconnect(userId);
        }
    }

    kickBannedUser(userId: number): void {
        const existing = this.clientsByUser.get(userId);
        if (existing) {
            this.send(existing.ws, {
                type: 'session.kicked',
                code: 'ACCOUNT_BANNED',
                message: '您的账号已被封禁，无法继续游戏。',
            });
            try {
                existing.ws.close(4003, 'ACCOUNT_BANNED');
            } catch {
                // Ignore close error.
            }
            this.clientsByUser.delete(userId);
            this.notifyDisconnect(userId);
        }
    }

    enforceVersionPolicies(): void {
        for (const [userId, client] of this.clientsByUser.entries()) {
            const evaluation = versionService.evaluate(client.platform, client.clientVersion);
            if (evaluation.action === 'maintenance') {
                this.send(client.ws, {
                    type: 'system.maintenance',
                    title: evaluation.title,
                    message: evaluation.message,
                });
                try {
                    client.ws.close(4002, 'MAINTENANCE');
                } catch {
                    // Ignore close error.
                }
                this.clientsByUser.delete(userId);
                this.notifyDisconnect(userId);
            } else if (evaluation.action === 'force_update') {
                this.send(client.ws, {
                    type: 'system.force_update',
                    title: evaluation.title,
                    message: evaluation.message,
                    latestVersion: evaluation.latestVersion,
                    minVersion: evaluation.minVersion,
                });
                try {
                    client.ws.close(4026, 'FORCE_UPDATE');
                } catch {
                    // Ignore close error.
                }
                this.clientsByUser.delete(userId);
                this.notifyDisconnect(userId);
            } else if (
                evaluation.action === 'soft_update' &&
                client.notifiedSoftVersion !== evaluation.latestVersion
            ) {
                client.notifiedSoftVersion = evaluation.latestVersion;
                this.send(client.ws, {
                    type: 'system.soft_update',
                    title: evaluation.title,
                    message: evaluation.message,
                    latestVersion: evaluation.latestVersion,
                });
            }
        }
    }

    onlineUserIds(): number[] {
        return [...this.clientsByUser.keys()];
    }

    isCurrentSocket(userId: number, ws: WebSocket): boolean {
        return this.clientsByUser.get(userId)?.ws === ws;
    }

    nicknameOf(userId: number): string {
        return this.clientsByUser.get(userId)?.nickname ?? '';
    }

    get onlineCount(): number {
        return this.clientsByUser.size;
    }
}

export const wsHub = new WsHub();
