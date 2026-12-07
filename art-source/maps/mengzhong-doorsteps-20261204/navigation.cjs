const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(
    fs.readFileSync(filename, 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020}}
).outputText, filename);

const {Battle} = require('../../../assets/scripts/Battle.ts');
const config = require('../../../assets/resources/data/original.json');
const old = require('../mengzhong-dragon-square-20261203/installed-map.json');
const map = require('./installed-map.json');
const layout = require('./layout.json');
const services = require('../../../assets/resources/data/mengzhong-npcs.json').npcs;
const out = path.resolve(__dirname, '../../../../outputs', path.basename(__dirname));
const battle = new Battle(config, map);
const {scene, collisionGrid: grid} = map;
const radius = battle.hero.radius;
const ppu = scene.scaleBasis.sceneSourcePixelsPerWorldUnit;
const toWorld = (x, y) => ({x: (x - scene.sourceWidth / 2) / ppu, y: (scene.sourceHeight / 2 - y) / ppu});
const cell = i => ({x: grid.originX + (i % grid.columns + .5) * grid.cellWidth,
    y: grid.originY - (Math.floor(i / grid.columns) + .5) * grid.cellHeight});
const index = p => Math.floor((grid.originY - p.y) / grid.cellHeight) * grid.columns + Math.floor((p.x - grid.originX) / grid.cellWidth);
const fits = p => battle.canOccupy(p.x, p.y, radius);
const distance = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const fromStreet = (u, v) => toWorld(layout.center[0] + layout.sourceAxes[0][0] * (u - v),
    layout.center[1] + layout.sourceAxes[0][1] * (u + v));

assert.equal(map.width, 124.8);
assert.equal(map.height, 124.8);
assert.equal(scene.displayScale, old.scene.displayScale);
assert.deepEqual(scene.assets, old.scene.assets);
const solids = scene.props.filter(p => p.role === 'building');
const byId = (arr, id) => arr.find(p => p.id === id);
function distanceToEdge([x, y], [ax, ay], [bx, by]) {
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}
function footprintGap(m, a, b) {
    const A = byId(m.landscape.blockers, a).points, B = byId(m.landscape.blockers, b).points;
    const distances = (P, Q) => P.flatMap(p => Q.map((q, i) => distanceToEdge(p, q, Q[(i + 1) % Q.length])));
    return Math.min(...distances(A, B), ...distances(B, A)) / ppu;
}
const gaps = [];
for (const [i, p] of solids.entries()) {
    const before = old.scene.props.find(q => q.assetId === p.assetId && q.role === p.role);
    assert.equal(p.width, before.width);
    assert.equal(p.height, before.height);
    for (const q of solids.slice(i + 1)) {
        const ids = [p.editorId, q.editorId];
        const a = byId(old.approvedLayout.entities, ids[0]), b = byId(old.approvedLayout.entities, ids[1]);
        const c = byId(map.approvedLayout.entities, ids[0]), d = byId(map.approvedLayout.entities, ids[1]);
        for (const k of ['x', 'y']) assert(Math.abs((c[k] - d[k]) - 1.3 * (a[k] - b[k])) < 1e-8);
        const previous = footprintGap(old, ...ids), current = footprintGap(map, ...ids);
        assert(current > previous);
        gaps.push({shops: ids, previous, current});
    }
}
assert.equal(gaps.length, 15);

