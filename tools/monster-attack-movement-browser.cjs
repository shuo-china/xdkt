const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const origin = (process.env.PROJECT_TEST_ORIGIN || 'http://127.0.0.1:9400').replace(/\/$/, '');

function prepareEncounter(kind) {
    const game = window.__project.game, battle = game.battle;
    game.paused = true;
    game.restart();
    const hero = battle.hero;
    const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const enemies = battle.units.filter(u => u.kind === kind).sort((a, b) => distance(hero, a) - distance(hero, b));
    for (const enemy of enemies) {
        const reach = enemy.radius + hero.radius + enemy.skill.range / 100;
        for (const sign of [1, -1]) {
            let clear = true;
            for (let d = 0; d < reach + 6; d += .25) {
                const p = {x: enemy.x + d * sign, y: enemy.y};
                const r = Math.max(enemy.radius, hero.radius);
                if (!battle.canOccupy(p.x, p.y, r) ||
                    battle.map.obstacles.some(o => distance(p, o) < r + o.radius) ||
                    battle.units.some(u => u !== hero && u !== enemy && u.hp > 0 && distance(p, u) < r + u.radius)) {
                    clear = false;
                    break;
                }
            }
            if (!clear) continue;
            hero.x = enemy.x + sign * (reach + .7);
            hero.y = enemy.y;
            hero.hp = hero.maxHp = 10000;
            for (const u of battle.units) { u.alert = 0; u.target = -1; }
            enemy.alert = 15;
            enemy.target = hero.id;
            window.attackProbe = {enemy, ticks: [], frames: [], hits: []};
            game.updateWorld(1);
            return sign > 0 ? 'ArrowRight' : 'ArrowLeft';
        }
    }
    throw Error('No clear approach for ' + kind);
}

function watchEncounter() {
    const game = window.__project.game, battle = game.battle, probe = window.attackProbe;
    const enemy = probe.enemy, step = battle.step.bind(battle), render = game.updateWorld.bind(game);
    battle.step = () => {
        step();
        for (const e of battle.events) {
            if (e.unit !== enemy.id) continue;
            if (e.type === 'attack' && probe.start === undefined) {
                probe.start = e.time;
                probe.x = enemy.x;
                probe.y = enemy.y;
            }
            if (e.type === 'hit') probe.hits.push(e.time - probe.start);
        }
        if (probe.start !== undefined)
            probe.ticks.push({ms: battle.time - probe.start, displacement: Math.hypot(enemy.x - probe.x, enemy.y - probe.y)});
    };
    game.updateWorld = dt => {
        render(dt);
        if (probe.start === undefined) return;
        const actor = game.actors.get(enemy.id), track = actor.skeleton.getCurrent(0);
        const attacking = track.animation.name === 'attack';
        if (attacking) probe.clipMs = track.animationEnd / track.timeScale * 1000;
        const p = actor.root.position, pixels = 1280 / 26;
        probe.frames.push({attacking, beforeEnd: track.trackTime < track.animationEnd,
            ms: battle.time - probe.start, displacement: Math.hypot(p.x / pixels - probe.x, p.y / pixels - probe.y)});
        if (enemy.state === 'run' && !attacking && probe.ticks.at(-1).displacement > 0) probe.done = true;
    };
    game.paused = false;
}

async function encounter(browser, map, kind, landed, width, height) {
    const page = await browser.newPage({viewport: {width, height}, deviceScaleFactor: width < 500 ? 2 : 1});
    try {
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
        await page.goto(origin + '/?map=' + map);
        await page.waitForFunction(() => window.__demoReady && window.__project?.game.economyReady, null, {timeout: 90000});
        const key = await page.evaluate(prepareEncounter, kind);
        await page.waitForFunction(() => {
            const game = window.__project.game;
            game.updateWorld(.1);
            return game.actors.has(window.attackProbe.enemy.id) && !game.sharedMapScene?.waitingForView;
        });
        await page.locator('canvas').focus();
        await page.evaluate(watchEncounter);
        await page.waitForFunction(landed => landed ? attackProbe.hits.length : attackProbe.start !== undefined,
            landed, {polling: 10});
        await page.keyboard.down(key);
        await page.waitForFunction(() => attackProbe.done, null, {timeout: 15000});
        await page.keyboard.up(key);
        const result = await page.evaluate(() => {
            const p = window.attackProbe;
            const attackFrames = p.frames.filter(f => f.attacking && f.beforeEnd);
            const locked = p.ticks.filter(t => t.ms < p.clipMs - .001);
            return {clipMs: p.clipMs, stepMs: __project.game.battle.stepMs, frames: attackFrames.length,
                firstMoveMs: p.ticks.find(t => t.displacement > 0).ms, hits: p.hits,
                maxWorldDrift: Math.max(...locked.map(t => t.displacement)),
                maxVisibleDrift: Math.max(...attackFrames.map(f => f.displacement))};
        });
        console.log(page.url(), kind, landed ? 'hit' : 'dodge', result);
        assert.deepEqual(errors, []);
        assert.ok(result.frames > 2);
        assert.equal(result.maxWorldDrift, 0);
        assert.ok(result.maxVisibleDrift < .00002);
        assert.equal(result.firstMoveMs, Math.ceil((result.clipMs - .001) / result.stepMs) * result.stepMs);
        assert.deepEqual(result.hits, landed ? [400] : []);
    } finally {
        await page.close();
    }
}

(async () => {
    const browser = await chromium.launch({channel: 'chrome', args: ['--enable-unsafe-swiftshader']});
    try {
        await encounter(browser, 'squareForest', 'deer', false, 390, 844);
        await encounter(browser, 'lostDesert', 'redBoar', true, 1280, 720);
        await encounter(browser, 'womaForestTemple', 'womaLeader', false, 320, 667);
    } finally {
        await browser.close();
    }
})().catch(e => { console.error(e); process.exitCode = 1; });
