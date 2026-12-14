import { Director, director, EditBox, game, screen, view } from 'cc';

const UNLOCK_SETTLE_MS = 380;
const BLUR_LIFT_HOLD_MS = 180;
const VISIBLE_HEIGHT_GROW_SETTLE_MS = 180;
const IME_INPUT_CLEARANCE_PX = 18;
const IME_MIN_KEYBOARD_HEIGHT_PX = 80;
const IME_TOP_SAFE_MARGIN_PX = 8;
const LIFT_RECHECK_DELAYS_MS = [80, 220, 420] as const;

export interface ImeLiftInput {
    fullHeight: number;
    visibleTop: number;
    visibleBottom: number;
    inputTop: number;
    inputBottom: number;
    clearancePx?: number;
    minKeyboardHeightPx?: number;
}

/**
 * Compute how many CSS pixels to lift #GameDiv upward so the focused input stays
 * visible above the mobile soft keyboard without resizing the WebGL canvas.
 */
export function computeImeLiftPx(params: ImeLiftInput): number {
    const {
        fullHeight,
        visibleTop,
        visibleBottom,
        inputTop,
        inputBottom,
        clearancePx = IME_INPUT_CLEARANCE_PX,
        minKeyboardHeightPx = IME_MIN_KEYBOARD_HEIGHT_PX,
    } = params;
    if (!Number.isFinite(fullHeight) || fullHeight <= 0) return 0;
    if (!Number.isFinite(visibleTop) || !Number.isFinite(visibleBottom)) return 0;
    if (!Number.isFinite(inputTop) || !Number.isFinite(inputBottom) || inputBottom <= inputTop) return 0;

    const visibleHeight = Math.max(0, visibleBottom - visibleTop);
    const keyboardHeight = Math.max(0, fullHeight - visibleHeight);
    if (keyboardHeight < minKeyboardHeightPx) return 0;

    const desiredLift = inputBottom + clearancePx - visibleBottom;
    if (desiredLift <= 0) return 0;

    // Never push the input above the visible top edge, and never expose empty space below #GameDiv.
    const maxLiftForTop = Math.max(0, inputTop - visibleTop - IME_TOP_SAFE_MARGIN_PX);
    const maxLiftForCanvas = Math.max(0, fullHeight - visibleBottom);
    return Math.round(Math.max(0, Math.min(desiredLift, maxLiftForTop, maxLiftForCanvas)));
}

let installed = false;
let imeLocked = false;
let unlockTimer: ReturnType<typeof setTimeout> | null = null;
let liftRecheckTimers: ReturnType<typeof setTimeout>[] = [];
let stableWidth = 0;
let stableHeight = 0;
let currentLiftPx = 0;
let acceptedVisibleHeight = 0;
let pendingVisibleHeight = 0;
let heightGrowthTimer: ReturnType<typeof setTimeout> | null = null;
let blurLiftHoldUntil = 0;
let activeInput: HTMLInputElement | HTMLTextAreaElement | null = null;
let watchedCanvas: HTMLCanvasElement | null = null;

function isTextInputElement(target: EventTarget | null): target is HTMLInputElement | HTMLTextAreaElement {
    if (!target || typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
        return false;
    }
    if (target instanceof HTMLTextAreaElement) return true;
    if (target instanceof HTMLInputElement) {
        const t = (target.type || 'text').toLowerCase();
        return t !== 'button' && t !== 'checkbox' && t !== 'radio' && t !== 'submit' && t !== 'reset' && t !== 'file';
    }
    return false;
}

function getGameDiv(): HTMLElement | null {
    return typeof document !== 'undefined' ? document.getElementById('GameDiv') : null;
}

function getGameContainer(): HTMLElement | null {
    return typeof document !== 'undefined' ? document.getElementById('Cocos3dGameContainer') : null;
}

function recordStableGameDivSize(): void {
    if (imeLocked) return;
    const div = getGameDiv();
    if (!div || div.getAttribute('data-world-map-open') === 'true') return;
    const rect = div.getBoundingClientRect();
    if (rect.width >= 100 && rect.height >= 100) {
        stableWidth = Math.round(rect.width);
        stableHeight = Math.round(rect.height);
    }
}

