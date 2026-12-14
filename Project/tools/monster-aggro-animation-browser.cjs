const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const catalog = require('../assets/resources/data/monster-catalog.json');

async function observeForestDeer() {
    const game = window.__project.game;
    const hero = game.battle.hero;
    const deer = game.battle.units.find(u => u.kind === 'deer' && u.target < 0);
    if (!deer) throw Error('No unengaged deer in the forest');
    hero.x = deer.x + 1.2;
    hero.y = deer.y;
    hero.hp = hero.maxHp = deer.hp = deer.maxHp = 100000;
    const skeleton = game.actors.get(deer.id).skeleton;
    let lastName = '', lastTime = -1, attacks = 0, recoveryFrames = 0, sawDip = false;
    return new Promise((resolve, reject) => {
        const deadline = performance.now() + 20000;
        function sample() {
            if (performance.now() > deadline) return reject(Error('Timed out waiting for repeated forest attacks'));
            const track = skeleton.getCurrent(0);
            const name = track.animation.name;
            if (deer.target === hero.id && name === 'idle') return reject(Error('Live forest deer entered idle with aggro'));
            if (deer.target === hero.id && name === 'attack') {
                if (lastName !== name || track.trackTime < lastTime) attacks++;
                const frame = skeleton._skeleton.slots[0].getAttachment().name;
                if (['attack_04','attack_05','attack_06','attack_07'].includes(frame)) sawDip = true;
                if (track.trackTime >= track.animationEnd) {
                    if (frame !== 'attack_11') return reject(Error('Unexpected deer recovery frame: ' + frame));
                    recoveryFrames++;
                }
            }
            lastName = name;
            lastTime = track.trackTime;
            if (attacks >= 3) {
                if (!sawDip) return reject(Error('Live deer skipped its forward head dip'));
                return resolve(recoveryFrames);
            }
            requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
    });
}

async function checkMonster(option) {
    const game = window.__project.game;
    const check = (ok, message) => {
        if (!ok) throw Error(option.id + ': ' + message);
    };
    const lease = game.acquireMonsterPreview(option);
    const asset = await lease.ready;
    const battle = new game.battle.constructor(game.battle.data, {
        id: 'aggro-animation-test', width: 48, height: 48, heroSpawn: {x: 0, y: 0},
        wolfSpawns: [], obstacles: [], seed: 31,
    });
    game.battle = battle;
    const hero = battle.hero;
    hero.alert = 0;
    hero.hp = hero.maxHp = 100000;
    const enemy = battle.create(1, option.id, {x: 4, y: 0});
    battle.units.push(enemy);
    enemy.alert = 15;
    enemy.x = enemy.origin.x = enemy.skill.range / 100 + enemy.radius + hero.radius + 1;
    game.skeletons[option.id] = asset;
    game.createActor(enemy);
    const actor = game.actors.get(enemy.id);
    const skeleton = actor.skeleton;
    const current = () => skeleton.getCurrent(0);
    const name = () => current().animation.name;
    const starts = [];
    skeleton.setStartListener(entry => {
        if (entry.trackIndex !== 0) return;
        actor.animation = entry.animation.name;
        starts.push({name: actor.animation, time: battle.time, engaged: enemy.target === hero.id && hero.hp > 0});
    });
    try {
        skeleton.updateAnimation(0);
        check(name() === 'idle', 'initial idle');
        // Acquisition while stationary, followed by chase. The same move track must unfreeze.
        enemy.target = hero.id;
        game.updateWorld(.05);
        check(name() === 'move' && current().timeScale === 0, 'stationary target acquisition');
        let attacks = 0, hits = 0, chasing = false, held = false;
        for (let tick = 0; tick < 500 && attacks < 3; tick++) {
            battle.step();
            for (const event of battle.events) {
                if (event.unit !== enemy.id) continue;
                if (event.type === 'attack') attacks++;
                if (event.type === 'hit') hits++;
            }
            game.consumeEvents();
            game.updateWorld(.05);
            if (enemy.state === 'run' && name() === 'move' && current().timeScale === 1) chasing = true;
            skeleton.updateAnimation(.05);
            check(name() !== 'idle' && current().next?.animation.name !== 'idle', 'playing or queued idle during combat');
            if (name() === 'attack' && current().trackTime >= current().animationEnd) held = true;
        }
        check(chasing && attacks === 3, 'chase and consecutive attacks');
        check(starts.filter(s => s.name === 'attack').length === attacks, 'attack started outside its combat event');
        check(!starts.some(s => s.engaged && s.name === 'idle'), 'idle started with a live target: ' + JSON.stringify(starts));

        // Long clips may be superseded by the next actual strike. Allow this last one to finish.
        skeleton.updateAnimation(current().animationEnd / current().timeScale + .1);
        game.updateWorld(.05);
        check(name() === 'attack' && !current().loop, 'recovery pose should hold');
        if (option.id === 'deer') check(held && hits === 2, 'deer cooldown or damage');
        hero.x = enemy.x + enemy.alert + 1;
        const stop = {x: enemy.x, y: enemy.y};
        for (let tick = 0; tick < 100; tick++) battle.step();
        game.updateWorld(.05);
        check(enemy.target < 0 && name() === 'idle', 'disengagement');
        check(enemy.x === stop.x && enemy.y === stop.y, 'movement after disengagement');
        enemy.target = hero.id;
        game.updateWorld(.05);
        hero.hp = 0;
        game.updateWorld(.05);
        check(name() === 'idle', 'dead target');
        hero.hp = hero.maxHp;
        game.play(enemy, 'attack', false);
        enemy.hp = 0;
        battle.events.push({type: 'death', unit: enemy.id});
        game.consumeEvents();
        game.updateWorld(.05);
        check(name() === 'die', 'death interrupt');
        return attacks;
    } finally {
        skeleton.clearTracks();
        skeleton.skeletonData = null;
        actor.root.destroy();
        game.actors.delete(enemy.id);
        delete game.skeletons[option.id];
        lease.release();
    }
}

(async () => {
    const browser = await chromium.launch({channel: 'chrome', headless: true});
    try {
        const options = catalog.monsters.filter(m => m.skeleton);
        for (const [width, height] of [[390,844], [1280,720]]) {
            const page = await browser.newPage({viewport: {width, height}});
            const errors = [];
            page.on('pageerror', e => errors.push(e.message));
            page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
            const origin = process.env.PROJECT_TEST_ORIGIN || 'http://127.0.0.1:9400';
            await page.goto(origin + '/?test=1&map=squareForest');
            await page.waitForFunction(() => window.__demoReady === true, null, {timeout: 90000});
            assert(await page.evaluate(observeForestDeer) > 0, 'expected to see the upright recovery pose between attacks');
            await page.evaluate(() => {
                const game = window.__project.game;
                game.paused = true;
                for (const [id, view] of game.actors) {
                    if (id === game.battle.hero.id) continue;
                    view.root.destroy();
                    game.actors.delete(id);
                }
            });
            let attacks = 0;
            for (const option of options) attacks += await page.evaluate(checkMonster, option);
            assert.deepEqual(errors, []);
            console.log(`PASS ${width}x${height} ${options.length} monster rigs, ${attacks} attacks: ${page.url()}`);
            await page.close();
        }
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
