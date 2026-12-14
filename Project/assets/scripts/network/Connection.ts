import type { OnlineSaveSession } from '../OnlineSaveSession';
import { platformAdapter } from '../platform/PlatformAdapter';
import { BIN_OP_FIELD_TICK } from '../core/PresenceBinaryCodec';
import { encodeV2, decodeServerFrames, PROTOCOL, RULESET } from '../core/ProtocolV2';
import { httpOriginToWsUrl, ONLINE_HEARTBEAT_MS, ONLINE_HEARTBEAT_TIMEOUT_MS } from '../OnlineConfig';

export function markWsActivity(this: OnlineSaveSession): void {
    this.lastWsActivityMs = Date.now();
}

export function clearWsProbeTimer(this: OnlineSaveSession): void {
    if (this.probeTimer) {
        clearTimeout(this.probeTimer);
        this.probeTimer = null;
    }
    this.probeDeadlineMs = 0;
    this.probeJoinId = 0;
}

export function probeWebSocketHealth(this: OnlineSaveSession, timeoutMs: number, retryMs = 0): void {
    if (!this.active || this.halted || !this.wsReady) return;
    const socket = this.ws;
    if (!socket || socket.readyState !== 1) {
        this.forceReconnectWebSocket();
        return;
    }
    const deadline = Date.now() + Math.max(500, timeoutMs);
    if (this.probeTimer && this.probeDeadlineMs <= deadline) return;
    this.clearWsProbeTimer();
    const ts = this.probeStamp = Math.max(Date.now(), this.probeStamp + 1);
    const joinId = this.probeJoinId = this.fieldLink.joinId;
    this.probeDeadlineMs = deadline;
    const check = this.fieldLink.probeAction;
    const probe = check ? { type: check, checkOnly: true, joinId, ts }
        : { type: 'ping', ts, ...(joinId ? { joinId } : {}) };
    // Retries share a stamp and a hard deadline. A delayed valid reply still counts,
    // and clearing the probe on a hit, map change or disconnect cancels all retries.
    const send = () => {
        if (!this.active || this.halted || this.ws !== socket || this.probeStamp !== ts ||
            this.probeDeadlineMs !== deadline) return;
        const remaining = deadline - Date.now();
        if (remaining <= 0) {
            this.forceReconnectWebSocket(!!check);
            return;
        }
        this.probeTimer = setTimeout(send, retryMs > 0 ? Math.min(retryMs, remaining) : remaining);
        if (!this.sendCommand(probe)) this.forceReconnectWebSocket(true);
    };
    send();
}

export function forceReconnectWebSocket(this: OnlineSaveSession, backoff = false): void {
    if (!this.active || this.halted) return;
    const stale = this.ws;
    this.ws = null;
    this.wsConnecting = false;
    this.wsReady = false;
    this.wsBinaryEnabled = false;
    this.wsConnectStartedAtMs = 0;
    this.failChatSend('聊天连接已断开，请查看聊天记录后重试');
    this.clearWsProbeTimer();
    if (this.heartbeatTimer) {
        clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = null;
    }
    if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
    }
    this.townProfileCache.clear();
    this.fieldProfileCache.clear();
    this.acks.close('WS_RECONNECTING');
    if (stale) {
        try {
            stale.onopen = null;
            stale.onmessage = null;
            stale.onerror = null;
            stale.onclose = null;
            stale.close(4000, 'CLIENT_STALE_RECONNECT');
        } catch {
            // Ignore close errors on half-open sockets.
        }
    }
    this.emitTownEvent({ type: 'disconnected' });
    this.emitFieldEvent({ type: 'disconnected' });
    this.markLinkDown();
    if (backoff) this.scheduleWsReconnect();
    else this.connectWebSocket();
}

