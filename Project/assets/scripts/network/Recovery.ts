import type { OnlineSaveSession } from '../OnlineSaveSession';
import { platformAdapter } from '../platform/PlatformAdapter';
import { gameRequest, miniGameHost } from '../MiniGameHost';
import { chooseRole, showConnectionNotice } from '../CloudRole';
import { ONLINE_OFFLINE_PAUSE_MS, ONLINE_OFFLINE_PROBE_MS, ONLINE_RESUME_PROBE_TIMEOUT_MS, ONLINE_STALE_RECONNECT_MS } from '../OnlineConfig';
import { applyUpdateOrReload } from '../OnlinePlatform';

export function resumeFromForeground(this: OnlineSaveSession, ignoreVisibilityState: boolean): void {
    if (!this.active || this.halted) return;
    if (!ignoreVisibilityState && platformAdapter().isHidden()) {
        return;
    }
    const wasHidden = this.fieldLink.show();
    if (!this.isBrowserOnline()) {
        if (this.ws) this.forceReconnectWebSocket(true);
        return;
    }

    const now = Date.now();
    const socket = this.ws;

    if (!socket || socket.readyState === 3 || socket.readyState === 2) {
        this.lastForegroundResumeMs = now;
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        this.reconnectAttempt = 0;
        this.connectWebSocket();
        if (this.store?.currentRaw !== this.syncedRaw) {
            void this.flushNow('reconnect');
        }
        return;
    }

    if (this.wsConnecting || socket.readyState === 0) {
        if (this.wsConnectStartedAtMs > 0 && now - this.wsConnectStartedAtMs >= 5000) {
            this.lastForegroundResumeMs = now;
            this.forceReconnectWebSocket();
        }
        return;
    }

    if (!wasHidden && now - this.lastForegroundResumeMs < 500) return;
    this.lastForegroundResumeMs = now;

    const idleMs = this.lastWsActivityMs > 0 ? now - this.lastWsActivityMs : 0;
    if (!this.wsReady || idleMs >= ONLINE_STALE_RECONNECT_MS) {
        this.forceReconnectWebSocket();
        return;
    }

    if (wasHidden && this.fieldPresenceProvider) this.fieldLink.resume();
    else this.probeWebSocketHealth(ONLINE_RESUME_PROBE_TIMEOUT_MS);
}

export function markLinkDown(this: OnlineSaveSession): void {
    if (!this.active || this.halted) return;
    if (this.linkDownSinceMs === 0) this.linkDownSinceMs = Date.now();
    if (this.offlinePaused) return;
    const wait = this.linkDownSinceMs + ONLINE_OFFLINE_PAUSE_MS - Date.now();
    this.armOfflineCheck(Math.max(ONLINE_OFFLINE_PROBE_MS, wait));
}

export function markLinkUp(this: OnlineSaveSession): void {
    this.linkDownSinceMs = 0;
    this.clearOfflineTimer();
    if (!this.offlinePaused) return;
    this.offlinePaused = false;
    this.offlineNotice?.close();
    this.offlineNotice = null;
    this.offlineHook?.(false);
    const wasDirty = Boolean(this.syncedRaw && this.store?.currentRaw !== this.syncedRaw);
    if (wasDirty) {
        void this.flushNow('reconnect');
    } else {
        this.clearDirtyWarning();
    }
    this.notify();
}

export function armOfflineCheck(this: OnlineSaveSession, delayMs: number): void {
    if (this.offlineTimer) return;
    this.offlineTimer = setTimeout(() => {
        this.offlineTimer = null;
        void this.checkOffline();
    }, delayMs);
}

export function clearOfflineTimer(this: OnlineSaveSession): void {
    if (this.offlineTimer) {
        clearTimeout(this.offlineTimer);
        this.offlineTimer = null;
    }
}

export async function checkOffline(this: OnlineSaveSession): Promise<void> {
    if (!this.active || this.halted || this.linkDownSinceMs === 0) return;
    let recovered = this.wsReady && this.ws?.readyState === 1;
    if (!recovered && (await this.probeServer())) {
        if (!this.active || this.halted) return;
        // Server answers again: retry the socket right away instead of waiting out the backoff.
        this.reconnectAttempt = 0;
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        this.connectWebSocket();
        recovered = this.wsReady && this.ws?.readyState === 1;
    }
    if (!this.active || this.halted) return;
    if (recovered) {
        this.markLinkUp();
        return;
    }
    if (this.linkDownSinceMs === 0) this.linkDownSinceMs = Date.now();
    this.enterOffline();
    this.armOfflineCheck(ONLINE_OFFLINE_PROBE_MS);
}

export async function probeServer(this: OnlineSaveSession): Promise<boolean> {
    if (!this.serverOrigin || !this.isBrowserOnline()) return false;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => controller?.abort(), 4000);
    try {
        const res = await gameRequest(`${this.serverOrigin}/api/v1/health`, {
            cache: 'no-store',
            signal: controller?.signal,
        });
        return res.ok;
    } catch {
        return false;
    } finally {
        clearTimeout(timer);
    }
}

export function enterOffline(this: OnlineSaveSession): void {
    if (this.offlinePaused) return;
    this.offlinePaused = true;
    this.offlineHook?.(true);
    this.notify();
    const host = miniGameHost();
    if (host) {
        host.api.showToast?.({ title: '网络已断开，正在重连', icon: 'none' });
        return;
    }
    if (typeof document === 'undefined') return;
    this.offlineNotice = showConnectionNotice(
        '与服务器断开连接',
        '正在自动重连，恢复后将继续游戏并同步进度。请勿刷新或关闭页面，以免丢失未同步的进度。',
        '立即重试',
        () => this.retryConnectionNow()
    );
}

export function retryConnectionNow(this: OnlineSaveSession): Promise<void> {
    this.clearOfflineTimer();
    return this.checkOffline();
}

export function resetOfflineState(this: OnlineSaveSession): void {
    this.clearOfflineTimer();
    this.linkDownSinceMs = 0;
    this.offlineNotice?.close();
    this.offlineNotice = null;
    if (this.offlinePaused) {
        this.offlinePaused = false;
        this.offlineHook?.(false);
    }
}

export function scheduleWsReconnect(this: OnlineSaveSession): void {
    if (!this.active || this.halted || this.reconnectTimer) return;
    const delay = Math.min(15000, 1000 * Math.pow(2, Math.min(4, this.reconnectAttempt++)));
    this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        this.connectWebSocket();
    }, delay);
}

export function handleTerminalBlock(this: OnlineSaveSession, 
    kind: 'force_update' | 'maintenance' | 'kicked' | 'banned' | 'conflict',
    heading: string,
    message: string
): void {
    if (this.halted) return;
    this.halted = true;
    this.stop();
    this.fatalHaltHook?.(true);
    this.notify();

    const host = miniGameHost();
    if (host) {
        host.api.showModal({ title: heading, content: message, showCancel: false,
            success: () => applyUpdateOrReload() });
        return;
    }
    if (typeof document === 'undefined') return;
    const primaryCaption =
        kind === 'force_update'
            ? '立即更新'
            : kind === 'kicked' || kind === 'conflict'
            ? '重新登录'
            : '重新加载';

    this.dialogVisible = true;
    this.notify();
    void chooseRole(heading, message, [primaryCaption]).then(() => {
        this.dialogVisible = false;
        this.notify();
        applyUpdateOrReload();
    });
}