function resetScrollOffsets(): void {
    if (typeof window !== 'undefined') {
        try {
            if (window.scrollX !== 0 || window.scrollY !== 0) {
                window.scrollTo(0, 0);
            }
        } catch {
            // Ignore WebView scrollTo restrictions.
        }
    }
    if (typeof document === 'undefined') return;
    for (const el of [document.documentElement, document.body, getGameDiv(), getGameContainer()]) {
        if (!el) continue;
        if (el.scrollTop !== 0) el.scrollTop = 0;
        if (el.scrollLeft !== 0) el.scrollLeft = 0;
    }
}

function clearLiftRecheckTimers(): void {
    for (const timer of liftRecheckTimers) {
        clearTimeout(timer);
    }
    liftRecheckTimers = [];
}

function setImeLiftPx(liftPx: number): void {
    const clamped = Math.max(0, Math.round(liftPx));
    if (currentLiftPx === clamped) return;
    currentLiftPx = clamped;
    if (typeof document === 'undefined') return;
    const rootStyle = document.documentElement.style;
    if (clamped > 0) {
        rootStyle.setProperty('--game-ime-lift', `-${clamped}px`);
    } else {
        rootStyle.removeProperty('--game-ime-lift');
    }
}

function readVisibleViewportBounds(fullHeight: number): { visibleTop: number; visibleBottom: number } {
    let visibleTop = 0;
    let visibleBottom = fullHeight;

    if (typeof window !== 'undefined') {
        const vv = window.visualViewport;
        if (vv && Number.isFinite(vv.height) && vv.height > 0) {
            visibleTop = Number.isFinite(vv.offsetTop) ? Math.max(0, vv.offsetTop) : 0;
            visibleBottom = Math.min(visibleBottom, visibleTop + vv.height);
        }
        if (Number.isFinite(window.innerHeight) && window.innerHeight > 0) {
            visibleBottom = Math.min(visibleBottom, window.innerHeight);
        }
    }

    if (typeof navigator !== 'undefined') {
        const vkHeight = (navigator as any).virtualKeyboard?.boundingRect?.height;
        if (typeof vkHeight === 'number' && Number.isFinite(vkHeight) && vkHeight > 0) {
            visibleBottom = Math.min(visibleBottom, fullHeight - vkHeight);
        }
    }

    return { visibleTop, visibleBottom: Math.max(visibleTop, visibleBottom) };
}

function clearPendingHeightGrowth(): void {
    if (heightGrowthTimer !== null) clearTimeout(heightGrowthTimer);
    heightGrowthTimer = null;
}

// Follow the opening keyboard immediately. A taller visible area can be a
// transient WebView reading or a real keyboard dismissal without focusout.
function settledVisibleHeight(height: number): number {
    if (!acceptedVisibleHeight || height <= acceptedVisibleHeight) {
        clearPendingHeightGrowth();
        acceptedVisibleHeight = height;
    } else if (heightGrowthTimer === null || height !== pendingVisibleHeight) {
        clearPendingHeightGrowth();
        pendingVisibleHeight = height;
        heightGrowthTimer = setTimeout(() => {
            heightGrowthTimer = null;
            acceptedVisibleHeight = height;
            updateImeLift();
        }, VISIBLE_HEIGHT_GROW_SETTLE_MS);
    }
    return acceptedVisibleHeight;
}

