import { RequestQueue, ServerClock } from './network/RequestQueue';
import { WorldEvents } from './network/WorldEvents';
import { platformAdapter } from './platform/PlatformAdapter';
import { gameRequest } from './MiniGameHost';
import { prettyTime } from './CloudRole';
import { AnnouncementData } from './AnnouncementBody';
import type { EconomyDeltaPatch, EconomySave } from './core/EconomyStore';
import { effectiveClientVersion, ONLINE_RESUME_PROBE_TIMEOUT_MS, ONLINE_UNSYNCED_WARN_MS } from './OnlineConfig';
import { OnlinePlatformId, watchContainerUpdate } from './OnlinePlatform';
import { PlayerSaveStorage, SaveStorage } from './core/PlayerSaveStorage';
import type { TownEnterPayload, TownServerEvent } from './core/TownPresenceTypes';
import type { FieldEnterPayload, FieldServerEvent } from './core/FieldPresenceTypes';
import { FieldLink } from './network/FieldLink';
import { ChatStore } from './ChatStore';
import type { ChatChannelId } from './ChatStore';
import { OnlineStartupBlockError, OnlineSessionOptions } from './network/SessionTypes';
import { applyAuthoritativeEconomyDelta, applyAuthoritativeEconomy, applyActionLocation, onLocalStoreMutated, updateLocation, scheduleFlush, manual, flushNow, clearDirtyWarning, pushViaWebSocket, pushViaHttp, inspectSaveError } from './network/SaveSync';
import { fetchLevelRanking, fetchAnnouncement, postLogin, open, renameRole, submitRoleName, sendRoleNameViaWebSocket, sendRoleNameViaHttp, syncTapProfile } from './network/LoginSession';
import { executeRoleAction, sendActionViaWebSocket, sendActionViaHttp, sendCommand, sendWsBinary, sendTownEnter, sendTownMove, sendTownState, sendTownLeave, sendFieldEnter, sendFieldMove, sendFieldMinimapSync, sendFieldState, sendFieldPkMode, sendFieldAttackStart, sendFieldAttack, sendFieldGroundDropPickup, sendFieldLeave } from './network/Commands';
import { sendChat, finishChatSend, failChatSend, receiveChatMessage } from './network/ChatChannel';
import { resumeFromForeground, markLinkDown, markLinkUp, armOfflineCheck, clearOfflineTimer, checkOffline, probeServer, enterOffline, retryConnectionNow, resetOfflineState, scheduleWsReconnect, handleTerminalBlock } from './network/Recovery';
import { markWsActivity, clearWsProbeTimer, probeWebSocketHealth, forceReconnectWebSocket, connectWebSocket, closeWebSocket } from './network/Connection';

export {OnlineStartupBlockError} from './network/SessionTypes';
export class OnlineSaveSession extends WorldEvents {
    readonly isOnlineMode = true;
    store: PlayerSaveStorage;
    userId = 0;
    nickname = '';
    needsRoleName = false;
    avatar = '';
    platform: OnlinePlatformId = 'dev';
    readonly clientVersion = effectiveClientVersion();
    saveRevision = 1;
    savedMapId = 'mengzhong';
    savedPosX = 0;
    savedPosY = 0;
    restoredMessage = '';
    announcement: AnnouncementData | null = null;
    /** Chat history persists with the session across scene switches. */
    readonly chat = new ChatStore();

    serverOrigin = '';
    token = '';
    syncedRaw: string | null = null;
    syncedCombatRecord: string | null = null;
    // A preference-save ACK can advance saveRevision without delivering any assets.
    appliedEconomyRevision = 0;
    appliedLocationRevision = 0;
    suppressMutationDepth = 0;
    economySyncHandler: ((snapshot: EconomySave) => void) | null = null;
    economyDeltaHandler: ((delta: EconomyDeltaPatch) => boolean) | null = null;
    lastSyncTimeMs = 0;
    dirtySinceMs = 0;
    active = false;
    halted = false;
    syncing = false;
    dialogVisible = false;
    ws: WebSocket | null = null;
    wsConnecting = false;
    wsReady = false;
    wsBinaryEnabled = false;
    readonly clock=new ServerClock();
    get frameTime(){return this.clock.time;}
    get serverClock(){return this.clock.now;}

