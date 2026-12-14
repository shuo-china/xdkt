import type { FieldEnterPayload, FieldServerEvent } from '../core/FieldPresenceTypes';
import type { OnlineSaveSession } from '../OnlineSaveSession';
import { ONLINE_HEARTBEAT_TIMEOUT_MS, ONLINE_RESUME_PROBE_TIMEOUT_MS } from '../OnlineConfig';

type Phase = 'idle' | 'entering' | 'snapshot' | 'verifying' | 'ready' | 'retry' | 'blocked';
const SYNCING = '正在重新同步战斗…';
const COMBAT_PROBE_RETRY_MS = 400;
const COMBAT_WARNING_DELAY_MS = 800;

/** A live socket can outlast a room. Only the current admission owns the delta stream. */
export class FieldLink {
    private phase: Phase = 'idle';
    private serial = 0;
    private map = '';
    private mode: FieldEnterPayload['mode'];
    private farCount = 0;
    private receivedHp = false;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private attempts = 0;
    private onReady?: (ready: boolean) => void;
    private pending?: { kind: 'monster' | 'player'; id: number };
    private confirming = false;
    private checkAction?: 'field.attack_start' | 'field.attack';
    private hidden = false;
    private status = '';

    constructor(private readonly session: OnlineSaveSession) {}

    get ready(): boolean { return this.phase === 'ready' && !this.hidden; }
    get joinId(): number { return this.phase === 'ready' || this.phase === 'verifying' ? this.serial : 0; }
    get acceptsTicks(): boolean { return this.phase === 'snapshot' || !!this.joinId; }
    get probeAction() { return this.phase === 'verifying' ? this.checkAction : undefined; }
    get warning(): string { return this.status; }

    attach(onReady?: (ready: boolean) => void): void {
        this.reset('idle');
        this.onReady = onReady;
        this.checkAction = undefined;
        this.attempts = 0;
        this.setStatus('');
        this.onReady?.(false);
    }

    private setStatus(status: string): void {
        if (status === this.status) return;
        this.status = status;
        this.session.notify();
    }

    showWaiting(): void {
        if (!this.ready && this.phase !== 'blocked' && this.session.fieldPresenceProvider) this.setStatus(SYNCING);
    }

    private clearTimer(): void {
        if (this.timer !== null) clearTimeout(this.timer);
        this.timer = null;
    }

    private reset(phase: Phase): void {
        this.clearTimer();
        if (this.session.probeJoinId) this.session.clearWsProbeTimer();
        this.phase = phase;
        if (this.pending) this.checkAction = 'field.attack_start';
        this.pending = undefined;
        this.confirming = false;
        this.receivedHp = false;
        this.farCount = 0;
        this.onReady?.(false);
    }

    down(): void {
        this.reset('idle');
        this.setStatus(this.session.fieldPresenceProvider && this.session.active ? SYNCING : '');
    }

    sendFailed(): void {
        this.checkAction = 'field.attack_start';
        this.session.forceReconnectWebSocket(true);
    }

    hide(): void {
        this.hidden = true;
        this.onReady?.(false);
    }

    show(): boolean {
        const wasHidden = this.hidden;
        this.hidden = false;
        return wasHidden;
    }

    resume(): void {
        if (this.phase === 'blocked' || !this.session.wsReady) return;
        const payload = this.session.fieldPresenceProvider?.();
        if (payload) this.session.sendFieldEnter(payload);
    }

    enter(payload: FieldEnterPayload): boolean {
        this.reset('entering');
        if (this.session.probeTimer) this.session.clearWsProbeTimer();
        const joinId = ++this.serial;
        this.map = payload.mapId;
        this.mode = payload.mode;
        this.timer = setTimeout(() => {
            if (this.serial === joinId && !this.joinId) this.session.forceReconnectWebSocket(true);
        }, ONLINE_HEARTBEAT_TIMEOUT_MS);
        if (this.session.sendCommand({ type: 'field.enter', ...payload, joinId })) return true;
        this.session.forceReconnectWebSocket(true);
        return false;
    }

    recover(roomConfirmed = false): void {
        if (!this.session.fieldPresenceProvider || this.phase === 'retry' || this.phase === 'blocked') return;
        this.reset('retry');
        this.setStatus(SYNCING);
        const attempt = this.attempts++;
        const delay = roomConfirmed && !attempt ? 0 : Math.min(10000, 250 * 2 ** Math.min(6, attempt));
        this.timer = setTimeout(() => {
            this.timer = null;
            if (!this.session.active || this.session.halted || !this.session.wsReady) return;
            const payload = this.session.fieldPresenceProvider?.();
            if (payload) this.session.sendFieldEnter(payload);
        }, delay);
    }

    block(joinId: number | undefined, denied: boolean): boolean {
        if (!this.session.fieldPresenceProvider || (joinId && this.serial !== joinId)) return false;
        this.reset('blocked');
        this.setStatus(denied ? '当前地图与服务器不一致，请通过传送入口重新进入' : '');
        return true;
    }