export function connectWebSocket(this: OnlineSaveSession): void {
    if (!this.active || this.halted || !this.serverOrigin) return;
    if (this.ws) {
        // A foreground notification can race onclose. Retire the old room and its timers first.
        if (this.ws.readyState >= 2) this.forceReconnectWebSocket();
        return;
    }
    if (this.wsConnecting || !this.isBrowserOnline()) return;

    this.wsConnecting = true;
    this.wsConnectStartedAtMs = Date.now();
    const wsBase = httpOriginToWsUrl(this.serverOrigin);
    const wsUrl = wsBase;
    let socket: WebSocket;
    try {
        socket = platformAdapter().connect(wsUrl);
        socket.binaryType = 'arraybuffer';
    } catch {
        this.wsConnecting = false;
        this.markLinkDown();
        this.scheduleWsReconnect();
        return;
    }
    this.ws = socket;
    this.clock.reset();
    // Neither a hung TCP handshake nor a socket stuck before authentication fires onclose reliably.
    this.clearWsProbeTimer();
    this.probeTimer = setTimeout(() => {
        if (this.ws === socket && !this.wsReady) this.forceReconnectWebSocket(true);
    }, ONLINE_HEARTBEAT_TIMEOUT_MS);

    socket.onopen = () => {
        if (this.ws !== socket) return;
        try {
            socket.send(encodeV2({type:'auth',token:this.token,clientVersion:this.clientVersion,platform:this.platform,protocol:PROTOCOL,rules:RULESET}).buffer);
        } catch {
            this.forceReconnectWebSocket(true);
            return;
        }
        this.wsConnecting = false;
        this.wsConnectStartedAtMs = 0;
        this.markWsActivity();
        if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = setInterval(() => {
            this.probeWebSocketHealth(ONLINE_HEARTBEAT_TIMEOUT_MS);
        }, ONLINE_HEARTBEAT_MS);
        if (this.store?.currentRaw !== this.syncedRaw) {
            this.scheduleFlush(100);
        }
    };

    const dispatch=(msg:any)=>{
        if (msg instanceof Uint8Array) {
            if (msg[0] !== BIN_OP_FIELD_TICK) { this.handleBinaryWsMessage(msg); return; }
            if (this.fieldLink.acceptsTicks) {
                try { this.handleBinaryWsMessage(msg); }
                catch { this.fieldLink.recover(); }
            }
            return;
        }
        if (typeof msg?.type !== 'string') return;
        if ((msg.type === 'connected' || msg.type === 'pong' || msg.type === 'field.pong') &&
            Number.isSafeInteger(msg.serverTime) && msg.serverTime > 0) {
            this.commandTimeOffsetMs = msg.serverTime * 1000 - Date.now();
        }
        if (msg.type === 'pong' || msg.type === 'field.pong') {
            if (!this.probeTimer || !this.wsReady || msg.ts !== this.probeStamp) return;
            const joinId = this.probeJoinId;
            if (joinId ? msg.type !== 'field.pong' || msg.joinId !== joinId ||
                msg.mapId !== this.activeFieldMapId : msg.type !== 'pong') return;
            this.clearWsProbeTimer();
            if (joinId) this.fieldLink.confirmed();
            return;
        }
        if (msg.type.startsWith('field.') || msg.type === 'mini.update') {
            try {
                if (this.fieldLink.accept(msg)) this.receiveWorldEvent(msg);
                else if (msg.type === 'field.monster.death' && msg.economyDelta) {
                    this.applyAuthoritativeEconomyDelta(msg.economyDelta, Number(msg.saveRevision));
                }
            } catch { this.fieldLink.recover(); }
            return;
        }
        if (msg.type.startsWith('town.')) { this.receiveWorldEvent(msg); return; }
        if (msg.type === 'role.resync') { this.sendCommand({type:'role.pull'}); return; }

        if (msg.type === 'connected') {
            this.clearWsProbeTimer();
            const isReconnect = this.hasConnectedOnce;
            this.hasConnectedOnce = true;
            this.wsReady = true;
            this.wsBinaryEnabled = msg.binary === true;
            if (!this.fieldPresenceProvider) this.reconnectAttempt = 0;
            this.markLinkUp();
            if ((isReconnect || this.needsFullRolePull) && !this.halted) {
                this.sendCommand({ type: 'role.pull' });
            }
            if (this.townPresenceProvider && !this.halted) {
                const snapshot = this.townPresenceProvider();
                if (snapshot) this.sendTownEnter(snapshot);
            }
            if (this.fieldPresenceProvider && !this.halted) {
                const snapshot = this.fieldPresenceProvider();
                if (snapshot) this.sendFieldEnter(snapshot);
            }
            return;
        }

        if (msg.type === 'error') {
            const errCode = String(msg.code || '');
            if ((errCode === 'PENDING_DEFEAT' || errCode === 'MAP_ACCESS_DENIED') &&
                !this.fieldLink.block(msg.joinId, errCode === 'MAP_ACCESS_DENIED')) return;
            if (errCode === 'PENDING_DEFEAT') {
                this.needsFullRolePull = true;
                this.sendCommand({ type: 'role.pull' });
                if (this.activeFieldMapId) {
                    this.emitFieldEvent({
                        type: 'player.death',
                        mapId: this.activeFieldMapId,
                        userId: this.userId,
                        killerKind: 'monster',
                        killerId: 0,
                        killerName: '',
                    });
                }
            } else if (errCode === 'MAP_ACCESS_DENIED') {
                this.needsFullRolePull = true;
                this.sendCommand({ type: 'role.pull' });
            }
            return;
        }

        if (msg.type === 'auth.error') {
            this.handleTerminalBlock(
                'kicked',
                '登录已失效',
                msg.message || '登录凭证已失效，请重新登录。'
            );
            return;
        }

        if (msg.type === 'chat.message') {
            this.receiveChatMessage(msg.message);
            return;
        }

        if (msg.type === 'chat.batch' && Array.isArray(msg.messages)) {
            for (const m of msg.messages) {
                this.receiveChatMessage(m);
            }
            return;
        }

        if (msg.type === 'chat.history') {
            this.chat.applyHistory(msg.channel, msg.messages, msg.roomId);
            return;
        }

        if (msg.type === 'chat.rejected') {
            this.finishChatSend(false);
            this.chat.rejected(msg);
            return;
        }

        if (msg.type === 'role.sync') {
            this.applyAuthoritativeEconomy(msg.economySnapshot, Number(msg.saveRevision));
            return;
        }

        if (msg.type === 'role.delta') {
            this.applyAuthoritativeEconomyDelta(msg.economyDelta, Number(msg.saveRevision));
            return;
        }

        if (/^(role\.(name|action)|save)\.(ack|error)$/.test(msg.type)){
            this.acks.complete(msg);
            if(msg.type.endsWith('.error'))this.inspectSaveError(Number(msg.statusCode)||400,msg.errorCode,msg.message);
            return;
        }

        if (msg.type === 'session.kicked') {
            this.handleTerminalBlock(
                msg.code === 'ACCOUNT_BANNED' ? 'banned' : 'kicked',
                msg.code === 'ACCOUNT_BANNED' ? '账号受限' : '账号异地登录',
                msg.message || '您的账号已在其他设备登录，当前连接已下线。'
            );
            return;
        }

        if (msg.type === 'system.force_update') {
            this.handleTerminalBlock(
                'force_update',
                msg.title || '版本更新提示',
                msg.message || '游戏已更新版本，请重启游戏完成更新。'
            );
            return;
        }

        if (msg.type === 'system.maintenance') {
            this.handleTerminalBlock(
                'maintenance',
                msg.title || '停服维护中',
                msg.message || '服务器正在维护升级，请稍后再试。'
            );
            return;
        }
    };

    socket.onmessage = event => {
        if (this.ws !== socket) return;
        this.markWsActivity();
        let frames:ReturnType<typeof decodeServerFrames>;
        try {
            const bytes=ArrayBuffer.isView(event.data)?new Uint8Array(event.data.buffer,event.data.byteOffset,event.data.byteLength):new Uint8Array(event.data);
            frames=decodeServerFrames(bytes);
        } catch { this.forceReconnectWebSocket(true); return; }
        for(const envelope of frames){
            if(this.ws!==socket || this.halted)break;
            this.clock.accept(envelope.time);
            dispatch(envelope.message);
        }
    };
    socket.onerror = () => {
        if (this.ws === socket) this.forceReconnectWebSocket(true);
    };

    socket.onclose = () => {
        if (this.ws !== socket) return;
        this.wsConnecting = false;
        this.wsReady = false;
        this.wsBinaryEnabled = false;
        this.wsConnectStartedAtMs = 0;
        this.ws = null;
        this.failChatSend('聊天连接已断开，请查看聊天记录后重试');
        this.clearWsProbeTimer();
        this.townProfileCache.clear();
        this.fieldProfileCache.clear();
        if (this.heartbeatTimer) {
            clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = null;
        }
        this.acks.close('WS_CLOSED');
        this.emitTownEvent({ type: 'disconnected' });
        this.emitFieldEvent({ type: 'disconnected' });
        if (this.active && !this.halted) {
            this.markLinkDown();
            this.scheduleWsReconnect();
        }
    };
}

export function closeWebSocket(this: OnlineSaveSession): void {
    const current = this.ws;
    this.ws = null;
    this.wsConnecting = false;
    this.wsReady = false;
    this.wsBinaryEnabled = false;
    this.wsConnectStartedAtMs = 0;
    this.finishChatSend(false);
    this.clearWsProbeTimer();
    if (current) {
        try {
            current.onopen = null;
            current.onmessage = null;
            current.onerror = null;
            current.onclose = null;
            current.close(1000, 'CLIENT_STOP');
        } catch {
            // Ignore close errors.
        }
    }
}