    hasConnectedOnce = false;
    needsFullRolePull = false;
    reconnectAttempt = 0;
    reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    probeTimer: ReturnType<typeof setTimeout> | null = null;
    probeDeadlineMs = 0;
    probeStamp = 0;
    probeJoinId = 0;
    lastWsActivityMs = 0;
    wsConnectStartedAtMs = 0;
    lastForegroundResumeMs = 0;
    private containerLifecycleCleanup: (() => void) | null = null;
    throttleTimer: ReturnType<typeof setTimeout> | null = null;
    warnTimer: ReturnType<typeof setTimeout> | null = null;
    inFlightFlush: Promise<boolean> | null = null;
    readonly acks=new RequestQueue();
    pendingChatSend: {
        channel: ChatChannelId;
        text: string;
        sentAt: number;
        resolve: (accepted: boolean) => void;
        timer: ReturnType<typeof setTimeout>;
    } | null = null;
    reqCounter = 0;
    // Kept across socket reconnects so HTTP fallback does not depend on phone clock accuracy.
    commandTimeOffsetMs = 0;
    private readonly listeners = new Set<() => void>();
    private readonly townListeners = new Set<(event: TownServerEvent) => void>();
    townPresenceProvider: (() => TownEnterPayload | null) | null = null;
    private readonly fieldListeners = new Set<(event: FieldServerEvent) => void>();
    fieldPresenceProvider: (() => FieldEnterPayload | null) | null = null;
    readonly fieldLink = new FieldLink(this);
    fatalHaltHook?: (halted: boolean) => void;
    /** First moment the WebSocket or a save request failed; 0 while the link is healthy. */
    linkDownSinceMs = 0;
    offlineTimer: ReturnType<typeof setTimeout> | null = null;
    offlinePaused = false;
    offlineHook?: (offline: boolean) => void;
    offlineNotice: { close(): void } | null = null;
    readonly memoryValues = new Map<string, string>();
    readonly memoryDisk: SaveStorage = {
        listKeys: () => Array.from(this.memoryValues.keys()),
        getItem: key => this.memoryValues.get(key) ?? null,
        setItem: (key, value) => {
            this.memoryValues.set(key, value);
        },
    };

    constructor(readonly opts: OnlineSessionOptions) {
        super();
        this.fatalHaltHook = opts.onFatalHalt;
        watchContainerUpdate();
    }

    setFatalHaltHook(fn: (halted: boolean) => void): void {
        this.fatalHaltHook = fn;
        if (this.halted) fn(true);
    }

    /** Called with true when a lasting server outage pauses play, false once it recovers. */
    setOfflineHook(fn: (offline: boolean) => void): void {
        this.offlineHook = fn;
        if (this.offlinePaused) fn(true);
    }

    setEconomySyncHandler(fn: ((snapshot: EconomySave) => void) | null): void {
        this.economySyncHandler = fn;
    }

    setEconomyDeltaHandler(fn: ((delta: EconomyDeltaPatch) => boolean) | null): void {
        this.economyDeltaHandler = fn;
    }

    readonly applyAuthoritativeEconomyDelta = applyAuthoritativeEconomyDelta;

    readonly applyAuthoritativeEconomy = applyAuthoritativeEconomy;

    readonly applyActionLocation = applyActionLocation;

    readonly fetchLevelRanking = fetchLevelRanking;

    readonly fetchAnnouncement = fetchAnnouncement;

    readonly executeRoleAction = executeRoleAction;

    readonly sendActionViaWebSocket = sendActionViaWebSocket;

    readonly sendActionViaHttp = sendActionViaHttp;

    get offline(): boolean {
        return this.offlinePaused;
    }