    /** Called before WorldEvents.observe, so stale frames cannot rewrite the slot or HP dictionaries. */
    accept(msg: any): boolean {
        if (msg.type === 'field.unavailable') {
            if (msg.joinId === this.serial) this.recover();
            return false;
        }
        if (msg.type === 'field.snapshot') {
            if (this.phase !== 'entering' || msg.joinId !== this.serial) return false;
            if (msg.mapId !== this.map || (this.mode && msg.mode !== this.mode) ||
                msg.self?.userId !== this.session.userId || !Number.isFinite(msg.self.hp) ||
                !Array.isArray(msg.players) || !Array.isArray(msg.monsters) ||
                !Number.isSafeInteger(msg.farCount) || msg.farCount < 0) {
                this.recover();
                return false;
            }
            this.phase = 'snapshot';
            this.farCount = msg.farCount;
            return true;
        }
        if (!this.acceptsTicks || (msg.mapId && msg.mapId !== this.map)) return false;
        if ((msg.type === 'field.pk.rejected' || msg.type === 'field.pk.windup') &&
            (!this.ready || msg.joinId !== this.serial)) return false;
        if (msg.type === 'field.summary' && this.farCount) {
            if (msg.data?.length !== this.farCount * 5) {
                this.recover();
                return false;
            }
            this.farCount = 0;
        }
        if (msg.type === 'field.ready') {
            if (msg.joinId !== this.serial || this.phase !== 'snapshot') return false;
            if (this.farCount || !this.receivedHp) {
                this.recover();
                return false;
            }
            this.clearTimer();
            this.finishAdmission();
            return false;
        }
        return true;
    }

    private finishAdmission(): void {
        // After a lost strike, verify both command routes without a target or any damage.
        // A fresh snapshot alone cannot demonstrate that outgoing combat commands work.
        if (this.checkAction) {
            this.phase = 'verifying';
            this.session.clearWsProbeTimer();
            this.session.probeWebSocketHealth(ONLINE_RESUME_PROBE_TIMEOUT_MS, COMBAT_PROBE_RETRY_MS);
            return;
        }
        this.phase = 'ready';
        this.session.reconnectAttempt = 0;
        this.attempts = 0;
        this.setStatus('');
        if (!this.hidden) this.onReady?.(true);
    }

    setPendingAttack(kind: 'monster' | 'player', id: number): void {
        this.pending = { kind, id };
    }

    private settleAttack(): void {
        this.pending = undefined;
        if (!this.confirming) return;
        this.confirming = false;
        this.clearTimer();
        this.session.clearWsProbeTimer();
        this.setStatus('');
    }

    observe(event: FieldServerEvent): void {
        if (event.type === 'disconnected') { this.down(); return; }
        if (event.mapId !== this.map) return;
        if (this.phase === 'snapshot' && event.type === 'players.hp' &&
            event.players.some(p => p.userId === this.session.userId)) this.receivedHp = true;
        if (!this.pending) return;
        const { kind, id } = this.pending;
        if (event.type === 'combat.hit' && event.hits.some(h =>
                h.attackerKind === 'player' && h.attackerId === this.session.userId &&
                h.targetKind === kind && h.targetId === id)) {
            this.settleAttack();
        } else if (event.type === 'player.death' && event.userId === this.session.userId) {
            this.settleAttack();
        } else if (kind === 'player') {
            if ((event.type === 'pk.rejected' && event.targetId === id) ||
                ((event.type === 'player.leave' || event.type === 'player.death' || event.type === 'player.revive') &&
                    event.userId === id)) this.settleAttack();
        } else if ((event.type === 'monsters.reconcile' && event.monsters.some(m => m.id === id)) ||
            (event.type === 'monster.death' && event.monsterId === id) ||
            (event.type === 'summary' && event.data.some((n,i,a) => i % 5 === 0 && n === id && a[i+3] === 0)) ||
            (event.type === 'monster.spawn' && event.monster.id === id)) {
            this.settleAttack();
        }
    }

    canPredict(): boolean {
        if (!this.ready) return false;
        if (!this.pending) return true;
        if (!this.confirming) {
            this.confirming = true;
            // An older heartbeat may precede the release. Only a new, ordered room probe
            // can distinguish a lost reply from a slow hit. Never resend a real attack.
            this.session.clearWsProbeTimer();
            this.timer = setTimeout(() => {
                this.timer = null;
                if (this.confirming) this.setStatus(SYNCING);
            }, COMBAT_WARNING_DELAY_MS);
            this.session.probeWebSocketHealth(ONLINE_HEARTBEAT_TIMEOUT_MS, COMBAT_PROBE_RETRY_MS);
        }
        return false;
    }

    confirmed(): void {
        if (this.phase === 'verifying') {
            this.checkAction = this.checkAction === 'field.attack_start' ? 'field.attack' : undefined;
            this.finishAdmission();
            return;
        }
        // The ordered stream advanced beyond our release without a result or rejection.
        if (this.confirming && this.pending) this.recover(true);
    }
}
