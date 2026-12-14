const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function source(name, dependencies = {}) {
    const filename = path.join(__dirname, '../assets/scripts', name + '.ts');
    const js = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    });
    const context = { exports: {}, require: id => dependencies[id] || {} };
    vm.runInNewContext(js.outputText, context, { filename });
    return context.exports;
}

const { ViewPool } = source('render/FrameBudget');
const { createActor, removeActor, updateFieldActorWindow, isWorldPointInView } = source('runtime/WorldRenderer', {
    './GameTypes': { P: 1, CORPSE_FADE_END: {}, REMOTE_SOUND_VIEWPORT_MARGIN: 0.5 },
});
const game = {
    createActor, removeActor, updateFieldActorWindow, isWorldPointInView,
    actors: new Map(), actorPool: new ViewPool(24, 8), streamFieldActors: true,
    actorActionTime: new WeakMap(), actorViewTime: 0, actorViewPadding: 0,
    battle: { units: [] }, world: { position: { x: 0, y: 0 } },
    canvas: { getComponent: () => ({ cameraComponent: { orthoHeight: 10, camera: { aspect: 1 } } }) },
    paralysisAppearance: { update() {} }, actorArtY: unit => unit.y, face() {}, play() {},
};
const actor = {
    kind: 'scorpion', root: { setPosition() {}, removeFromParent() {} }, rootOpacity: {},
    skeleton: { clearTracks() {}, setToSetupPose() {}, setAnimation() {} },
    health: { active: false }, label: { node: { active: false } },
};
function scan(unit, visible, ...leaving) {
    game.actorViewTime += 0.1;
    game.battle.units = [...leaving, unit];
    game.updateFieldActorWindow();
    assert.equal(game.actors.get(unit.id), actor);
    assert.equal(actor.health.active, visible, 'health visibility for HP ' + unit.hp);
    assert.equal(actor.label.node.active, visible, 'name visibility for HP ' + unit.hp);
}

// A dead monster's view can be assigned to another living monster of the same kind.
game.actorPool.keep(actor.kind, actor);
const monster = { id: 4, kind: actor.kind, x: 0, y: 0, hp: 115 };
scan(monster, true);

// Move out of view, then enter range of a death animation that began off screen.
monster.x = 30;
const corpse = { id: 5, kind: actor.kind, x: 0, y: 0, hp: 0 };
game.actorActionTime.set(corpse, game.actorViewTime);
scan(corpse, false, monster);
assert(!game.actors.has(monster.id));

// On respawn, both a full and a partially depleted bar must be visible with the name.
game.removeActor(corpse.id, actor);
corpse.hp = 115;
scan(corpse, true);
game.removeActor(corpse.id, actor);
actor.label.node.active = false;
monster.x = 0;
monster.hp = 1;
scan(monster, true);
console.log('PASS monster overhead visibility on pooled reuse, corpse entry, respawn and low HP');

// A spectator may receive multiple hits and sound events between two actor scans.
const { nextWindowScan: deadline, windowX: lastScanX } = game;
assert.ok(deadline > game.actorViewTime);
for (const time of [deadline - 0.050, deadline - 0.001, deadline, deadline + 0.020]) {
    game.actorViewTime = time;
    assert.equal(game.isWorldPointInView(monster.x, monster.y, 1.5), true);
    assert.equal(game.isWorldPointInView(11, 0), false);
    assert.equal(game.isWorldPointInView(11, 0, 1.5), true);
    assert.equal(game.isWorldPointInView(0, -12, 1.5), false);
    assert.equal(game.nextWindowScan, deadline, 'a visibility check cannot defer the next actor scan');
}
game.world.position.x = -2;
assert.equal(game.isWorldPointInView(13, 0, 1.5), true);
assert.equal(game.windowX, lastScanX, 'only the actor scan records the camera position');
game.updateFieldActorWindow();
assert.equal(game.windowX, 2);
assert.ok(game.nextWindowScan > game.actorViewTime);
console.log('PASS spectator damage and sound visibility between actor scans');