    get showingDialog(): boolean {
        return this.dialogVisible;
    }
    get canSyncTapProfile(): boolean {
        return false;
    }
    get cloudId(): string {
        return this.userId ? `${this.userId} · v${this.clientVersion}` : '—';
    }
    get lastBackup(): string {
        if (this.halted) return '连接已断开';
        if (this.syncing || (this.syncedRaw && this.store?.currentRaw !== this.syncedRaw)) {
            return `同步中（#${this.saveRevision}）`;
        }
        const timeStr = this.lastSyncTimeMs ? prettyTime(this.lastSyncTimeMs) : '刚刚';
        return `已同步 #${this.saveRevision} · ${timeStr}`;
    }
    get warning(): string {
        if (this.halted) return '';
        if (this.fieldLink.warning) return this.fieldLink.warning;
        if (this.dirtySinceMs > 0 && Date.now() - this.dirtySinceMs >= ONLINE_UNSYNCED_WARN_MS) {
            return '网络重连中，正在同步云端存档…';
        }
        return '';
    }

    subscribe(fn: () => void): () => void {
        this.listeners.add(fn);
        return () => this.listeners.delete(fn);
    }

    subscribeTownEvents(fn: (event: TownServerEvent) => void): () => void {
        this.townListeners.add(fn);
        return () => this.townListeners.delete(fn);
    }

    setTownPresenceProvider(provider: (() => TownEnterPayload | null) | null): void {
        this.townPresenceProvider = provider;
        if (provider && this.wsReady && this.ws?.readyState === 1 && !this.halted) {
            const snapshot = provider();
            if (snapshot) this.sendTownEnter(snapshot);
        }
    }

    emitTownEvent(event: TownServerEvent): void {
        for (const fn of this.townListeners) {
            try {
                fn(event);
            } catch {
                // Keep socket dispatcher resilient.
            }
        }
    }

    readonly sendCommand = sendCommand;

    readonly sendWsBinary = sendWsBinary;

    readonly sendTownEnter = sendTownEnter;

    readonly sendTownMove = sendTownMove;

    readonly sendTownState = sendTownState;

    readonly sendTownLeave = sendTownLeave;

    subscribeFieldEvents(fn: (event: FieldServerEvent) => void): () => void {
        this.fieldListeners.add(fn);
        return () => this.fieldListeners.delete(fn);
    }

    setFieldPresenceProvider(provider: (() => FieldEnterPayload | null) | null, onReady?: (ready: boolean) => void): void {
        this.fieldPresenceProvider = provider;
        this.fieldLink.attach(onReady);
        if (provider && this.wsReady && this.ws?.readyState === 1 && !this.halted) {
            const snapshot = provider();
            if (snapshot) this.sendFieldEnter(snapshot);
        }
    }

    emitFieldEvent(event: FieldServerEvent): void {
        this.fieldLink.observe(event);
        for (const fn of this.fieldListeners) {
            try {
                fn(event);
            } catch (error) {
                console.error('Field event failed', event.type, error);
                if (event.type !== 'disconnected') this.fieldLink.recover();
            }
        }
    }

    readonly sendFieldEnter = sendFieldEnter;

    readonly sendFieldMove = sendFieldMove;

    readonly sendFieldMinimapSync = sendFieldMinimapSync;

    readonly sendFieldState = sendFieldState;

    readonly sendFieldPkMode = sendFieldPkMode;

    readonly sendFieldAttackStart = sendFieldAttackStart;

    readonly sendFieldAttack = sendFieldAttack;

    readonly sendFieldGroundDropPickup = sendFieldGroundDropPickup;

    readonly sendFieldLeave = sendFieldLeave;

    get chatConnected(): boolean {
        return !this.halted && this.wsReady && this.ws?.readyState === 1;
    }

    readonly sendChat = sendChat;

    readonly finishChatSend = finishChatSend;

    readonly failChatSend = failChatSend;

    readonly receiveChatMessage = receiveChatMessage;

    notify(): void {
        for (const fn of this.listeners) fn();
    }

    isBrowserOnline(): boolean {
        return platformAdapter().isOnline();
    }

    readonly postLogin = postLogin;

    readonly open = open;

    readonly onLocalStoreMutated = onLocalStoreMutated;

    readonly updateLocation = updateLocation;

    readonly scheduleFlush = scheduleFlush;

    readonly manual = manual;

    readonly renameRole = renameRole;

