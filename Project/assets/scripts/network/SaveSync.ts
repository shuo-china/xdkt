import type { OnlineSaveSession } from '../OnlineSaveSession';
import { gameRequest } from '../MiniGameHost';
import type { EconomyDeltaPatch, EconomySave } from '../core/EconomyStore';
import { ONLINE_SAVE_THROTTLE_MS, ONLINE_UNSYNCED_WARN_MS } from '../OnlineConfig';

export function applyAuthoritativeEconomyDelta(this: OnlineSaveSession, 
    delta: EconomyDeltaPatch | undefined,
    saveRevision?: number
): void {
    if (Number.isSafeInteger(saveRevision) && (saveRevision as number) > 0) {
        this.saveRevision = Math.max(this.saveRevision, Number(saveRevision));
    }
    let sequential = true;
    if (delta && this.economyDeltaHandler) {
        if (saveRevision!==undefined && saveRevision < this.appliedEconomyRevision) return;
        this.suppressMutationDepth += 1;
        try {
            sequential = this.economyDeltaHandler(delta);
            if (sequential && Number.isSafeInteger(saveRevision)) {
                this.appliedEconomyRevision = Math.max(this.appliedEconomyRevision, Number(saveRevision));
            }
        } finally {
            this.suppressMutationDepth = Math.max(0, this.suppressMutationDepth - 1);
        }
    }
    const combatDirty =
        this.store !== null && this.store.getItem('project.combat') !== this.syncedCombatRecord;
    if (this.store?.currentRaw && !combatDirty) {
        this.syncedRaw = this.store.currentRaw;
    }
    this.lastSyncTimeMs = Date.now();
    if (!combatDirty) {
        this.clearDirtyWarning();
    }
    this.notify();
    if (!sequential) {
        this.needsFullRolePull = true;
        this.sendCommand({ type: 'role.pull' });
    }
}

export function applyAuthoritativeEconomy(this: OnlineSaveSession, 
    snapshot: EconomySave | undefined,
    saveRevision?: number,
    location?: { mapId?: string; posX?: number; posY?: number }
): void {
    if (location) this.applyActionLocation(location, saveRevision);
    if (saveRevision!==undefined && saveRevision < this.appliedEconomyRevision) return;
    if (Number.isSafeInteger(saveRevision) && (saveRevision as number) > 0) {
        this.saveRevision = Math.max(this.saveRevision, Number(saveRevision));
    }
    if (snapshot && this.economySyncHandler) {
        this.needsFullRolePull = false;
        this.suppressMutationDepth += 1;
        try {
            this.economySyncHandler(snapshot);
            if (Number.isSafeInteger(saveRevision)) {
                this.appliedEconomyRevision = Math.max(this.appliedEconomyRevision, Number(saveRevision));
            }
        } finally {
            this.suppressMutationDepth = Math.max(0, this.suppressMutationDepth - 1);
        }
    }
    const combatDirty =
        this.store !== null && this.store.getItem('project.combat') !== this.syncedCombatRecord;
    if (this.store?.currentRaw && !combatDirty) {
        this.syncedRaw = this.store.currentRaw;
    }
    this.lastSyncTimeMs = Date.now();
    if (!combatDirty) {
        this.clearDirtyWarning();
    }
    this.notify();
}

export function applyActionLocation(this: OnlineSaveSession, location: { mapId?: string; posX?: number; posY?: number }, revision?: number): void {
    if (revision!==undefined && revision < this.appliedLocationRevision) return;
    if (location.mapId) this.savedMapId = location.mapId;
    if (Number.isFinite(location.posX)) this.savedPosX = Number(location.posX);
    if (Number.isFinite(location.posY)) this.savedPosY = Number(location.posY);
    if (Number.isSafeInteger(revision)) this.appliedLocationRevision = Number(revision);
}

export function onLocalStoreMutated(this: OnlineSaveSession): void {
    if (this.halted || this.suppressMutationDepth > 0) return;
    if (this.store?.currentRaw === this.syncedRaw) return;
    if (this.dirtySinceMs === 0) {
        this.dirtySinceMs = Date.now();
        if (!this.warnTimer) {
            this.warnTimer = setTimeout(() => {
                this.warnTimer = null;
                this.notify();
            }, ONLINE_UNSYNCED_WARN_MS + 100);
        }
    }
    this.notify();
    this.scheduleFlush(ONLINE_SAVE_THROTTLE_MS);
}

export function updateLocation(this: OnlineSaveSession, mapId: string, posX: number, posY: number, immediate = false): void {
    if (this.halted) return;
    const mapChanged = Boolean(mapId && mapId !== this.savedMapId);
    if (mapId) this.savedMapId = mapId;
    if (Number.isFinite(posX)) this.savedPosX = posX;
    if (Number.isFinite(posY)) this.savedPosY = posY;
    if (immediate || mapChanged) {
        void this.flushNow(mapChanged ? 'map_switch' : 'location');
    }
}

export function scheduleFlush(this: OnlineSaveSession, delayMs: number): void {
    if (!this.active || this.halted) return;
    if (this.throttleTimer) return;
    this.throttleTimer = setTimeout(() => {
        this.throttleTimer = null;
        void this.flushNow('auto');
    }, Math.max(0, delayMs));
}

export async function manual(this: OnlineSaveSession, feedback?: (reason?: string) => void): Promise<boolean> {
    if (this.halted) {
        feedback?.('当前连接已断开，请重新加载游戏');
        return false;
    }
    const ok = await this.flushNow('manual');
    if (ok) feedback?.();
    else feedback?.('网络波动，暂未同步到服务器，请稍后重试');
    return false;
}

