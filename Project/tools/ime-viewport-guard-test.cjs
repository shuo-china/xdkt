const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const ts = require('typescript');

const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request === 'cc') {
        return { Director: { EVENT_AFTER_UPDATE: 'after-update' }, director: {}, EditBox: {}, game: {}, screen: {}, view: {} };
    }
    return origLoad.call(this, request, parent, isMain);
};
require.extensions['.ts'] = (m, f) =>
    m._compile(
        ts.transpileModule(fs.readFileSync(f, 'utf8'), {
            compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
        }).outputText,
        f
    );

const { computeImeLiftPx } = require(path.resolve(__dirname, '../assets/scripts/ImeViewportGuard.ts'));

// 1. Desktop / no soft keyboard -> 0 lift.
assert.equal(
    computeImeLiftPx({ fullHeight: 844, visibleTop: 0, visibleBottom: 844, inputTop: 710, inputBottom: 744 }),
    0
);

// 2. Minor browser chrome change (< 80px) -> 0 lift.
assert.equal(
    computeImeLiftPx({ fullHeight: 844, visibleTop: 0, visibleBottom: 800, inputTop: 710, inputBottom: 744 }),
    0
);

// 3. Chat input near bottom on mobile with 320px soft keyboard -> lifts input 18px above keyboard.
assert.equal(
    computeImeLiftPx({ fullHeight: 844, visibleTop: 0, visibleBottom: 524, inputTop: 710, inputBottom: 744 }),
    238
);

// 4. Centered modal input already above keyboard -> 0 lift.
assert.equal(
    computeImeLiftPx({ fullHeight: 844, visibleTop: 0, visibleBottom: 524, inputTop: 410, inputBottom: 460 }),
    0
);

// 5. Centered modal input partially covered on shorter phone -> lifts just enough.
assert.equal(
    computeImeLiftPx({ fullHeight: 667, visibleTop: 0, visibleBottom: 367, inputTop: 350, inputBottom: 400 }),
    51
);

// 6. iOS Safari visualViewport with non-zero offsetTop -> accounts for visual viewport offset.
assert.equal(
    computeImeLiftPx({ fullHeight: 844, visibleTop: 100, visibleBottom: 600, inputTop: 710, inputBottom: 744 }),
    162
);

// 7. Input at very bottom edge -> clamped to keyboard height so #GameDiv never exposes empty bottom strip.
assert.equal(
    computeImeLiftPx({ fullHeight: 844, visibleTop: 0, visibleBottom: 524, inputTop: 800, inputBottom: 840 }),
    320
);

// 8. Very tall input / tiny visible strip -> never pushes input above visible top safe margin.
assert.equal(
    computeImeLiftPx({ fullHeight: 600, visibleTop: 0, visibleBottom: 150, inputTop: 60, inputBottom: 220 }),
    52
);

console.log('PASS: ImeViewportGuard computeImeLiftPx covers desktop, mobile chat, modal, iOS offsetTop, and clamping');