    readonly submitRoleName = submitRoleName;

    readonly sendRoleNameViaWebSocket = sendRoleNameViaWebSocket;

    readonly sendRoleNameViaHttp = sendRoleNameViaHttp;

    readonly syncTapProfile = syncTapProfile;

    readonly flushNow = flushNow;

    readonly clearDirtyWarning = clearDirtyWarning;

    readonly pushViaWebSocket = pushViaWebSocket;

    readonly pushViaHttp = pushViaHttp;

    readonly inspectSaveError = inspectSaveError;

    activate(): void {
        if (this.active) return;
        this.active = true;
        this.containerLifecycleCleanup = platformAdapter().subscribe({
            show: fromHost => this.resumeFromForeground(fromHost),
            hide: () => { this.fieldLink.hide(); this.handleUnloadFlush(); },
            online: this.handleOnline,
            offline: () => this.forceReconnectWebSocket(true),
        });
        this.connectWebSocket();
        if (this.store?.currentRaw !== this.syncedRaw) {
            this.scheduleFlush(300);
        }
    }

    stop(): void {
        this.active = false;
        this.fieldLink.down();
        if (this.throttleTimer) {
            clearTimeout(this.throttleTimer);
            this.throttleTimer = null;
        }
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        if (this.heartbeatTimer) {
            clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = null;
        }
        this.clearWsProbeTimer();
        this.clearDirtyWarning();
        this.resetOfflineState();
        this.containerLifecycleCleanup?.();
        this.containerLifecycleCleanup = null;
        this.closeWebSocket();
    }

    private handleOnline = (): void => {
        if (!this.active || this.halted) return;
        this.reconnectAttempt = 0;
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        if (this.ws && this.ws.readyState === 1) {
            this.probeWebSocketHealth(ONLINE_RESUME_PROBE_TIMEOUT_MS);
        } else {
            this.connectWebSocket();
        }
        if (this.store?.currentRaw !== this.syncedRaw) {
            void this.flushNow('reconnect');
        }
    };

    /** Verify or immediately rebuild the WebSocket after returning from background / sleep. */
    readonly resumeFromForeground = resumeFromForeground;;

    readonly markWsActivity = markWsActivity;

    readonly clearWsProbeTimer = clearWsProbeTimer;

    readonly probeWebSocketHealth = probeWebSocketHealth;

    readonly forceReconnectWebSocket = forceReconnectWebSocket;

    private handleUnloadFlush = (): void => {
        if (!this.active || this.halted || !this.store || !this.isBrowserOnline()) return;
        const raw = this.store.currentRaw;
        if (!raw || raw === this.syncedRaw) return;
        const combatRecord = this.store.getItem('project.combat');
        const body = JSON.stringify({
            token: this.token,
            clientVersion: this.clientVersion,
            prefsOnly: true,
            baseRevision: this.saveRevision,
            ...(combatRecord !== null ? { combatRecord } : {}),
            mapId: this.savedMapId,
            posX: Math.round(this.savedPosX * 100) / 100,
            posY: Math.round(this.savedPosY * 100) / 100,
            reason: 'unload',
        });
        try {
            void gameRequest(`${this.serverOrigin}/api/v1/role/save-beacon`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body,
                keepalive: true,
            }).catch(() => {});
        } catch {
            // Ignore unload fetch errors.
        }
    };

    readonly connectWebSocket = connectWebSocket;

    readonly markLinkDown = markLinkDown;

    readonly markLinkUp = markLinkUp;

    readonly armOfflineCheck = armOfflineCheck;

    readonly clearOfflineTimer = clearOfflineTimer;

    /** Decides whether a lasting outage is real (pause) or the server is back (resume). */
    readonly checkOffline = checkOffline;

    readonly probeServer = probeServer;

    readonly enterOffline = enterOffline;

    readonly retryConnectionNow = retryConnectionNow;

    readonly resetOfflineState = resetOfflineState;

    readonly scheduleWsReconnect = scheduleWsReconnect;

    readonly closeWebSocket = closeWebSocket;

    readonly handleTerminalBlock = handleTerminalBlock;
}
