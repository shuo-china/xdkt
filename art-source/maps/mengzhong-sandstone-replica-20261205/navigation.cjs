const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020},
}).outputText, file);

const {Battle} = require('../../../assets/scripts/Battle.ts');
const {reachableGround} = require('../../../assets/scripts/MapTerrain.ts');
const config = require('../../../assets/resources/data/original.json');
const map = require('./installed-map.json');
const layout = require('./layout.json');
const baseline = require('./baseline-map.json');
const output = path.resolve(__dirname, '../../../../outputs', path.basename(__dirname));
const asWorld = (x, y) => ({
    x: (x - layout.referenceCenter[0]) * layout.sourcePixelsPerReferencePixel / 64,
    y: (layout.referenceCenter[1] - y) * layout.sourcePixelsPerReferencePixel / 64,
});

assert.equal(map.width, baseline.width * 1.2);
assert.equal(map.height, baseline.height * 1.2);
assert.deepEqual(map.heroSpawn, baseline.heroSpawn);
assert.deepEqual(map.plazaTravel, baseline.plazaTravel);
assert.equal(map.scene.displayScale, baseline.scene.displayScale);
assert.deepEqual(map.scene.props.filter(p => p.role === 'gate').map(p => p.assetId).sort(), ['north-gate', 'south-gate']);
assert.equal(map.scene.props.some(p => p.assetId.includes('dragon') || p.role === 'lantern'), false);
for (const from of baseline.scene.props.filter(p => p.role === 'npc')) {
    const now = map.scene.props.find(p => p.assetId === from.assetId);
    assert.ok(now);
    assert.deepEqual(map.scene.assets[now.assetId], baseline.scene.assets[from.assetId]);
    assert.equal(now.scale, from.scale);
}

const battle = new Battle(config, map);
const radius = battle.hero.radius;
const fits = ({x, y}) => battle.canOccupy(x, y, radius);
const {columns, rows, originX, originY, cellWidth, cellHeight} = map.collisionGrid;
let occupied = 0;
for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
        if (fits({x: originX + (c + .5) * cellWidth, y: originY - (r + .5) * cellHeight})) occupied++;
    }
}
const ground = reachableGround(map, radius);
assert.equal(ground.count, occupied, 'All player-sized standing locations should connect');

let streetSamples = 0;
for (let y = 596; y <= 637; y += 3) {
    for (let x = 96; x <= 1155; x += 4) {
        assert.ok(fits(asWorld(x, y)), `East–west road blocked at ${x}, ${y}`);
        streetSamples++;
    }
}
for (const x of [65, 1188]) {
    for (let y = 135; y < 1090; y += 4) assert.equal(fits(asWorld(x, y)), false);
}
assert.equal(fits(asWorld(354, 958)), false, 'Water must be solid');
assert.equal(fits(asWorld(364, 791)), false, 'Anvil footing must be solid');
assert.ok(fits(asWorld(99, 617)) && fits(asWorld(1150, 617)), 'Both streets reach the inside walls');

const routes = [];
for (const [name, goal] of Object.entries(layout.routes)) {
    assert.ok(fits(goal), `Blocked route target ${name} ${JSON.stringify(goal)}`);
    battle.restart();
    battle.navigateTo(goal);
    let ticks = 0;
    while (battle.navigationPath.length && ticks++ < 3500) {
        battle.step();
        assert.ok(fits(battle.hero), `Agent entered collision on ${name}`);
    }
    assert.ok(Math.hypot(battle.hero.x - goal.x, battle.hero.y - goal.y) < .31, `Failed to reach ${name}`);
    routes.push({name, goal, ticks});
}
fs.writeFileSync(path.join(output, 'navigation.json'), JSON.stringify({
    radius, connectedStandCells: occupied, streetSamples, routes,
}, null, 2));
console.log(`PASS ${routes.length} named paths, ${occupied} connected standing cells, ${streetSamples} street samples.`);
