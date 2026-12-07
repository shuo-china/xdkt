const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(
    fs.readFileSync(file, 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS}},
).outputText, file);
const resources = '../../../assets/resources/data';
const {Battle} = require('../../../assets/scripts/Battle.ts');
const {reachableGround} = require('../../../assets/scripts/MapTerrain.ts');
const map = require('./installed-map.json');
const baseline = require('./baseline-map.json');
const art = require('./registration.json');
const output = path.resolve(__dirname, '../../../../outputs', path.basename(__dirname));
const battle = new Battle(require(resources + '/original.json'), map);
const radius = battle.hero.radius;
const {columns, rows, originX, originY, cellWidth, cellHeight} = map.collisionGrid;
const fits = ({x, y}) => battle.canOccupy(x, y, radius);
const world = ([x, y]) => ({x:(x - map.scene.sourceWidth / 2) / 64,
                          y:(map.scene.sourceHeight / 2 - y) / 64});

const premises = {
    north: [3850, 5385], weapons: [4050, 4656],
    jeweller: [5500, 4648], tailor: [5500, 5382],
};
const checks = {...premises, plaza:[4792.32, 4890], northGate:[4792.32, 3400],
    southGate:[4792.32, 6230], westStreet:[3180, 4792.32], eastStreet:[6400, 4792.32],
    oldNorthwestYard:[3960, 3998], formerInnPlaza:[5570, 3974],
    removedSmallHouse:[3978, 4035], formerSteppingStones:[5709.6, 6068.4],
    laundryFront:[5915.52, 6158]};
for (const building of art.buildings) {
    const blocker = map.landscape.blockers.find(b => b.id === building.id).points;
    const center = [(blocker[0][0]+blocker[1][0])/2, (blocker[0][1]+blocker[2][1])/2];
    assert.equal(fits(world(center)), false, building.id + ' solid base');
    checks[building.id] = building.doorApproach;
    checks[building.id + '-behind'] = [center[0], blocker[0][1] - 58];
    checks[building.id + '-west'] = [blocker[0][0] - 55, center[1]];
    checks[building.id + '-east'] = [blocker[1][0] + 55, center[1]];
}

assert.deepEqual(map.heroSpawn, baseline.heroSpawn);
assert.deepEqual(map.plazaTravel, baseline.plazaTravel);
assert.equal(map.scene.hideTownNpcs, baseline.scene.hideTownNpcs);
assert.ok(!map.scene.props.some(prop => ['courtyard-stepping-stone', 'town-home-side-wing',
    'town-home-porch', 'laundry-line'].includes(prop.assetId)));
const shopAssets = ['weapon-storefront', 'gemshop-building', 'subject-smith-building', 'tailor-building'];
const retained = scene => scene.props.filter(prop => shopAssets.includes(prop.assetId) ||
    ['city-wall','gate','pond','paving','landmark'].includes(prop.role));
assert.deepEqual(retained(map.scene), retained(baseline.scene));
for (const prop of retained(baseline.scene)) {
    if (prop.role === 'gate') continue;
    assert.deepEqual(map.scene.assets[prop.assetId], baseline.scene.assets[prop.assetId]);
}
assert.equal(fits(world([3930, 5880])), false, 'Pond collision');
assert.equal(fits(world([3955, 5342])), false, 'Anvil collision');
assert.equal(fits(world([3060, 4792])), false, 'West city wall collision');
assert.equal(fits(world([6520, 4792])), false, 'East city wall collision');

let standable = 0;
for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
        if (fits({x:originX + (c + .5) * cellWidth, y:originY - (r + .5) * cellHeight})) standable++;
    }
}
assert.equal(reachableGround(map, radius).count, standable, 'Disconnected player-sized ground');
let streetSamples = 0;
for (let y = 4765; y <= 4820; y += 5) {
    for (let x = 3160; x <= 6410; x += 10) {
        if (Math.hypot(x - 4792.32, y - 4792.32) < 90) continue;
        assert.ok(fits(world([x, y])), 'Blocked cross street at ' + [x, y]);
        streetSamples++;
    }
}

const routes = Object.entries(checks).map(([name, point]) => {
    const goal = world(point);
    assert.ok(fits(goal), 'Blocked route target ' + name);
    battle.restart();
    battle.navigateTo(goal);
    let ticks = 0;
    while (battle.navigationPath.length && ticks++ < 3500) {
        battle.step();
        assert.ok(fits(battle.hero), 'Entered collision on ' + name);
    }
    assert.ok(Math.hypot(battle.hero.x - goal.x, battle.hero.y - goal.y) < .31, 'Did not reach ' + name);
    return {name, goal, ticks};
});
fs.writeFileSync(path.join(output, 'navigation.json'), JSON.stringify(
    {radius, connectedStandCells:standable, streetSamples, routes}, null, 2));
console.log('PASS', routes.length, 'game routes,', standable, 'connected positions,', streetSamples, 'street samples');