export async function flushNow(this: OnlineSaveSession, reason = 'checkpoint'): Promise<boolean> {
    if (this.halted || !this.store) return false;
    if (this.throttleTimer) {
        clearTimeout(this.throttleTimer);
        this.throttleTimer = null;
    }
    while (this.inFlightFlush) {
        await this.inFlightFlush;
    }
    if (this.halted) return false;
    const snapshotRaw = this.store.currentRaw;
    if (!snapshotRaw) return true;
    if (
        snapshotRaw === this.syncedRaw &&
        reason !== 'map_switch' &&
        reason !== 'location' &&
        reason !== 'manual'
    ) {
        this.clearDirtyWarning();
        return true;
    }
    if (!this.isBrowserOnline()) {
        return false;
    }

    const run = async (): Promise<boolean> => {
        this.syncing = true;
        this.notify();
        try {
            const combatRecord = this.store.getItem('project.combat');
            const payload: Record<string, unknown> = {
                prefsOnly: true,
                baseRevision: this.saveRevision,
                ...(combatRecord !== null ? { combatRecord } : {}),
                mapId: this.savedMapId,
                posX: Math.round(this.savedPosX * 100) / 100,
                posY: Math.round(this.savedPosY * 100) / 100,
                reason,
            };
            const ack =
                this.ws && this.ws.readyState === 1
                    ? await this.pushViaWebSocket(payload).catch(err => {
                          if (err && (err as any).errorCode === 'FORBIDDEN_MAP_OVERRIDE') throw err;
                          return this.halted ? null : this.pushViaHttp(payload);
                      })
                    : await this.pushViaHttp(payload);

            if (!ack) return false;
            const ackRevision = Number(ack.saveRevision);
            if (Number.isSafeInteger(ackRevision) && ackRevision > 0) {
                this.saveRevision = Math.max(this.saveRevision, ackRevision);
            }
            this.syncedRaw = snapshotRaw;
            this.syncedCombatRecord = combatRecord;
            this.lastSyncTimeMs = (Number(ack.savedAt) || Math.floor(Date.now() / 1000)) * 1000;

            this.markLinkUp();
            if (this.store.currentRaw === this.syncedRaw) {
                this.clearDirtyWarning();
            } else {
                // Additional changes occurred while the network request was in flight
                this.scheduleFlush(400);
            }
            return true;
        } catch (err) {
            if ((err as any)?.errorCode === 'FORBIDDEN_MAP_OVERRIDE') {
                // Stale prefsOnly/location flush raced with an authoritative map transition;
                // reschedule only if local prefs still differ from last synced state.
                if (!this.halted && this.store.currentRaw !== this.syncedRaw) {
                    this.scheduleFlush(400);
                }
                return false;
            }
            if (!this.halted) {
                this.markLinkDown();
                this.scheduleFlush(3000);
            }
            return false;
        } finally {
            this.syncing = false;
            this.notify();
        }
    };

    this.inFlightFlush = run();
    try {
        return await this.inFlightFlush;
    } finally {
        this.inFlightFlush = null;
    }
}

export function clearDirtyWarning(this: OnlineSaveSession): void {
    this.dirtySinceMs = 0;
    if (this.warnTimer) {
        clearTimeout(this.warnTimer);
        this.warnTimer = null;
    }
}

export function pushViaWebSocket(this: OnlineSaveSession, payload: Record<string, unknown>): Promise<any> {
    return this.acks.send(this.ws,'save.push','s_'+(++this.reqCounter)+'_'+Date.now(),payload);
}

export async function pushViaHttp(this: OnlineSaveSession, payload: Record<string, unknown>): Promise<any> {
    const res = await gameRequest(`${this.serverOrigin}/api/v1/role/save`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.token}`,
            'X-Client-Version': this.clientVersion,
        },
        body: JSON.stringify({ ...payload, clientVersion: this.clientVersion }),
    });
    const data: any = await res.json().catch(() => null);
    if (res.ok && data?.ok) {
        return data;
    }
    this.inspectSaveError(res.status, data?.errorCode, data?.message, data?.version);
    const err: any = new Error(data?.message || `HTTP ${res.status}`);
    if (data?.errorCode) err.errorCode = data.errorCode;
    throw err;
}

export function inspectSaveError(this: OnlineSaveSession, statusCode: number, errorCode?: string, message?: string, version?: any): void {
    if (statusCode === 426 || errorCode === 'VERSION_OUTDATED' || errorCode === 'SAVE_VERSION_OUTDATED') {
        this.handleTerminalBlock(
            'force_update',
            version?.title || '版本更新提示',
            message || '游戏已更新版本，请重启游戏完成更新。'
        );
    } else if (statusCode === 503 || errorCode === 'SERVER_MAINTENANCE') {
        this.handleTerminalBlock(
            'maintenance',
            version?.title || '停服维护中',
            message || '服务器正在维护升级，请稍后再试。'
        );
    } else if (errorCode === 'SESSION_REPLACED') {
        this.handleTerminalBlock(
            'kicked',
            '账号异地登录',
            message || '您的账号已在其他设备或窗口登录，本窗口已停止存档保护进度。'
        );
    } else if (errorCode === 'ACCOUNT_BANNED' || (statusCode === 403 && !errorCode)) {
        this.handleTerminalBlock('banned', '账号受限', message || '当前账号已被禁用，无法继续游戏。');
    } else if (errorCode === 'REVISION_CONFLICT') {
        this.handleTerminalBlock(
            'conflict',
            '云端存档已更新',
            message || '检测到云端存档版本已变更，请重新加载同步最新进度。'
        );
    }
}