function updateImeLift(): void {
    if (!imeLocked || typeof document === 'undefined') {
        setImeLiftPx(0);
        return;
    }
    const div = getGameDiv();
    const input = activeInput && activeInput.isConnected ? activeInput : (isTextInputElement(document.activeElement) ? document.activeElement : null);
    if (!div || !input || !div.contains(input)) {
        return;
    }
    const inputRect = input.getBoundingClientRect();
    if (inputRect.height <= 0 || inputRect.width <= 0) {
        return;
    }
    const divRect = div.getBoundingClientRect();
    const fullHeight = stableHeight > 0 ? stableHeight : Math.round(divRect.height);
    if (fullHeight <= 0) return;

    // Derive unshifted layout coordinates relative to #GameDiv so mid-transition transforms never cause feedback loops.
    const unshiftedTop = div.offsetTop + (inputRect.top - divRect.top);
    const unshiftedBottom = div.offsetTop + (inputRect.bottom - divRect.top);
    const bounds = readVisibleViewportBounds(fullHeight);
    const visibleTop = bounds.visibleTop;
    // Browser panning already moves the input on screen. Compensate in the
    // same frame, independently of whether the keyboard height has settled.
    const visibleBottom = visibleTop + settledVisibleHeight(bounds.visibleBottom - visibleTop);

    const lift = computeImeLiftPx({
        fullHeight,
        visibleTop,
        visibleBottom,
        inputTop: unshiftedTop,
        inputBottom: unshiftedBottom,
    });
    // Hold the lifted position briefly after focusout so a tap on Send/Confirm finishes touchend at the lifted coordinates.
    if (unlockTimer !== null && Date.now() < blurLiftHoldUntil && lift < currentLiftPx) {
        return;
    }
    setImeLiftPx(lift);
}

function scheduleLiftRechecks(): void {
    clearLiftRecheckTimers();
    for (const delay of LIFT_RECHECK_DELAYS_MS) {
        liftRecheckTimers.push(
            setTimeout(() => {
                if (!imeLocked) return;
                resetScrollOffsets();
                updateImeLift();
            }, delay)
        );
    }
}

function lockViewportForIme(target: HTMLInputElement | HTMLTextAreaElement): void {
    if (unlockTimer !== null) {
        clearTimeout(unlockTimer);
        unlockTimer = null;
    }
    blurLiftHoldUntil = 0;
    activeInput = target;
    if (!imeLocked) {
        recordStableGameDivSize();
        if (typeof document !== 'undefined' && stableWidth > 0 && stableHeight > 0) {
            const rootStyle = document.documentElement.style;
            rootStyle.setProperty('--game-lock-w', `${stableWidth}px`);
            rootStyle.setProperty('--game-lock-h', `${stableHeight}px`);
        }
        imeLocked = true;
    }
    resetScrollOffsets();
    updateImeLift();
    if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => {
            if (imeLocked) updateImeLift();
        });
    }
    scheduleLiftRechecks();
}

function scheduleViewportUnlock(): void {
    clearLiftRecheckTimers();
    blurLiftHoldUntil = Date.now() + BLUR_LIFT_HOLD_MS;
    if (unlockTimer !== null) {
        clearTimeout(unlockTimer);
    }
    unlockTimer = setTimeout(() => {
        unlockTimer = null;
        blurLiftHoldUntil = 0;
        if (typeof document !== 'undefined' && isTextInputElement(document.activeElement)) {
            activeInput = document.activeElement;
            updateImeLift();
            return;
        }
        imeLocked = false;
        clearPendingHeightGrowth();
        acceptedVisibleHeight = 0;
        activeInput = null;
        setImeLiftPx(0);
        if (typeof document !== 'undefined') {
            const rootStyle = document.documentElement.style;
            rootStyle.removeProperty('--game-lock-w');
            rootStyle.removeProperty('--game-lock-h');
        }
        resetScrollOffsets();
        const prevW = stableWidth;
        const prevH = stableHeight;
        recordStableGameDivSize();
        // If the real viewport changed while the keyboard was open (e.g. device rotation), resync once cleanly.
        if (Math.abs(stableWidth - prevW) > 2 || Math.abs(stableHeight - prevH) > 2) {
            try {
                const size = screen.windowSize;
                if (size.width > 0 && size.height > 0 && director.root) {
                    const design = view.getDesignResolutionSize();
                    director.root.resize(size.width, size.height);
                    view.setDesignResolutionSize(design.width, design.height, view.getResolutionPolicy());
                    view.emit('canvas-resize');
                }
            } catch {
                // Ignore if director is torn down during scene switch.
            }
        }
    }, UNLOCK_SETTLE_MS);
}