const count = grid.columns * grid.rows;
const allowed = Uint8Array.from({length: count}, (_, id) => Number(fits(cell(id))));
const parent = new Int32Array(count).fill(-1);
const start = index(map.heroSpawn), reached = [start];
assert(fits(map.heroSpawn) && allowed[start]);
parent[start] = start;
for (let i = 0; i < reached.length; i++) {
    const id = reached[i], p = cell(id), row = Math.floor(id / grid.columns), col = id % grid.columns;
    for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
        const r = row + dr, c = col + dc, next = r * grid.columns + c;
        if (r < 0 || r >= grid.rows || c < 0 || c >= grid.columns || !allowed[next] || parent[next] >= 0) continue;
        const q = cell(next);
        if (fits({x: (p.x + q.x) / 2, y: (p.y + q.y) / 2})) {
            parent[next] = id;
            reached.push(next);
        }
    }
}
assert.equal(reached.length, allowed.reduce((a, b) => a + b, 0), 'Disconnected native actor positions');
const routes = [];
function walk(name, target, maxOffset = .52) {
    const best = reached.reduce((a, b) => distance(cell(a), target) <= distance(cell(b), target) ? a : b);
    const approach = cell(best), offset = distance(approach, target);
    assert(offset < maxOffset, name + ' offset ' + offset);
    const sequence = [];
    for (let id = best; id !== start; id = parent[id]) sequence.push(id);
    sequence.push(start);
    sequence.reverse();
    battle.restart();
    let ticks = 0;
    for (const id of sequence) {
        const q = cell(id);
        let steps = 0;
        while (distance(q, battle.hero) > .10) {
            const dx = q.x - battle.hero.x, dy = q.y - battle.hero.y, n = Math.hypot(dx, dy);
            battle.setInput(dx / n, dy / n);
            battle.step();
            ticks++;
            assert(++steps < 40 && fits(battle.hero), name + ' blocked at ' + JSON.stringify(q));
        }
    }
    routes.push({name, approach, offset, ticks, cells: sequence.length});
}
for (const s of services) {
    const p = scene.props.find(p => p.assetId === s.assetId);
    const door = layout.doors[p.editorId];
    assert(Math.hypot(door.feet[0] - door.step[0], door.feet[1] - door.step[1]) < ppu);
    assert.equal(p.x, door.feet[0]);
    assert(Math.abs(p.y - door.feet[1]) < 1e-8);
    assert(p.depth > solids.find(h => h.editorId === door.shop).depth);
    const outward = Math.sign(door.feet[0] - door.step[0]);
    walk(s.id, toWorld(p.x + outward * 70, p.y + 45));
    walk(s.id + '-threshold', toWorld(p.x, p.y));
}
walk('portal', toWorld(layout.center[0], layout.center[1] + 140));
for (const [yard, shop, u, v] of [['tailor-yard', 'tailor-building', -3.72, 5.75],
    ['accessory-yard', 'gemshop-building', 5.99, 6.27]]) {
    const anchor = byId(old.approvedLayout.entities, shop);
    const cx = old.portalPlacementOverride.roadCenterSource[0], cy = old.portalPlacementOverride.roadCenterSource[1];
    const x = cx + (u - v) * layout.sourceAxes[0][0] + anchor.x * .3;
    const y = cy + (u + v) * layout.sourceAxes[0][1] + anchor.y * .3;
    walk(yard + '-gate', toWorld(x, y), .75);
}
for (const p of scene.props.filter(p => p.role === 'ambience' || p.editorId === 'noticeboard'))
    walk(p.assetId, toWorld(p.x, p.depth + 70), 2);

let avenueSamples = 0;
for (const [name, u, v] of [['SE', 1, 0], ['NW', -1, 0], ['SW', 0, 1], ['NE', 0, -1]]) {
    for (let a = 36; a <= 105; a++) for (let b = -10; b <= 10; b++) {
        const p = fromStreet((u * a + v * b) * .13, (v * a + u * b) * .13);
        assert(fits(p), name + ' blocked on avenue at ' + a + ',' + b);
        avenueSamples++;
    }
    walk('avenue-' + name, fromStreet(u * 13.65, v * 13.65));
}
for (const b of map.landscape.blockers.filter(b => b.kind === 'polygon' && b.id !== 'pond-south')) {
    const mean = k => b.points.reduce((sum, p) => sum + p[k], 0) / b.points.length;
    assert(!fits(toWorld(mean(0), mean(1))), 'Unblocked building ' + b.id);
}
assert(!fits(toWorld(3072 * 1.3, 4380 * 1.3)), 'South pond');
assert(!fits(toWorld(4500 * 1.3, 3660 * 1.3)), 'East pond');
assert(!fits(toWorld(layout.center[0], layout.center[1])), 'Stone');
for (const p of [toWorld(0, 0), toWorld(scene.sourceWidth, scene.sourceHeight),
    toWorld(3072 * 1.3, 1470 * 1.3), toWorld(3072 * 1.3, 4850 * 1.3)]) assert(!fits(p), 'Wall perimeter');
const report = {world: [map.width, map.height], connectedStandCells: reached.length, radius, avenueSamples, gaps, routes};
fs.writeFileSync(path.join(out, 'navigation.json'), JSON.stringify(report, null, 2));
console.log('PASS', gaps.length, 'larger building gaps,', reached.length, 'connected positions,',
    routes.length, 'walked routes,', avenueSamples, 'avenue checks');
