const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const url = new URL(process.env.PROJECT_URL || 'http://127.0.0.1:9400/');
url.searchParams.set('test', '1');
url.searchParams.set('map', 'womaTemple');

async function check(browser, width, height, touch) {
    const page = await browser.newPage({viewport:{width, height}, isMobile:touch, hasTouch:touch, deviceScaleFactor:touch?2:1});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
        await page.goto(url.href);
        await page.waitForFunction(() => window.__demoReady && __project.game.minimap?.root.activeInHierarchy &&
            document.querySelector('#game-loading')?.hidden !== false, null, {timeout:120000});
        await page.addStyleTag({content:'#project-debug, #project-map-selection { display:none !important; }'});
        const screenshot = async name => {
            const folder = process.env.PROJECT_MINIMAP_SCREENSHOTS;
            if (!folder) return;
            require('node:fs').mkdirSync(folder, {recursive:true});
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
            await page.screenshot({path:require('node:path').join(folder, `${name}-${width}.png`)});
        };
        const click = async name => {
            const location = await page.evaluate(name => {
                const game = __project.game, canvas = document.querySelector('#GameCanvas');
                const transform = game.minimap[name].getComponent('cc.UITransform');
                const corner = transform.convertToWorldSpaceAR({x:-transform.width / 4, y:transform.height / 4, z:0});
                const point = game.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(corner);
                const rect = canvas.getBoundingClientRect();
                return [rect.left + point.x * rect.width / canvas.width, rect.bottom - point.y * rect.height / canvas.height];
            }, name);
            await (touch ? page.touchscreen.tap(...location) : page.mouse.click(...location));
        };
        // With the camera pinned to a world boundary the player can stand right next to
        // a boss inside the compact map's rim. Check all sides and reuse the same pin.
        const rim = await page.evaluate(() => {
            const game = __project.game, {battle, minimap} = game;
            const boss = battle.units.find(unit=>unit.kind==='zumaLeader' && unit.hp>0);
            const hero = battle.hero, {width:w,height:h} = battle.map;
            const point = ({x,y}) => ({x,y});
            const start = point(hero), original = point(boss);
            const check = (x,y,hx,hy) => {
                Object.assign(hero,{x:hx,y:hy});
                Object.assign(boss,{x,y});
                minimap.sync();
                const terrain = minimap.terrain.node.position;
                const px=x*minimap.scale+terrain.x, py=y*minimap.scale+terrain.y;
                const pool=minimap.bosses;
                const i=pool.nodes.slice(0,pool.used).findIndex(n=>n.activeInHierarchy &&
                    Math.hypot(n.position.x-px,n.position.y-py)<.001);
                return i<0 ? 0 : pool.transforms[i].width;
            };
            try {
                return [
                    check(w/2-1.5,0,w/2-8,0),check(1.5-w/2,0,8-w/2,0),
                    check(0,h/2-1.5,0,h/2-8),check(0,1.5-h/2,0,8-h/2),
                    check(6,0,0,0),check(20,0,0,0)
                ];
            } finally {
                Object.assign(hero,start);
                Object.assign(boss,original);
                minimap.sync();
            }
        });
        assert(rim.slice(0,4).every(size=>size>0 && size<20),JSON.stringify(rim));
        assert.deepEqual(rim.slice(4),[20,0],'standard size in view, hidden outside the viewport');
        await click('button');
        await page.waitForFunction(() => __project.game.minimap.isExpanded);
        await screenshot('crowns');
        // Replay identical map taps with and without a crown covering the terrain.
        const setup = await page.evaluate(() => {
            const game = __project.game, {battle, minimap} = game;
            const enabled = game.enabled, navigate = battle.navigateTo;
            game.enabled = false;
            const bosses = battle.units.filter(unit => unit.kind === 'zumaLeader');
            const originals = bosses.map(({x,y,hp,deathPosition}) => ({x,y,hp,deathPosition}));
            const [boss, neighbor] = bosses;
            const point = ({x,y}) => ({x,y});
            const camera = game.canvas.getComponent('cc.Canvas').cameraComponent;
            const canvas = document.querySelector('#GameCanvas'), rect = canvas.getBoundingClientRect();
            const transform = minimap.root.getComponent('cc.UITransform');
            let clicked;
            battle.navigateTo = destination => { clicked = destination; };
            const s = minimap.scale;
            const project = (x,y) => {
                const pixel = camera.worldToScreen(transform.convertToWorldSpaceAR({x,y,z:0}));
                return [rect.left+pixel.x*rect.width/canvas.width,rect.bottom-pixel.y*rect.height/canvas.height];
            };
            window.crownTest = {
                move(x,y) {
                    Object.assign(boss,{x,y});
                    minimap.sync();
                    const pin = minimap.bosses.nodes[0].position;
                    return {boss:point(boss),crown:{x:pin.x/s,y:pin.y/s},arrow:point(minimap.player.position),
                        player:{x:battle.hero.x*s,y:battle.hero.y*s},scale:minimap.player.scale.x,clicked:clicked && point(clicked)};
                },
                tap({x,y},dx,dy) {
                    clicked = null;
                    return project(x*s+dx,y*s+dy);
                },
                clicked: () => clicked && {destination:point(clicked),screen:project(clicked.x*s,clicked.y*s)},
                neighbor() {
                    Object.assign(neighbor,{x:boss.x+8/s,y:boss.y});
                    minimap.sync();
                },
                kill() {
                    boss.hp = 0;
                    boss.deathPosition = point(boss);
                    Object.assign(neighbor, originals[1]);
                    minimap.sync();
                },
                restore() {
                    bosses.forEach((unit,i)=>Object.assign(unit,originals[i]));
                    battle.navigateTo = navigate;
                    game.enabled = enabled;
                    minimap.sync();
                }
            };
            // Place unused crowns away from all fixtures.
            bosses.slice(1).forEach((unit,i) => Object.assign(unit,{x:-100,y:-90+i*28}));
            return {hero:point(battle.hero),edge:{x:battle.map.width/2-1,y:battle.map.height/2-1}};
        });
        const move = async ({x,y}) => {
            const result = await page.evaluate(([x,y]) => window.crownTest.move(x,y), [x,y]);
            assert(Math.hypot(result.crown.x-x,result.crown.y-y)<.001, JSON.stringify(result));
            assert.deepEqual(result.arrow,result.player);
            return result;
        };
        const tapMap = async (origin,dx,dy) => {
            // Use the same whole CSS pixels for mouse and touch, including repeated taps.
            const target = await page.evaluate(args=>window.crownTest.tap(...args),[origin,dx,dy]);
            const xy = target.map(Math.round);
            await (touch ? page.touchscreen.tap(...xy) : page.mouse.click(...xy));
            const hit = await page.evaluate(() => window.crownTest.clicked());
            assert(hit && hit.screen.every((v,i)=>Math.abs(v-xy[i])<1), JSON.stringify({xy,hit}));
            return hit.destination;
        };
        const far = {x:38.5,y:26.5};
        assert.equal((await move(far)).scale,1);
        const offsets = [[0,0],[-4,2],[4,2],[0,-4]];
        const taps = [];
        for (const [dx,dy] of offsets) taps.push(await tapMap(far,dx,dy));
        const near = {x:setup.hero.x+1,y:setup.hero.y};
        const moved = await move(near);
        assert.deepEqual(moved.clicked,taps.at(-1),'moving a boss must leave the destination unchanged');
        assert(moved.scale<1);
        for (const [i,[dx,dy]] of offsets.entries())
            assert.deepEqual(await tapMap(far,dx,dy),taps[i],'a crown must not change the tapped point');
        await tapMap(near,-4,2);
        await screenshot('near-crown');
        assert.equal((await move(setup.edge)).scale,1);
        await tapMap(setup.edge,-3,-3);
        await move(far);
        await page.evaluate(()=>window.crownTest.neighbor());
        await tapMap(far,5,0);
        await tapMap(far,2,0);
        await tapMap(far,-10,0);
        await page.evaluate(()=>window.crownTest.kill());
        assert.deepEqual(await tapMap(far,-4,2),taps[1],'gray crowns must also leave taps unchanged');
        await page.evaluate(()=>window.crownTest.restore());

        const sample = async scenario => {
            const results = await page.evaluate(scenario => {
                const {battle, minimap} = __project.game;
                const bosses = battle.units.filter(unit => unit.kind === 'zumaLeader');
                const times = [300, 0, 60, 60, 120];
                const active = pool => pool.nodes.filter(node => node.activeInHierarchy);
                const position = node => ({x:node.position.x, y:node.position.y});
                const states = [];
                const snapshot = () => {
                    minimap.sync();
                    const layer = minimap.timerLayer;
                    const dead = bosses.filter(unit => !unit.hp);
                    const timers = minimap.timers.filter(timer => timer.node.activeInHierarchy);
                    states.push({
                        inside:layer.parent === minimap.viewport && layer.getSiblingIndex() < minimap.bosses.root.getSiblingIndex(),
                        visible:layer.activeInHierarchy,
                        gold:active(minimap.bosses).map(position),
                        live:bosses.filter(unit=>unit.hp>0).map(({x,y})=>({x:x*minimap.scale,y:y*minimap.scale})),
                        gray:active(minimap.defeatedBosses).map(position),
                        arrow:position(minimap.player),
                        halfX:minimap.innerWidth / 2, halfY:minimap.innerHeight / 2,
                        expected:dead.map(unit => times[bosses.indexOf(unit)]),
                        timers:timers.map(({node,label,badge}, slot) => {
                            const point = dead[slot].deathPosition;
                            const pin = minimap.defeatedBosses.nodes[slot];
                            const target = (value, size) => Math.max(7-size/2, Math.min(size/2-7, value*minimap.scale));
                            return {...position(node), text:label.string, pin:position(pin),
                                half:node.getComponent('cc.UITransform').width/2,
                                pinVisible:pin.activeInHierarchy, badgeVisible:badge.activeInHierarchy,
                                anchor:{x:target(point.x,minimap.innerWidth),y:target(point.y,minimap.innerHeight)}};
                        })
                    });
                };
                const die = (index, point) => {
                    Object.assign(bosses[index], {hp:0, state:'die', deathPosition:{x:point.x,y:point.y},
                        serverRespawnAt:Date.now()+times[index]*1000});
                };
                const revive = index => Object.assign(bosses[index], {
                    hp:bosses[index].maxHp, state:'idle', deathPosition:undefined, serverRespawnAt:undefined
                });
                if (scenario === 'same') {
                    snapshot();
                    for (const index of bosses.keys()) {
                        die(index, bosses[0]);
                        snapshot();
                    }
                    revive(0);
                    snapshot();
                } else if (scenario === 'edge') {
                    for (const [signX,signY] of [[1,1],[-1,1],[1,-1],[-1,-1]]) {
                        for (const index of bosses.keys()) die(index, {
                            x:signX*(battle.map.width/2-1),y:signY*(battle.map.height/2-1)
                        });
                        snapshot();
                    }
                } else if (scenario === 'player') {
                    for (const index of bosses.keys()) die(index, battle.hero);
                    snapshot();
                } else {
                    for (const index of bosses.keys()) revive(index);
                    snapshot();
                    for (const index of [0, 2, 4]) die(index, bosses[index]);
                    snapshot();
                }
                return states;
            }, scenario);
            for (const state of results) {
                const details = () => JSON.stringify({width,scenario,state});
                assert(state.inside);
                assert.equal(state.gold.length + state.expected.length, 5);
                assert.equal(state.visible, state.expected.length > 0);
                assert.equal(state.timers.length, state.expected.length);
                const separate = (left,right,dx,dy) => Math.abs(left.x-right.x) >= dx-1e-4 || Math.abs(left.y-right.y) >= dy-1e-4;
                for (const [index,crown] of state.gold.entries()) {
                    const live = state.live[index];
                    assert(Math.hypot(crown.x-live.x,crown.y-live.y)<.001, details());
                }
                for (const [slot, timer] of state.timers.entries()) {
                    const seconds = state.expected[slot];
                    assert.equal(timer.text, seconds ? '0' + seconds / 60 + ':00' : '刷新中');
                    assert(Math.hypot(timer.pin.x-timer.anchor.x, timer.pin.y-timer.anchor.y)<.01, details());
                    assert.equal(timer.badgeVisible, !timer.pinVisible, details());
                    assert.equal(timer.half, timer.pinVisible ? 17 : 23);
                    assert(Math.abs(timer.x)+timer.half < state.halfX && Math.abs(timer.y)+7 < state.halfY, details());
                    for (const other of state.timers.slice(slot+1)) assert(separate(timer,other,timer.half+other.half+2,16), details());
                    for (const mark of [...state.gold,state.arrow]) assert(separate(timer,mark,timer.half+10,17), details());
                    for (const mark of state.gray) assert(separate(timer,mark,timer.half+7,14), details());
                }
                if (scenario === 'same' && state.gold.length === 1 && state.expected[0] === 0) assert.equal(state.gray.length, 0);
                if (scenario === 'edge') assert.equal(state.gray.length, 1);
            }
            await screenshot(scenario);
        };
        await sample('same');
        await sample('edge');
        await sample('player');
        await sample('normal');
        const hud = await page.evaluate(() => {
            const {topHud, attackerListHud, minimap} = __project.game;
            const collect = minimap.collectOtherPlayers;
            minimap.collectOtherPlayers = points => points.splice(0, points.length, {x:24, y:-16});
            minimap.sync();
            const playerMarker = minimap.otherPlayersDrawn;
            minimap.collectOtherPlayers = collect;
            topHud.setBossHealth({name:'祖玛教主', hp:80, maxHp:100, ownerName:'测试角色'}, minimap.boundsInTopHud);
            attackerListHud.sync([1,2,3,4,5].map(userId => ({
                userId, nickname:'测试角色' + userId, level:33, hp:80, maxHp:100
            })), null, true);
            const bounds = node => node.getComponent('cc.UITransform').getBoundingBoxToWorld();
            const timer = bounds(minimap.timerLayer);
            const clear = box => box.yMax <= timer.yMin || box.yMin >= timer.yMax ||
                box.xMax <= timer.xMin || box.xMin >= timer.xMax;
            const rows = attackerListHud.getLayoutSnapshot().rows;
            const result = {playerMarker, health:clear(bounds(topHud.bossPanel.backing)),
                attackers:rows.length > 0 && rows.every(row => clear(row.bounds))};
            attackerListHud.sync([], null, false);
            topHud.setBossHealth(null);
            return result;
        });
        assert.deepEqual(hud, {playerMarker:true, health:true, attackers:true});
        await click('expandedInput');
        await page.waitForFunction(() => __project.game.battle.navigationPath?.length > 0, null, {timeout:5000});
        await click('collapseButton');
        await page.waitForFunction(() => !__project.game.minimap.isExpanded && !__project.game.minimap.timerLayer.activeInHierarchy,
            null, {timeout:5000});
        await click('button');
        await page.waitForFunction(() => __project.game.minimap.isExpanded);
        assert.equal(await page.evaluate(() => __project.game.minimap.timers.filter(timer => timer.node.activeInHierarchy).length), 3);
        const lifecycle = await page.evaluate(() => {
            const {battle, minimap, economy} = __project.game;
            const bosses = battle.units.filter(unit => unit.kind === 'zumaLeader');
            for (const unit of bosses) Object.assign(unit, {
                hp:unit.maxHp, state:'idle', deathPosition:undefined, serverRespawnAt:undefined
            });
            const target = bosses[0], start = economy.now();
            economy.clock = () => start;
            battle.applyHit({...battle.hero, attrs:{...battle.hero.attrs, 3:1000000}}, target, {dmg:1000000});
            const due = economy.spawnState(target.economyKey).availableAt;
            const sample = offset => {
                economy.clock = () => due + offset;
                battle.step();
                minimap.sync();
                return {gold:minimap.bosses.used, clocks:minimap.timers.filter(timer => timer.node.activeInHierarchy)
                    .map(timer => timer.label.string)};
            };
            const stages = [sample(-2000),sample(-1000),sample(0)];
            const live = battle.units[target.id];
            return {stages, duration:due-start, moved:Math.hypot(live.x-target.x,live.y-target.y)};
        });
        assert.equal(lifecycle.duration, 660000);
        assert.deepEqual(lifecycle.stages, [{gold:4,clocks:['00:02']},{gold:4,clocks:['00:01']},{gold:5,clocks:[]}]);
        assert(lifecycle.moved > 0);
        assert.deepEqual(errors, []);
        console.log(`PASS ${width}px: exact live crowns, independent map taps, on-map timers, overlap and edges, HUD, navigation, reopen, saved kill and relocated respawn`);
    } finally {
        await page.close();
    }
}

(async () => {
    const browser = await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader']});
    try {
        for (const size of [[320, 568, true], [390, 844, true], [1280, 900, false]]) await check(browser, ...size);
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