function patchCocosImeHooks(): void {
    // Prevent Cocos EditBoxImpl._adjustWindowScroll from calling scrollIntoView on overflow:hidden containers,
    // which displaces or blackens the WebGL canvas on Android/TapTap WebViews.
    const implCtor = (EditBox as any)?._EditBoxImpl;
    const proto = implCtor?.prototype;
    if (proto && typeof proto._adjustWindowScroll === 'function' && !proto.__imeScrollGuarded) {
        proto._adjustWindowScroll = function () {
            resetScrollOffsets();
        };
        proto.__imeScrollGuarded = true;
    }

    // Prevent Cocos Screen._updateFrame from rotating or resizing #GameDiv while the soft keyboard shrinks innerHeight.
    const screenAny = screen as any;
    if (typeof screenAny?._updateFrame === 'function' && !screenAny.__imeFrameGuarded) {
        const originalUpdateFrame = screenAny._updateFrame.bind(screenAny);
        screenAny._updateFrame = (...args: unknown[]) => {
            if (imeLocked) {
                resetScrollOffsets();
                return;
            }
            return originalUpdateFrame(...args);
        };
        screenAny.__imeFrameGuarded = true;
    }
}

function attachCanvasContextRecovery(): void {
    if (typeof document === 'undefined') return;
    const canvas = document.getElementById('GameCanvas') as HTMLCanvasElement | null;
    if (!canvas || canvas === watchedCanvas) return;
    watchedCanvas = canvas;
    canvas.addEventListener(
        'webglcontextlost',
        event => {
            // Allowing restoration prevents a permanent black canvas after mobile WebView IME/GPU transitions.
            event.preventDefault();
        },
        false
    );
    canvas.addEventListener(
        'webglcontextrestored',
        () => {
            resetScrollOffsets();
            director.once(Director.EVENT_AFTER_UPDATE, () => {
                try {
                    if (game.isPaused()) game.resume();
                    const size = screen.windowSize;
                    if (size.width > 0 && size.height > 0 && director.root) {
                        const design = view.getDesignResolutionSize();
                        director.root.resize(size.width, size.height);
                        view.setDesignResolutionSize(design.width, design.height, view.getResolutionPolicy());
                        view.emit('canvas-resize');
                    }
                } catch {
                    // Ignore if scene is transitioning.
                }
            });
        },
        false
    );
}

/** True while an IME / soft keyboard session is active or settling, so WebGL canvas resize must be suppressed. */
export function isImeViewportLocked(): boolean {
    return imeLocked;
}

/** Current upward shift (in CSS pixels) applied to #GameDiv to keep the active input above the soft keyboard. */
export function getImeLiftPx(): number {
    return currentLiftPx;
}

/** Install global mobile IME viewport lock, keyboard lift, scroll guard, and WebGL context recovery (idempotent). */
export function installImeViewportGuard(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    patchCocosImeHooks();
    attachCanvasContextRecovery();
    recordStableGameDivSize();
    if (installed) return;
    installed = true;

    const handleViewportMetricsChange = () => {
        if (imeLocked) {
            resetScrollOffsets();
            updateImeLift();
            return;
        }
        recordStableGameDivSize();
    };

    // Capture pre-keyboard size before focusin triggers Android adjustResize.
    window.addEventListener('pointerdown', recordStableGameDivSize, true);
    window.addEventListener('touchstart', recordStableGameDivSize, { capture: true, passive: true });
    window.addEventListener('resize', handleViewportMetricsChange);
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', handleViewportMetricsChange);
        window.visualViewport.addEventListener('scroll', handleViewportMetricsChange);
    }
    const virtualKeyboard = typeof navigator !== 'undefined' ? (navigator as any).virtualKeyboard : null;
    if (virtualKeyboard && typeof virtualKeyboard.addEventListener === 'function') {
        virtualKeyboard.addEventListener('geometrychange', () => {
            if (imeLocked) updateImeLift();
        });
    }
    window.addEventListener(
        'scroll',
        () => {
            if (imeLocked) resetScrollOffsets();
        },
        true
    );

    document.addEventListener(
        'focusin',
        event => {
            if (isTextInputElement(event.target)) {
                lockViewportForIme(event.target);
            }
        },
        true
    );
    document.addEventListener(
        'focusout',
        event => {
            if (isTextInputElement(event.target)) {
                scheduleViewportUnlock();
            }
        },
        true
    );
}
