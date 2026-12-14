import {behaviorRisk} from './BehaviorRisk';
export const INPUT_JITTER_MS = 400;
const MAX_IDLE_CREDIT_MS = 1550;
const RESTRICTED_CORRECTION_INTERVAL_MS = 500;

interface MovementBudget {
    moveSpeed: number;
    moveAllowance: number;
    lastMoveCheckAt: number;
}

export interface InputCadence {
    lastAt: number | null;
    excessMs: number;
    restrictedUntil: number;
}

export function inputCadence(): InputCadence {
    return { lastAt: null, excessMs: 0, restrictedUntil: 0 };
}

// Measure the amount of requested play against elapsed server time. A batch alone is
// insufficient evidence of sustained excess: its preceding network gap pays for it.
export function recordInputDemand(state: InputCadence, now: number, workMs: number, holdMs: number): void {
    if (state.lastAt !== null) {
        const elapsed = Math.max(0, now - state.lastAt);
        if (elapsed >= holdMs) state.excessMs = 0;
        state.excessMs = Math.max(-MAX_IDLE_CREDIT_MS, Math.min(INPUT_JITTER_MS * 2, state.excessMs + workMs - elapsed));
        if (state.excessMs > INPUT_JITTER_MS) state.restrictedUntil = now + holdMs;
    }
    state.lastAt = now;
}

export interface MoveBuffer {
    timer: ReturnType<typeof setTimeout> | null;
    lastSeq?:number;
    lastRequest: { x: number; y: number } | null;
    cadence: InputCadence;
    correctionTimer: ReturnType<typeof setTimeout> | null;
    latestCorrection: (() => void) | null;
    lastCorrectionAt: number;
}

export function moveBuffer(): MoveBuffer {
    return { timer: null, lastRequest: null, cadence: inputCadence(),
        correctionTimer: null, latestCorrection: null, lastCorrectionAt: -Infinity };
}

export function cancelPendingMove(buffer: MoveBuffer): void {
    if (buffer.timer) clearTimeout(buffer.timer);
    buffer.timer = null;
}

export function updatePositionCorrection(buffer: MoveBuffer, now: number, send: (() => void) | null,congested=false): void {
    buffer.latestCorrection = send;
    const interval=now<buffer.cadence.restrictedUntil?RESTRICTED_CORRECTION_INTERVAL_MS:congested?240:0;
    const wait=buffer.lastCorrectionAt+interval-now;
    if (!send || wait <= 0) {
        if (buffer.correctionTimer) clearTimeout(buffer.correctionTimer);
        buffer.correctionTimer = null;
        buffer.latestCorrection = null;
        if (send) {
            buffer.lastCorrectionAt = now;
            send();
        }
        return;
    }
    // A single trailing reply carries the latest input sequence, even if the player stops sending.
    if (!buffer.correctionTimer) {
        buffer.correctionTimer = setTimeout(() => {
            const latest = buffer.latestCorrection;
            buffer.correctionTimer = null;
            buffer.latestCorrection = null;
            buffer.lastCorrectionAt = Date.now();
            latest?.();
        }, wait);
    }
}

export function disposeMoveBuffer(buffer: MoveBuffer): void {
    cancelPendingMove(buffer);
    if (buffer.correctionTimer) clearTimeout(buffer.correctionTimer);
    buffer.correctionTimer = null;
    buffer.latestCorrection = null;
}

// A small deficit can wait for earned distance. Never add the jitter window to the budget.
export function limitMovement(state: MovementBudget & { moveBuffer: MoveBuffer; userId: number; warnings: PacingWarnings },
    distance: number, x: number, y: number, now: number, mapId: string, retry: boolean) {
    refillMovement(state, now);
    const buffer = state.moveBuffer;
    const wasRestricted = now < buffer.cadence.restrictedUntil;
    if (!retry) {
        const last = buffer.lastRequest;
        const travel = last ? Math.hypot(x - last.x, y - last.y) : distance;
        recordInputDemand(buffer.cadence, now, 1000 * travel / state.moveSpeed, INPUT_JITTER_MS * 2);
        buffer.lastRequest = { x, y };
    }
    const restricted = now < buffer.cadence.restrictedUntil;
    // Re-anchor once on a sustained overrun. The sender cannot cash in the jitter
    // window at the end of an overspeed run by flushing delayed positions.
    if (restricted && !wasRestricted) state.moveAllowance = -state.moveSpeed * INPUT_JITTER_MS / 1000;
    // Limit banked travel independently of the shared input cadence. Faster
    // turn and combat updates do not grant additional movement distance.
    if (restricted) state.moveAllowance = Math.min(state.moveAllowance, state.moveSpeed * 0.2);
    const available = Math.max(0, state.moveAllowance);
    if (distance <= available || distance === 0) return { scale: 1, waitMs: 0 };
    const waitMs = Math.ceil(1000 * (distance - state.moveAllowance) / state.moveSpeed);
    if (waitMs > INPUT_JITTER_MS || restricted) {
        notePacing(state, mapId, 'excessMoves', now);
        return { scale: available / distance, waitMs: 0 };
    }
    return { scale: available / distance, waitMs };
}

export function refillMovement(state: MovementBudget, now: number): void {
    const elapsed = Math.max(0, now - state.lastMoveCheckAt);
    state.lastMoveCheckAt += elapsed;
    // Idle time pays for a short burst of batched movement, never a sustained speed bonus.
    state.moveAllowance = Math.min(state.moveSpeed * MAX_IDLE_CREDIT_MS / 1000, state.moveAllowance + elapsed * state.moveSpeed / 1000);
}

export interface PacingWarnings {
    since: number;
    excessMoves: number;
    earlyAttacks: number;
    reportedAt: number;
}

export function pacingWarnings(): PacingWarnings {
    return { since: 0, excessMoves: 0, earlyAttacks: 0, reportedAt: -Infinity };
}

export function notePacing(state: { userId: number; warnings: PacingWarnings }, mapId: string,
    kind: 'excessMoves' | 'earlyAttacks', now: number): void {
    behaviorRisk.observe(state.userId,kind,now,mapId);
}

export function checkedSequence(seq:unknown):number|undefined{
    return typeof seq==='number'&&Number.isSafeInteger(seq)&&seq>0&&seq<=0xffffffff?seq:undefined;
}
export function acceptMovement(buffer:MoveBuffer,userId:number,seq:number|undefined,now:number){
    if(seq===undefined)return true;
    if(buffer.lastSeq!==undefined){
        const d=(seq-buffer.lastSeq)>>>0;
        if(!d||d>=0x80000000){behaviorRisk.observe(userId,'staleMove',now);return false;}
    }
    buffer.lastSeq=seq;return true;
}
