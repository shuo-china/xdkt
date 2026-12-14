import type { OnlineSaveSession } from '../OnlineSaveSession';
import { encodeV2 } from '../core/ProtocolV2';
import { gameRequest } from '../MiniGameHost';
import { BIN_OP_FIELD_MOVE_UP, BIN_OP_TOWN_MOVE_UP, encodeClientMoveBinary } from '../core/PresenceBinaryCodec';
import type { TownEnterPayload, TownMovePayload, TownStatePayload } from '../core/TownPresenceTypes';
import type { FieldAttackPayload, FieldAttackStartPayload, FieldEnterPayload, FieldMovePayload, FieldStatePayload, PkMode } from '../core/FieldPresenceTypes';

export async function executeRoleAction<T = any>(this: OnlineSaveSession, 
    action: string,
    params: Record<string, unknown> = {}
): Promise<T> {
    if (this.halted) {
        throw new Error('与服务器的连接已断开，请重新加载');
    }
    const deferredSave = (action === 'travel' || action === 'finish_town_recovery') && !!this.throttleTimer;
    if (deferredSave) {
        if(this.throttleTimer!==null)clearTimeout(this.throttleTimer);
        this.throttleTimer = null;
    }
    const issuedAt = Date.now() + (this.commandTimeOffsetMs || 0);
    const reqId = `a_${++this.reqCounter}_${issuedAt}_${Math.random().toString(36).slice(2, 8)}`;
    try {
        const ack =
            this.ws && this.ws.readyState === 1
                ? await this.sendActionViaWebSocket(action, params, reqId).catch(err => {
                      if (err && (err as any).authoritativeRejection) throw err;
                      return this.sendActionViaHttp(action, params, reqId);
                  })
                : await this.sendActionViaHttp(action, params, reqId);

        this.markLinkUp();
        if (ack.economyDelta && !ack.economySnapshot) {
            this.applyActionLocation(ack, ack.saveRevision);
            this.applyAuthoritativeEconomyDelta(ack.economyDelta, ack.saveRevision);
        } else {
            this.applyAuthoritativeEconomy(ack.economySnapshot, ack.saveRevision, {
                mapId: ack.mapId,
                posX: ack.posX,
                posY: ack.posY,
            });
        }
        if (action === 'revive' && !this.fieldLink.joinId && this.wsReady) {
            const payload = this.fieldPresenceProvider?.();
            if (payload) this.sendFieldEnter(payload);
        }
        return ack.result as T;
    } finally {
        if (deferredSave && this.store && this.store.currentRaw !== this.syncedRaw) {
            this.scheduleFlush(0);
        }
    }
}

export function sendActionViaWebSocket(this: OnlineSaveSession, 
    action: string,
    params: Record<string, unknown>,
    reqId: string
): Promise<any> {
    return this.acks.send(this.ws,'role.action',reqId,{action,params,acceptDelta:2});
}

export async function sendActionViaHttp(this: OnlineSaveSession, 
    action: string,
    params: Record<string, unknown>,
    reqId: string
): Promise<any> {
    const res = await gameRequest(`${this.serverOrigin}/api/v1/role/action`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.token}`,
            'X-Client-Version': this.clientVersion,
        },
        body: JSON.stringify({
            reqId,
            action,
            params,
            clientVersion: this.clientVersion,
        }),
    });
    const data: any = await res.json().catch(() => null);
    if (res.ok && data?.ok) {
        return data;
    }
    this.inspectSaveError(res.status, data?.errorCode, data?.message, data?.version);
    const err: any = new Error(data?.message || `操作失败 (${res.status})`);
    err.authoritativeRejection = true;
    throw err;
}

export function sendCommand(this: OnlineSaveSession, payload: Record<string, unknown>): boolean {
    if (this.halted || !this.ws || this.ws.readyState !== 1) return false;
    try {
        this.ws.send(encodeV2(payload).buffer);
        return true;
    } catch {
        return false;
    }
}

export function sendWsBinary(this: OnlineSaveSession, data: Uint8Array): boolean {
    if (this.halted || !this.ws || this.ws.readyState !== 1) return false;
    try {
        this.ws.send(encodeV2(data).buffer);
        return true;
    } catch {
        return false;
    }
}

export function sendTownEnter(this: OnlineSaveSession, payload: TownEnterPayload): boolean {
    this.activeTownMapId = payload.mapId || 'mengzhong';
    return this.sendCommand({ type: 'town.enter', ...payload });
}

export function sendTownMove(this: OnlineSaveSession, payload: TownMovePayload): boolean {
    if (this.wsBinaryEnabled) {
        return this.sendWsBinary(
            encodeClientMoveBinary(
                BIN_OP_TOWN_MOVE_UP,
                payload.x,
                payload.y,
                payload.facing,
                payload.moving,
                payload.cseq
            )
        );
    }
    return this.sendCommand({ type: 'town.move', ...payload });
}

export function sendTownState(this: OnlineSaveSession, payload: TownStatePayload): boolean {
    return this.sendCommand({ type: 'town.state', ...payload });
}

export function sendTownLeave(this: OnlineSaveSession): boolean {
    return this.sendCommand({ type: 'town.leave' });
}

export function sendFieldEnter(this: OnlineSaveSession, payload: FieldEnterPayload): boolean {
    this.activeFieldMapId = payload.mapId || '';
    return this.fieldLink.enter(payload);
}

export function sendFieldMove(this: OnlineSaveSession, payload: FieldMovePayload): boolean {
    // A spawn overlap correction can be generated while applying the initial snapshot.
    if (!this.fieldLink.acceptsTicks) return false;
    if (this.wsBinaryEnabled) {
        return this.sendWsBinary(
            encodeClientMoveBinary(
                BIN_OP_FIELD_MOVE_UP,
                payload.x,
                payload.y,
                payload.facing,
                payload.moving,
                payload.cseq
            )
        );
    }
    return this.sendCommand({ type: 'field.move', ...payload });
}

export function sendFieldMinimapSync(this: OnlineSaveSession): boolean {
    return this.sendCommand({ type: 'field.minimap_sync' });
}

export function sendFieldState(this: OnlineSaveSession, payload: FieldStatePayload): boolean {
    return this.sendCommand({ type: 'field.state', ...payload });
}

export function sendFieldPkMode(this: OnlineSaveSession, pkMode: PkMode): boolean {
    return this.sendCommand({ type: 'field.pk_mode', pkMode });
}

export function sendFieldAttackStart(this: OnlineSaveSession, payload: FieldAttackStartPayload): boolean {
    if (!this.fieldLink.ready) return false;
    if (this.sendCommand({ type: 'field.attack_start', ...payload, joinId: this.fieldLink.joinId })) return true;
    this.fieldLink.sendFailed();
    return false;
}

export function sendFieldAttack(this: OnlineSaveSession, payload: FieldAttackPayload): boolean {
    if (!this.fieldLink.ready) return false;
    this.fieldLink.setPendingAttack(payload.targetKind, payload.targetId);
    if (this.sendCommand({ type: 'field.attack', ...payload, joinId: this.fieldLink.joinId })) return true;
    this.fieldLink.sendFailed();
    return false;
}

export function sendFieldGroundDropPickup(this: OnlineSaveSession, dropId: string): boolean {
    return this.sendCommand({ type: 'field.drop.pickup', dropId });
}

export function sendFieldLeave(this: OnlineSaveSession): boolean {
    this.activeFieldMapId = '';
    return this.sendCommand({ type: 'field.leave' });
}
