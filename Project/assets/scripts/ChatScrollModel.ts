/** Pure scroll layout and viewport math for ChatHud (no engine imports so it can be unit-tested in node). */

export interface ChatRowMetric {
    /** Key identifying the message for anchor preservation across evictions. */
    key: string;
    /** Vertical advance to the next row (base step + wrapped extra height). */
    step: number;
    /** Extra height caused by wrapped lines beyond the first line. */
    extra: number;
}

export interface ChatRowLayout {
    key: string;
    top: number;
    step: number;
    extra: number;
}

export interface ChatLayoutResult {
    rows: ChatRowLayout[];
    totalHeight: number;
    maxScroll: number;
}

export interface ChatScrollState {
    scrollTop: number;
    maxScroll: number;
    stickToBottom: boolean;
    velocity: number;
    anchorKeys: string[];
    anchorTops: number[];
}

export const CHAT_BOTTOM_STICK_EPSILON = 2;
export const CHAT_SCROLL_DECEL_RATE = 7.5;
export const CHAT_SCROLL_MIN_VELOCITY = 14;
export const CHAT_SCROLL_MAX_VELOCITY = 2200;

export function createChatScrollState(): ChatScrollState {
    return {
        scrollTop: 0,
        maxScroll: 0,
        stickToBottom: true,
        velocity: 0,
        anchorKeys: [],
        anchorTops: [],
    };
}

/**
 * Lay out chronological messages from top to bottom inside the expanded viewport.
 * Matches the existing ChatHud single-page spacing: when totalHeight <= viewportHeight,
 * maxScroll is 0 and rows start from topRowY downward.
 */
export function layoutChatRows(
    metrics: readonly ChatRowMetric[],
    viewportHeight: number,
    topGap: number,
    rowStep: number,
    rowHeight: number,
): ChatLayoutResult {
    const rows: ChatRowLayout[] = [];
    let cursor = 0;
    for (let i = 0; i < metrics.length; i++) {
        const m = metrics[i];
        rows.push({ key: m.key, top: cursor, step: m.step, extra: m.extra });
        cursor += m.step;
    }
    if (rows.length === 0) {
        return { rows, totalHeight: 0, maxScroll: 0 };
    }
    const totalHeight = topGap + cursor - rowStep + rowHeight / 2;
    const maxScroll = Math.max(0, totalHeight - Math.max(0, viewportHeight));
    return { rows, totalHeight, maxScroll };
}

export function clampScrollTop(value: number, maxScroll: number): number {
    if (maxScroll <= 0 || !Number.isFinite(value)) return 0;
    return Math.max(0, Math.min(maxScroll, value));
}

/**
 * Reconcile scroll state after the message list or viewport height changes.
 * - If stickToBottom is true, stays pinned at the newest messages (maxScroll).
 * - If the user scrolled up to read history, preserves the current visual position
 *   even when new messages arrive or oldest messages are evicted at the store cap.
 */
export function syncChatScrollState(state: ChatScrollState, layout: ChatLayoutResult): void {
    const prevMax = state.maxScroll;
    const prevKeys = state.anchorKeys;
    const prevTops = state.anchorTops;

    state.maxScroll = layout.maxScroll;

    if (layout.maxScroll <= 0) {
        state.scrollTop = 0;
        state.stickToBottom = true;
        state.velocity = 0;
    } else if (state.stickToBottom) {
        state.scrollTop = layout.maxScroll;
    } else {
        // Find the first previously-known entry that still exists in the new layout
        // so evicting older entries from the top keeps the visible rows stationary.
        let adjusted = state.scrollTop;
        if (prevKeys.length > 0 && layout.rows.length > 0 && prevMax > 0) {
            const indexByKey = new Map<string, number>();
            for (let i = 0; i < layout.rows.length; i++) {
                if (!indexByKey.has(layout.rows[i].key)) {
                    indexByKey.set(layout.rows[i].key, i);
                }
            }
            for (let i = 0; i < prevKeys.length; i++) {
                const nextIndex = indexByKey.get(prevKeys[i]);
                if (nextIndex !== undefined) {
                    adjusted = state.scrollTop + (layout.rows[nextIndex].top - prevTops[i]);
                    break;
                }
            }
        }
        state.scrollTop = clampScrollTop(adjusted, layout.maxScroll);
        state.stickToBottom = state.scrollTop >= layout.maxScroll - CHAT_BOTTOM_STICK_EPSILON;
    }

    state.anchorKeys = layout.rows.map(r => r.key);
    state.anchorTops = layout.rows.map(r => r.top);
}

/** Apply an immediate scroll delta (positive moves toward newer/bottom, negative toward older/top). */
export function scrollChatBy(state: ChatScrollState, delta: number): boolean {
    if (state.maxScroll <= 0) {
        state.scrollTop = 0;
        state.stickToBottom = true;
        state.velocity = 0;
        return false;
    }
    const next = clampScrollTop(state.scrollTop + delta, state.maxScroll);
    const changed = Math.abs(next - state.scrollTop) > 0.01;
    state.scrollTop = next;
    state.stickToBottom = next >= state.maxScroll - CHAT_BOTTOM_STICK_EPSILON;
    return changed;
}

export function resetChatScrollToBottom(state: ChatScrollState): void {
    state.stickToBottom = true;
    state.scrollTop = state.maxScroll;
    state.velocity = 0;
}

/** Advance inertial scrolling by dt seconds. Returns true if scrollTop changed. */
export function stepChatScrollInertia(state: ChatScrollState, dt: number): boolean {
    if (state.velocity === 0 || state.maxScroll <= 0 || dt <= 0) {
        state.velocity = 0;
        return false;
    }
    const before = state.scrollTop;
    const next = clampScrollTop(before + state.velocity * dt, state.maxScroll);
    state.scrollTop = next;
    state.stickToBottom = next >= state.maxScroll - CHAT_BOTTOM_STICK_EPSILON;

    if (next <= 0 || next >= state.maxScroll) {
        state.velocity = 0;
    } else {
        state.velocity *= Math.exp(-CHAT_SCROLL_DECEL_RATE * dt);
        if (Math.abs(state.velocity) < CHAT_SCROLL_MIN_VELOCITY) {
            state.velocity = 0;
        }
    }
    return Math.abs(next - before) > 0.01;
}

/**
 * Compute the inclusive-start, exclusive-end range of rows intersecting the visible viewport.
 * A small overscan buffer keeps partially-visible rows smooth during scrolling while keeping
 * active row nodes bounded to the pool size.
 */
export function visibleChatRange(
    rows: readonly ChatRowLayout[],
    scrollTop: number,
    viewportHeight: number,
    topGap: number,
    rowHeight: number,
    overscan = 12,
): { start: number; end: number } {
    const count = rows.length;
    if (count === 0 || viewportHeight <= 0) return { start: 0, end: 0 };

    const viewMin = scrollTop - overscan;
    const viewMax = scrollTop + viewportHeight + overscan;

    let start = count;
    let end = 0;
    for (let i = 0; i < count; i++) {
        const row = rows[i];
        const rowTop = topGap + row.top - rowHeight / 2;
        const rowBottom = topGap + row.top + row.extra + rowHeight / 2;
        if (rowBottom >= viewMin && rowTop <= viewMax) {
            if (i < start) start = i;
            end = i + 1;
        } else if (rowTop > viewMax) {
            break;
        }
    }
    if (start >= end) return { start: 0, end: 0 };
    return { start, end };
}
