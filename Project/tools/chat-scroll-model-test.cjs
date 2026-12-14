const fs = require('fs');
const ts = require('typescript');
const assert = require('node:assert/strict');

if (!require.extensions['.ts']) {
    require.extensions['.ts'] = (m, f) =>
        m._compile(
            ts.transpileModule(fs.readFileSync(f, 'utf8'), {
                compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
            }).outputText,
            f,
        );
}

const {
    createChatScrollState,
    layoutChatRows,
    syncChatScrollState,
    scrollChatBy,
    resetChatScrollToBottom,
    stepChatScrollInertia,
    visibleChatRange,
} = require('../assets/scripts/ChatScrollModel.ts');

const TOP_GAP = 19;
const ROW_STEP = 38;
const ROW_HEIGHT = 30;
const VIEWPORT = 348;

function makeMetrics(ids, extraFn = () => 0) {
    return ids.map(id => {
        const extra = extraFn(id);
        return { key: `world:${id}`, step: ROW_STEP + extra, extra };
    });
}

// 1. Short history fits in viewport without scrolling (maxScroll === 0).
const shortLayout = layoutChatRows(makeMetrics([1, 2, 3, 4, 5, 6, 7, 8, 9]), VIEWPORT, TOP_GAP, ROW_STEP, ROW_HEIGHT);
assert.equal(shortLayout.maxScroll, 0);
assert.equal(shortLayout.rows[0].top, 0);
assert.equal(shortLayout.rows[8].top, 8 * ROW_STEP);

const state = createChatScrollState();
syncChatScrollState(state, shortLayout);
assert.equal(state.scrollTop, 0);
assert.equal(state.stickToBottom, true);

// 2. Long history overflows and defaults to stuck at the bottom (newest messages).
const longIds = Array.from({ length: 30 }, (_, i) => i + 1);
const longLayout = layoutChatRows(makeMetrics(longIds, id => (id % 5 === 0 ? 29 : 0)), VIEWPORT, TOP_GAP, ROW_STEP, ROW_HEIGHT);
assert.ok(longLayout.maxScroll > 0);
syncChatScrollState(state, longLayout);
assert.equal(state.scrollTop, longLayout.maxScroll);
assert.equal(state.stickToBottom, true);

// Visible range at bottom includes the newest message (#30) and omits #1.
const bottomRange = visibleChatRange(longLayout.rows, state.scrollTop, VIEWPORT, TOP_GAP, ROW_HEIGHT, 0);
assert.equal(bottomRange.end, 30);
assert.ok(bottomRange.start > 0);

// 3. Scrolling up (negative delta) reveals older messages and disengages stickToBottom.
assert.equal(scrollChatBy(state, -state.maxScroll), true);
assert.equal(state.scrollTop, 0);
assert.equal(state.stickToBottom, false);
const topRange = visibleChatRange(longLayout.rows, state.scrollTop, VIEWPORT, TOP_GAP, ROW_HEIGHT, 0);
assert.equal(topRange.start, 0);
assert.ok(topRange.end < 30);

// 4. New messages arriving while reading history do NOT jump back to bottom.
scrollChatBy(state, 200);
const readingTop = state.scrollTop;
assert.equal(state.stickToBottom, false);
const appendedIds = Array.from({ length: 33 }, (_, i) => i + 1);
const appendedLayout = layoutChatRows(makeMetrics(appendedIds, id => (id % 5 === 0 ? 29 : 0)), VIEWPORT, TOP_GAP, ROW_STEP, ROW_HEIGHT);
syncChatScrollState(state, appendedLayout);
assert.equal(state.scrollTop, readingTop, 'appending new messages must keep reading position stationary');
assert.equal(state.stickToBottom, false);

// 5. Evicting oldest messages at store cap shifts scrollTop by the evicted height so visible rows stay put.
const evictedIds = Array.from({ length: 33 }, (_, i) => i + 4); // dropped 1, 2, 3 (3 single-line rows = 3 * 38 = 114)
const evictedLayout = layoutChatRows(makeMetrics(evictedIds, id => (id % 5 === 0 ? 29 : 0)), VIEWPORT, TOP_GAP, ROW_STEP, ROW_HEIGHT);
syncChatScrollState(state, evictedLayout);
assert.equal(state.scrollTop, readingTop - 3 * ROW_STEP);
assert.equal(state.stickToBottom, false);

// 6. Scrolling back to bottom re-engages stickToBottom, and subsequent messages follow automatically.
scrollChatBy(state, 99999);
assert.equal(state.scrollTop, evictedLayout.maxScroll);
assert.equal(state.stickToBottom, true);
const moreIds = Array.from({ length: 35 }, (_, i) => i + 4);
const moreLayout = layoutChatRows(makeMetrics(moreIds, id => (id % 5 === 0 ? 29 : 0)), VIEWPORT, TOP_GAP, ROW_STEP, ROW_HEIGHT);
syncChatScrollState(state, moreLayout);
assert.equal(state.scrollTop, moreLayout.maxScroll);
assert.equal(state.stickToBottom, true);

// 7. Inertia glides smoothly and stops at boundaries.
state.velocity = -800;
let movedSteps = 0;
for (let i = 0; i < 60; i++) {
    if (stepChatScrollInertia(state, 0.016)) movedSteps++;
}
assert.ok(movedSteps > 3, 'inertia should advance over multiple frames');
assert.ok(state.scrollTop < moreLayout.maxScroll);

resetChatScrollToBottom(state);
assert.equal(state.scrollTop, moreLayout.maxScroll);
assert.equal(state.stickToBottom, true);
assert.equal(state.velocity, 0);

console.log('PASS: chat scroll model layout, stick-to-bottom, eviction anchor, visible range and inertia');
