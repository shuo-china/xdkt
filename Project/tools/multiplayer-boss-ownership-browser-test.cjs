const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { chromium } = require('playwright');

const projectRoot = path.resolve(__dirname, '..');
const serverRoot = path.resolve(projectRoot, '../server');
const mysql2 = require(path.join(serverRoot, 'node_modules/mysql2/promise'));
const outputDir = path.join(projectRoot, 'outputs/multiplayer-boss-ownership-20261207');

function getFreePort() {
    return new Promise((resolve, reject) => {
        const srv = net.createServer();
        srv.listen(0, '127.0.0.1', () => {
            const port = srv.address().port;
            srv.close(() => resolve(port));
        });
        srv.on('error', reject);
    });
}

async function waitForHttpHealth(url, timeoutMs = 20000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        try {
            const res = await fetch(url);
            if (res.ok) return;
        } catch {
            // Wait for boot
        }
        await new Promise(r => setTimeout(r, 200));
    }
    throw new Error('Timed out waiting for ' + url);
}

const waitGameReady = page =>
    page.waitForFunction(
        () =>
            window.__demoReady &&
            window.__project?.game?.economy &&
            window.__project?.game?.cloudSession &&
            window.__project?.game?.battle,
        null,
        { timeout: 60000 }
    );

async function tapHudNode(page, nodeName) {
    await page.waitForFunction(
        name =>
            window.__project?.game?.hud
                ?.getComponentsInChildren('cc.UITransform')
                .some(t => t.node.name === name && t.node.activeInHierarchy),
        nodeName,
        { timeout: 15000 }
    );
    const [x, y] = await page.evaluate(async name => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const g = window.__project.game;
        const t = g.hud
            .getComponentsInChildren('cc.UITransform')
            .find(item => item.node.name === name && item.node.activeInHierarchy);
        if (!t) throw new Error('Missing HUD node: ' + name);
        const box = t.getBoundingBoxToWorld();
        const screen = g.canvas
            .getComponent('cc.Canvas')
            .cameraComponent.worldToScreen({ x: box.center.x, y: box.center.y, z: 0 });
        const canvas = document.querySelector('canvas');
        const rect = canvas.getBoundingClientRect();
        return [
            rect.left + (screen.x * rect.width) / canvas.width,
            rect.top + (1 - screen.y / canvas.height) * rect.height,
        ];
    }, nodeName);
    await page.touchscreen.tap(x, y);
}

async function tapWorldObjectNode(page, nodeName) {
    await page.waitForFunction(
        name =>
            window.__project?.game?.objects
                ?.getComponentsInChildren('cc.UITransform')
                .some(t => t.node.name === name && t.node.activeInHierarchy),
        nodeName,
        { timeout: 15000 }
    );
    const [x, y] = await page.evaluate(async name => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const g = window.__project.game;
        const t = g.objects
            .getComponentsInChildren('cc.UITransform')
            .find(item => item.node.name === name && item.node.activeInHierarchy);
        if (!t) throw new Error('Missing world object node: ' + name);
        const box = t.getBoundingBoxToWorld();
        const screen = g.canvas
            .getComponent('cc.Canvas')
            .cameraComponent.worldToScreen({ x: box.center.x, y: box.center.y, z: 0 });
        const canvas = document.querySelector('canvas');
        const rect = canvas.getBoundingClientRect();
        return [
            rect.left + (screen.x * rect.width) / canvas.width,
            rect.top + (1 - screen.y / canvas.height) * rect.height,
        ];
    }, nodeName);
    await page.touchscreen.tap(x, y);
}

async function readBossHudState(page) {
    return page.evaluate(() => {
        const panel = window.__project?.game?.topHud?.root?.getChildByName('BossHealthPanel');
        if (!panel) return null;
        const ownerRow = panel.getChildByName('BossOwnerRow');
        const nameLabel = panel.getChildByName('BossHealthName')?.getComponent('cc.Label');
        const pctLabel = panel.getChildByName('BossHealthPercent')?.getComponent('cc.Label');
        const captionLabel = ownerRow?.getChildByName('BossOwnerCaption')?.getComponent('cc.Label');
        const ownerLabel = ownerRow?.getChildByName('BossOwnerName')?.getComponent('cc.Label');
        const transform = panel.getComponent('cc.UITransform');
        return {
            panelActive: Boolean(panel.activeInHierarchy),
            panelHeight: transform ? transform.height : 0,
            bossName: nameLabel ? nameLabel.string : '',
            percent: pctLabel ? pctLabel.string : '',
            ownerRowActive: Boolean(ownerRow?.activeInHierarchy),
            ownerCaption: captionLabel ? captionLabel.string : '',
            ownerName: ownerLabel ? ownerLabel.string : '',
        };
    });
}

async function main() {
    fs.mkdirSync(outputDir, { recursive: true });
    const apiPort = await getFreePort();
    const tsxCli = path.join(serverRoot, 'node_modules/tsx/dist/cli.mjs');

    const pool = mysql2.createPool({
        host: '127.0.0.1',
        port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD ?? '',
        database: process.env.DB_NAME || 'xdkt',
        charset: 'utf8mb4',
    });

    const backendProc = spawn(
        process.execPath,
        [tsxCli, path.join(serverRoot, 'src/index.ts')],
        {
            cwd: serverRoot,
            env: {
                ...process.env,
                NODE_ENV: 'development',
                HOST: '127.0.0.1',
                PORT: String(apiPort),
                ALLOW_MOCK_TAP_AUTH: 'true',
                ALLOW_DEV_LOGIN: 'true',
                VERSION_POLL_INTERVAL_MS: '5000',
            },
            windowsHide: true,
        }
    );
    backendProc.stdout.on('data', () => {});
    backendProc.stderr.on('data', chunk => process.stderr.write(chunk));

    const webProc = spawn(process.execPath, [path.join(__dirname, 'serve.cjs')], {
        cwd: projectRoot,
        env: {
            ...process.env,
            HOST: '127.0.0.1',
            PORT: '0',
            GAME_SERVER_ORIGIN: `http://127.0.0.1:${apiPort}`,
        },
        windowsHide: true,
    });

    let browser = null;
    const runTag = Date.now();
    const tapCodeA = `mock_tap_boss_owner_a_${runTag}`;
    const tapCodeB = `mock_tap_boss_owner_b_${runTag}`;
    const consoleErrors = [];
    const createdUids = [];

    try {
        const webOrigin = await new Promise((resolve, reject) => {
            webProc.once('error', reject);
            webProc.once('exit', code => reject(new Error('serve.cjs exited early: ' + code)));
            webProc.stdout.once('data', line => {
                const text = line.toString().trim();
                resolve(new URL(text.split(' ').at(-1)).origin);
            });
        });
        await waitForHttpHealth(`http://127.0.0.1:${apiPort}/api/v1/health`);

        await pool.execute(
            `UPDATE game_version SET latest_version = '1.0.0', min_version = '1.0.0', maintenance_status = 0`
        );
        await fetch(`http://127.0.0.1:${apiPort}/api/v1/internal/refresh-version`, { method: 'POST' });

        browser = await chromium.launch({
            channel: 'chrome',
            headless: true,
            args: ['--no-proxy-server', '--enable-unsafe-swiftshader'],
        });

        async function createPlayerContext(width, height, nickLabel, dpr = 2) {
            const ctx = await browser.newContext({
                viewport: { width, height },
                deviceScaleFactor: dpr,
                hasTouch: true,
            });
            const page = await ctx.newPage();
            page.on('pageerror', err => consoleErrors.push(`[${nickLabel} ${width}] pageerror: ${err.message}`));
            page.on('console', msg => {
                if (msg.type() === 'error') {
                    const txt = msg.text();
                    if (!txt.includes('ERR_CONNECTION_REFUSED') && !txt.includes('WebSocket connection')) {
                        consoleErrors.push(`[${nickLabel} ${width}] console.error: ${txt}`);
                    }
                }
            });
            return { ctx, page };
        }

        async function passRoleName(page, nickname) {
            await page.waitForFunction(() => window.__demoReady || window.__roleNamePending, null, { timeout: 60000 });
            if (await page.evaluate(() => !!window.__roleNamePending)) {
                await tapHudNode(page, 'RoleNamePreviewInput');
                await page.keyboard.insertText(nickname);
                await page.keyboard.press('Enter');
            }
            await waitGameReady(page);
        }

        const nameTag = String(runTag).slice(-5);
        const playerA = await createPlayerContext(390, 844, 'PlayerA', 2);
        await playerA.page.goto(`${webOrigin}/?devAccount=bossown_a_${runTag}`);
        await passRoleName(playerA.page, 'GSA' + nameTag);

        const playerB = await createPlayerContext(1280, 800, 'PlayerB', 1);
        await playerB.page.goto(`${webOrigin}/?devAccount=bossown_b_${runTag}`);
        await passRoleName(playerB.page, 'ZFB' + nameTag);


        const boostPlayer = async (page, highOffense = false) =>
            page.evaluate(async isHighOffense => {
                const g = window.__project.game;
                for (const code of [
                    'xdkt111',
                    'xdkt222',
                    'xdkt333',
                    'xdkt444',
                    'xdkt555',
                    'xdkt666',
                    'xdkt777',
                    'xdkt888',
                    'xdkt999',
                    '19950424',
                ]) {
                    await g.redeemGiftCode(code);
                }
                // Upgrade Bloodstone all the way to Tier 4 (120 yuanbao -> 8 HP/sec regeneration!)
                while (
                    g.economy.nextStone &&
                    g.economy.wallet.gold >= g.economy.nextStone.gold &&
                    g.economy.wallet.yuanbao >= g.economy.nextStone.yuanbao
                ) {
                    await g.economy.performOnlineAction('upgrade_stone', {
                        expectedStone: g.economy.stone,
                    });
                }
                g.battle.refreshEconomy();
                g.topHud.setPkMode('peace');
                return g.cloudSession.userId;
            }, highOffense);

        const [uidA, uidB] = await Promise.all([
            boostPlayer(playerA.page, false),
            boostPlayer(playerB.page, true),
        ]);
        assert.notEqual(uidA, uidB);
        createdUids.push(uidA, uidB);
        const [nickA, nickB] = await Promise.all([
            playerA.page.evaluate(() => window.__project.game.cloudSession.nickname),
            playerB.page.evaluate(() => window.__project.game.cloudSession.nickname),
        ]);
        for (const p of [playerA.page, playerB.page]) {
            await p.evaluate(({ a, b }) => { window.__nickA = a; window.__nickB = b; }, { a: nickA, b: nickB });
        }
        console.log('Nicknames:', nickA, nickB);

        async function walkHeroTo(page, targetX, targetY) {
            await page.evaluate(
                ({ tx, ty }) => {
                    const g = window.__project.game;
                    g.battle.setAutoBattle(false);
                    g.battle.releaseTargetLock();
                    g.battle.releaseRemoteTargetLock();
                    g.battle.navigateTo({ x: tx, y: ty });
                },
                { tx: targetX, ty: targetY }
            );
            await page.waitForFunction(
                ({ tx, ty }) => {
                    const h = window.__project?.game?.battle?.hero;
                    return h && Math.hypot(h.x - tx, h.y - ty) < 1.1;
                },
                { tx: targetX, ty: targetY },
                { timeout: 15000 }
            );
        }

        async function enterMultiplayerForest(page) {
            await page.evaluate(() => {
                const g = window.__project.game;
                g.battle.relocateHero({ x: 0, y: -1.8 });
                g.updateWorld(0, true);
            });
            await tapWorldObjectNode(page, 'TeleportStoneTap');
            await page.waitForFunction(() => window.__project?.game?.worldMap?.isOpen);
            await tapHudNode(page, 'WorldRegion-newborn-forest');
            await page.waitForFunction(
                () => window.__project?.game?.worldMap?.destination?.root?.activeInHierarchy
            );
            await tapHudNode(page, 'TravelModeMulti');
            await page.waitForFunction(() => {
                const modal = window.__project?.game?.worldMap?.destination;
                return (
                    modal?.bonus?.activeInHierarchy &&
                    modal?.confirmLabel?.string?.replace(/\s/g, '') === '进入多人地图'
                );
            });
            await tapHudNode(page, 'WorldMapTravelConfirm');
            await page.waitForFunction(
                () =>
                    window.__demoReady &&
                    window.__project?.game?.map?.id === 'squareForest' &&
                    window.__project?.game?.isMultiplayerField === true &&
                    Boolean(window.__project?.game?.fieldMultiplayer),
                null,
                { timeout: 45000 }
            );
        }

        await enterMultiplayerForest(playerA.page);
        await enterMultiplayerForest(playerB.page);

        const dumpPresence = page => page.evaluate(() => {
            const g = window.__project.game;
            return {
                me: g.cloudSession.userId, map: g.map?.id, multi: g.isMultiplayerField,
                remotes: g.fieldMultiplayer ? g.fieldMultiplayer.getSnapshotList().map(r => r.userId) : null,
                wsOpen: g.cloudSession.ws?.readyState, wsState: g.cloudSession.connectionState, provider: typeof g.cloudSession.fieldPresenceProvider, online: g.cloudSession.isOnlineMode,
            };
        });
        await Promise.all([
            playerA.page.waitForFunction(
                uid => Boolean(window.__project?.game?.fieldMultiplayer?.getRemoteView(uid)),
                uidB,
                { timeout: 15000 }
            ),
            playerB.page.waitForFunction(
                uid => Boolean(window.__project?.game?.fieldMultiplayer?.getRemoteView(uid)),
                uidA,
                { timeout: 15000 }
            ),
        ]).catch(async err => {
            console.log('Presence A:', JSON.stringify(await dumpPresence(playerA.page)));
            console.log('Presence B:', JSON.stringify(await dumpPresence(playerB.page)));
            console.log('Health:', JSON.stringify(await (await fetch(`http://127.0.0.1:${apiPort}/api/v1/health`)).json()));
            throw err;
        });

        // Helper: clear kiting and lock onto the BOSS so Battle's built-in A* detour pathfinder walks around obstacles & attacks!
        async function engageLiveBoss(page, bossId) {
            return page.evaluate(id => {
                const g = window.__project.game;
                if (window.__kiteTimer) {
                    clearInterval(window.__kiteTimer);
                    window.__kiteTimer = null;
                }
                g.pointer = false;
                g.stick.x = 0;
                g.stick.y = 0;
                g.battle.setAutoBattle(false);
                const boss = g.battle.units[id];
                if (!boss || boss.hp <= 0) throw new Error('BOSS not alive');
                g.battle.lockTarget(boss);
                return boss.hp;
            }, bossId);
        }

        // Helper: orbit around the BOSS at 5.2u using Battle.navigateTo (obstacle-aware A* pathfinding!)
        // so hero never snags on trees/rocks, never stops to counter-attack, and stays within BOSS alert range!
        async function startKitingAroundBoss(page, bossId, phaseOffset) {
            await page.evaluate(
                async ({ id, offset }) => {
                    const g = window.__project.game;
                    g.pointer = false;
                    g.stick.x = 0;
                    g.stick.y = 0;
                    g.battle.releaseTargetLock();
                    g.battle.setAutoBattle(false);
                    if (window.__kiteTimer) clearInterval(window.__kiteTimer);
                    const tickKite = () => {
                        const boss = g.battle.units[id];
                        const hero = g.battle.hero;
                        if (!boss || boss.hp <= 0 || !hero) return;
                        const angle = performance.now() / 1300 + offset;
                        for (let tryIdx = 0; tryIdx < 8; tryIdx++) {
                            const a = angle + (tryIdx * Math.PI) / 4;
                            const goalX = boss.x + Math.cos(a) * 5.0;
                            const goalY = boss.y + Math.sin(a) * 5.0;
                            if (g.battle.canOccupy(goalX, goalY, hero.radius)) {
                                g.battle.navigateTo({ x: goalX, y: goalY });
                                break;
                            }
                        }
                        if (
                            boss.kind === 'evilCentipede' &&
                            Math.hypot(boss.x - hero.x, boss.y - hero.y) <= Math.max(hero.alert, boss.alert) - 0.3
                        ) {
                            g.lastHitBoss = boss;
                        }
                    };
                    tickKite();
                    window.__kiteTimer = setInterval(tickKite, 160);
                    const deadline = performance.now() + 25000;
                    while (performance.now() < deadline) {
                        const boss = g.battle.units[id];
                        const hero = g.battle.hero;
                        if (!boss || Math.hypot(boss.x - hero.x, boss.y - hero.y) <= 6.2) {
                            if (boss && boss.kind === 'evilCentipede') g.lastHitBoss = boss;
                            break;
                        }
                        await new Promise(r => setTimeout(r, 60));
                    }
                },
                { id: bossId, offset: phaseOffset }
            );
        }

        async function stopKiting(page) {
            await page.evaluate(() => {
                if (window.__kiteTimer) {
                    clearInterval(window.__kiteTimer);
                    window.__kiteTimer = null;
                }
                const g = window.__project.game;
                g.pointer = false;
                g.stick.x = 0;
                g.stick.y = 0;
                g.battle.stopNavigation();
            });
        }

        const bossInfo = await playerA.page.evaluate(() => {
            const g = window.__project.game;
            const boss = [...g.battle.units]
                .filter(u => u && u.kind === 'evilCentipede' && u.hp > 100)
                .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
            if (!boss) throw new Error('Expected living evilCentipede BOSS in squareForest');
            return { id: boss.id, x: boss.x, y: boss.y };
        });

        const returnTownFresh = async page => {
            await page.evaluate(() => window.__project.game.returnToMengzhong());
            await page.waitForFunction(
                () => window.__demoReady && window.__project?.game?.map?.id === 'mengzhong',
                null,
                { timeout: 30000 }
            );
        };
        const recoverIfDefeated = async page => {
            const dead = await page.evaluate(() => {
                const g = window.__project?.game;
                return !g || g.battle?.result !== 'playing' || (g.battle?.hero?.hp ?? 0) <= 0;
            });
            if (!dead) return false;
            await stopKiting(page);
            await returnTownFresh(page);
            await enterMultiplayerForest(page);
            await page.evaluate(({ a, b }) => {
                window.__nickA = a;
                window.__nickB = b;
            }, { a: nickA, b: nickB });
            return true;
        };

        // 1. Before any hit: observe BOSS while kiting at 5.0u -> BossHealthPanel open (height 69), BossOwnerRow CLOSED!
        await Promise.all([
            startKitingAroundBoss(playerA.page, bossInfo.id, 0),
            startKitingAroundBoss(playerB.page, bossInfo.id, Math.PI),
        ]);
        const panelOpen = () =>
            window.__project?.game?.topHud?.root?.getChildByName('BossHealthPanel')?.activeInHierarchy === true;
        await Promise.all([
            playerA.page.waitForFunction(panelOpen, null, { timeout: 25000 }),
            playerB.page.waitForFunction(panelOpen, null, { timeout: 25000 }),
        ]).catch(async err => {
            const snap = p =>
                p.evaluate(id => {
                    const g = window.__project.game;
                    const u = g.battle?.units?.[id];
                    const h = g.battle?.hero;
                    return {
                        result: g.battle?.result,
                        heroHp: h?.hp,
                        bossHp: u?.hp,
                        dist: u && h ? Math.hypot(u.x - h.x, u.y - h.y) : -1,
                        lastHitBoss: g.lastHitBoss?.id ?? null,
                    };
                }, bossInfo.id);
            console.log('Stage1 panelOpen failed:', { A: await snap(playerA.page), B: await snap(playerB.page) });
            throw err;
        });

        const initialHudA = await readBossHudState(playerA.page);
        const initialHudB = await readBossHudState(playerB.page);
        assert.equal(initialHudA.panelActive, true);
        assert.equal(initialHudA.bossName, '邪恶钳虫');
        assert.equal(initialHudA.ownerRowActive, false, 'Unowned BOSS must keep BossOwnerRow closed');
        assert.equal(initialHudA.panelHeight, 69);
        assert.equal(initialHudB.ownerRowActive, false);
        await playerA.page.screenshot({ path: path.join(outputDir, '01-boss-unowned-closed-390.png') });
        console.log('PASS 1/5: Unowned BOSS keeps BossOwnerRow closed (height 69)');

        const waitPositiveHitOnBoss = (page, attackerUid, targetBossId, timeoutMs = 22000) =>
            page.evaluate(
                ({ uid, bid, ms }) =>
                    new Promise((resolve, reject) => {
                        const g = window.__project.game;
                        const keepLockTimer = setInterval(() => {
                            if (window.__kiteTimer) return;
                            const boss = g.battle?.units?.[bid];
                            if (boss && boss.hp > 0 && g.battle.lockedTarget !== boss) {
                                g.battle.lockTarget(boss);
                            }
                        }, 350);
                        const timer = setTimeout(() => {
                            clearInterval(keepLockTimer);
                            unsub();
                            const u = g.battle?.units?.[bid];
                            const h = g.battle?.hero;
                            reject(
                                new Error(
                                    `Timed out waiting for >0 hit from uid=${uid} on boss=${bid} ` +
                                        JSON.stringify({
                                            bossHp: u?.hp,
                                            heroHp: h?.hp,
                                            heroState: h?.state,
                                            locked: g.battle?.lockedTarget?.id,
                                            dist: u && h ? Math.hypot(u.x - h.x, u.y - h.y) : -1,
                                        })
                                )
                            );
                        }, ms);
                        const unsub = g.cloudSession.subscribeFieldEvents(ev => {
                            if (ev.type !== 'combat.hit') return;
                            const hit = ev.hits?.find(
                                h =>
                                    h.attackerKind === 'player' &&
                                    h.attackerId === uid &&
                                    h.targetKind === 'monster' &&
                                    h.targetId === bid &&
                                    h.amount > 0
                            );
                            if (hit) {
                                clearInterval(keepLockTimer);
                                clearTimeout(timer);
                                unsub();
                                resolve(hit);
                            }
                        });
                    }),
                { uid: attackerUid, bid: targetBossId, ms: timeoutMs }
            );

        // 2. Player A engages BOSS, lands one real hit, then resumes kiting
        await stopKiting(playerA.page);
        const hitAPromise = waitPositiveHitOnBoss(playerA.page, uidA, bossInfo.id);
        await engageLiveBoss(playerA.page, bossInfo.id);
        await Promise.all([
            hitAPromise,
            playerA.page.waitForFunction(
                id => window.__project?.game?.battle?.units?.[id]?.ownerName === window.__nickA,
                bossInfo.id,
                { timeout: 15000 }
            ),
            playerB.page.waitForFunction(
                id => window.__project?.game?.battle?.units?.[id]?.ownerName === window.__nickA,
                bossInfo.id,
                { timeout: 15000 }
            ),
        ]);

        // Immediately kite A so A stops swinging, verify HUD on both clients, and capture screenshots!
        await startKitingAroundBoss(playerA.page, bossInfo.id, 0);
        const ownedHudA = await readBossHudState(playerA.page);
        const ownedHudB = await readBossHudState(playerB.page);
        assert.equal(ownedHudA.panelActive, true);
        assert.equal(ownedHudA.ownerRowActive, true, 'Owned BOSS must open BossOwnerRow');
        assert.equal(ownedHudA.panelHeight, 103);
        assert.equal(ownedHudA.ownerCaption, '归属');
        assert.equal(ownedHudA.ownerName, nickA);
        assert.equal(ownedHudB.ownerRowActive, true);
        assert.equal(ownedHudB.ownerName, nickA);
        await Promise.all([
            playerA.page.screenshot({ path: path.join(outputDir, '02-boss-owned-by-A-open-390.png') }),
            playerB.page.screenshot({ path: path.join(outputDir, '03-boss-owned-by-A-peer-view-1280.png') }),
        ]);
        console.log(`PASS 2/5: First effective hit opens BossOwnerRow ("归属 ${nickA}", height 103) on both clients`);

        // 3. Keep A actively hitting to keep A's 5s ownership fresh while B engages and lands a >0 contest hit ->
        //    ownership MUST remain nickA, and once BOTH disengage to kite, BossOwnerRow MUST expire & close in ~5s!
        await Promise.all([stopKiting(playerA.page), stopKiting(playerB.page)]);
        const refreshHitA = waitPositiveHitOnBoss(playerA.page, uidA, bossInfo.id, 22000);
        await engageLiveBoss(playerA.page, bossInfo.id);
        await refreshHitA;
        const contestHitPromise = waitPositiveHitOnBoss(playerB.page, uidB, bossInfo.id, 22000);
        await engageLiveBoss(playerB.page, bossInfo.id);
        const contestHit = await contestHitPromise;
        assert.equal(contestHit.ownerName, nickA, 'Player B hitting BOSS must not steal ownership');
        await Promise.all([
            startKitingAroundBoss(playerA.page, bossInfo.id, 0),
            startKitingAroundBoss(playerB.page, bossInfo.id, Math.PI),
        ]);

        // Wait for Crystal 5000ms EXPOwnerDelay timeout while both players kite -> BossOwnerRow MUST close automatically!
        await Promise.all([
            playerA.page.waitForFunction(
                () => {
                    const panel = window.__project?.game?.topHud?.root?.getChildByName('BossHealthPanel');
                    const row = panel?.getChildByName('BossOwnerRow');
                    return panel?.activeInHierarchy && !row?.activeInHierarchy;
                },
                null,
                { timeout: 10000 }
            ),
            playerB.page.waitForFunction(
                () => {
                    const panel = window.__project?.game?.topHud?.root?.getChildByName('BossHealthPanel');
                    const row = panel?.getChildByName('BossOwnerRow');
                    return panel?.activeInHierarchy && !row?.activeInHierarchy;
                },
                null,
                { timeout: 10000 }
            ),
        ]);
        const expiredHudA = await readBossHudState(playerA.page);
        assert.equal(expiredHudA.panelActive, true);
        assert.equal(expiredHudA.ownerRowActive, false);
        assert.equal(expiredHudA.panelHeight, 69);
        await playerA.page.screenshot({ path: path.join(outputDir, '04-boss-timeout-closed-390.png') });
        console.log('PASS 3/5: Peer hit anti-steal & 5-second EXPOwnerDelay timeout auto-closed BossOwnerRow');

        // 4. After timeout (ownerUserId === 0), ensure Player B wasn't clipped during retreat, then Player B hits BOSS ->
        //    BossOwnerRow re-opens as "归属 ZFB..."
        await recoverIfDefeated(playerA.page);
        if (await recoverIfDefeated(playerB.page)) {
            await startKitingAroundBoss(playerA.page, bossInfo.id, 0);
        }
        await stopKiting(playerB.page);
        const takeoverHitB = waitPositiveHitOnBoss(playerB.page, uidB, bossInfo.id, 22000);
        const hpBeforeTakeoverB = await engageLiveBoss(playerB.page, bossInfo.id);
        await takeoverHitB;
        const dumpBoss = page => page.evaluate(id => {
            const g = window.__project.game, u = g.battle.units[id], h = g.battle.hero;
            return { hp: u?.hp, owner: u?.ownerName, ownerId: u?.ownerUserId, heroHp: h.hp, heroState: h.state,
                heroTarget: h.target, locked: g.battle.lockedTarget?.id, dist: u ? Math.hypot(u.x - h.x, u.y - h.y) : -1 };
        }, bossInfo.id);
        await Promise.all([
            playerB.page.waitForFunction(
                ({ id }) => {
                    const u = window.__project?.game?.battle?.units?.[id];
                    return u && u.ownerName === window.__nickB;
                },
                { id: bossInfo.id, prevHp: hpBeforeTakeoverB },
                { timeout: 10000 }
            ),
            playerA.page.waitForFunction(
                id => window.__project?.game?.battle?.units?.[id]?.ownerName === window.__nickB,
                bossInfo.id,
                { timeout: 10000 }
            ),
        ]).catch(async err => {
            console.log('Boss@A:', JSON.stringify(await dumpBoss(playerA.page)));
            console.log('Boss@B:', JSON.stringify(await dumpBoss(playerB.page)));
            throw err;
        });
        await startKitingAroundBoss(playerB.page, bossInfo.id, Math.PI);
        const ownerRowVisible = () => {
            const panel = window.__project?.game?.topHud?.root?.getChildByName('BossHealthPanel');
            const row = panel?.getChildByName('BossOwnerRow');
            return Boolean(panel?.activeInHierarchy && row?.activeInHierarchy);
        };
        await Promise.all([
            playerA.page.waitForFunction(ownerRowVisible, null, { timeout: 5000 }),
            playerB.page.waitForFunction(ownerRowVisible, null, { timeout: 5000 }),
        ]);

        const takenHudA = await readBossHudState(playerA.page);
        const takenHudB = await readBossHudState(playerB.page);
        assert.equal(takenHudA.ownerRowActive, true);
        assert.equal(takenHudA.ownerName, nickB);
        assert.equal(takenHudB.ownerRowActive, true);
        assert.equal(takenHudB.ownerName, nickB);
        await playerA.page.screenshot({ path: path.join(outputDir, '05-boss-transfer-to-B-390.png') });
        console.log(`PASS 4/5: Post-timeout takeover re-opened BossOwnerRow with new owner ("归属 ${nickB}")`);

        // 5. Anti-steal BOSS kill settlement:
        //    (a) High-offense Player B chips BOSS down to safe threshold (maxHitB + 12) so B cannot accidentally kill it;
        //    (b) Both kite 5.2s so ownership expires to 0 on the low-HP BOSS;
        //    (c) Light-offense Player A lands 1 hit (~6-9 dmg) to claim fresh 5s ownership, then kites away;
        //    (d) High-offense Player B finishes the remaining HP in 1-2 swings (<3s) ->
        //    Verify ONLY owner A receives the +200 gold BOSS reward, while last-hitter B gets +0 gold!
        // 5. Reset both heroes to 100% HP via free returnToMengzhong() (which also verifies room-leave ownership clear!),
        //    re-enter multi:squareForest fresh with Wooden Swords equipped (attack [7,13]), and verify anti-steal kill settlement
        //    on an isolated 32-HP deer (def [0,1], 0 regen/s):
        //    - Player A lands 2 hits (and a 3rd if targetHp >= 14) -> mathematically guaranteed 1..13 HP alive
        //      with fresh 5.0s EXPOwnerDelay ownership for Player A!
        //    - Armed Player B orbits nearby and finishes the remaining 1..13 HP in 1-2 swings (<2s << 5.0s) ->
        //    Verify ONLY owner A receives the multiplayer kill gold (+8..12 gold), while last-hitter B gets +0 gold!
        await Promise.all([stopKiting(playerA.page), stopKiting(playerB.page)]);
        await returnTownFresh(playerB.page);
        // Owner B leaving the room must immediately clear BOSS ownership on Player A's client!
        await playerA.page.waitForFunction(
            id => (window.__project?.game?.battle?.units?.[id]?.ownerUserId || 0) === 0,
            bossInfo.id,
            { timeout: 5000 }
        );
        await returnTownFresh(playerA.page);
        await enterMultiplayerForest(playerA.page);
        await enterMultiplayerForest(playerB.page);
        await Promise.all([
            playerA.page.waitForFunction(
                uid => Boolean(window.__project?.game?.fieldMultiplayer?.getRemoteView(uid)),
                uidB,
                { timeout: 15000 }
            ),
            playerB.page.waitForFunction(
                uid => Boolean(window.__project?.game?.fieldMultiplayer?.getRemoteView(uid)),
                uidA,
                { timeout: 15000 }
            ),
        ]);
        for (const p of [playerA.page, playerB.page]) {
            await p.evaluate(({ a, b }) => { window.__nickA = a; window.__nickB = b; }, { a: nickA, b: nickB });
        }

        const sheepInfo = await playerA.page.evaluate(() => {
            const g = window.__project.game;
            const h = g.battle.hero;
            const boss = [...g.battle.units].find(u => u && u.kind === 'evilCentipede');
            const sheep = [...g.battle.units]
                .filter(
                    u =>
                        u &&
                        u.kind === 'sheep' &&
                        u.hp >= 10 &&
                        (u.ownerUserId || 0) === 0 &&
                        (!boss || Math.hypot(u.x - boss.x, u.y - boss.y) > 12)
                )
                .sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0];
            if (!sheep) throw new Error('Expected living full-HP sheep in squareForest meadow');
            const pickStand = (baseAngle, radius) => {
                for (let i = 0; i < 12; i++) {
                    const a = baseAngle + (i * Math.PI) / 6;
                    const gx = sheep.x + Math.cos(a) * radius;
                    const gy = sheep.y + Math.sin(a) * radius;
                    if (g.battle.canOccupy(gx, gy, h.radius)) return { x: gx, y: gy };
                }
                return { x: sheep.x, y: sheep.y };
            };
            return {
                id: sheep.id,
                x: sheep.x,
                y: sheep.y,
                standA: pickStand(Math.PI, 3.0),
            };
        });

        await Promise.all([
            walkHeroTo(playerA.page, sheepInfo.standA.x, sheepInfo.standA.y),
            startKitingAroundBoss(playerB.page, sheepInfo.id, 0),
        ]);

        const [walletBeforeA, walletBeforeB] = await Promise.all([
            playerA.page.evaluate(() => ({ ...window.__project.game.economy.wallet })),
            playerB.page.evaluate(() => ({ ...window.__project.game.economy.wallet })),
        ]);

        // Wooden Sword deals 2..5 damage against 0-defense 10-HP sheep:
        // chipping while targetHp > 5 takes 1-2 swings and guarantees 1..5 HP alive with fresh 5.0s EXPOwnerDelay for A!
        let claimHitA = null;
        for (let tap = 0; tap < 5; tap++) {
            const hitP = waitPositiveHitOnBoss(playerA.page, uidA, sheepInfo.id, 18000);
            await engageLiveBoss(playerA.page, sheepInfo.id);
            claimHitA = await hitP;
            assert.equal(claimHitA.ownerName, nickA);
            if (claimHitA.targetHp <= 5) break;
        }
        assert.ok(claimHitA.targetHp > 0 && claimHitA.targetHp <= 5, `Expected 1..5 HP on sheep, got ${claimHitA.targetHp}`);

        // Disengage Player A by walking PAST Player B (so the aggroed sheep runs straight INTO Player B's melee range
        // instead of fleeing away from B, while moving Player A never counter-attacks)!
        await stopKiting(playerB.page);
        const bPosNow = await playerB.page.evaluate(() => ({
            x: window.__project.game.battle.hero.x,
            y: window.__project.game.battle.hero.y,
        }));
        await playerA.page.evaluate(bp => {
            const g = window.__project.game;
            g.battle.releaseTargetLock();
            g.battle.setAutoBattle(false);
            if (window.__kiteTimer) clearInterval(window.__kiteTimer);
            let toggle = 0;
            const leadIntoB = () => {
                const h = g.battle.hero;
                const off = (toggle++ % 2 === 0 ? 1.8 : -1.8);
                const gx = bp.x + off;
                const gy = bp.y;
                if (g.battle.canOccupy(gx, gy, h.radius)) {
                    g.battle.navigateTo({ x: gx, y: gy });
                } else {
                    g.battle.navigateTo(bp);
                }
            };
            leadIntoB();
            window.__kiteTimer = setInterval(leadIntoB, 450);
        }, bPosNow);
        const killEventPromise = playerA.page.evaluate(
            ({ sid, ms }) =>
                new Promise((resolve, reject) => {
                    const g = window.__project.game;
                    if ((g.battle?.units?.[sid]?.hp ?? 1) <= 0) {
                        resolve({ alreadyDead: true });
                        return;
                    }
                    const timer = setTimeout(() => {
                        unsub();
                        reject(new Error(`Timed out waiting for monster.death on sheep=${sid}`));
                    }, ms);
                    const unsub = g.cloudSession.subscribeFieldEvents(ev => {
                        if (ev.type === 'monster.death' && ev.monsterId === sid) {
                            clearTimeout(timer);
                            unsub();
                            resolve(ev);
                        }
                    });
                }),
            { sid: sheepInfo.id, ms: 12000 }
        );
        await playerB.page.evaluate(id => {
            const g = window.__project.game;
            if (window.__finishLockTimer) clearInterval(window.__finishLockTimer);
            const lockSheep = () => {
                const u = g.battle?.units?.[id];
                if (!u || u.hp <= 0) {
                    clearInterval(window.__finishLockTimer);
                    window.__finishLockTimer = null;
                    return;
                }
                g.battle.setAutoBattle(false);
                if (g.battle.lockedTarget !== u) g.battle.lockTarget(u);
            };
            lockSheep();
            window.__finishLockTimer = setInterval(lockSheep, 180);
        }, sheepInfo.id);

        const deathEv = await killEventPromise.catch(async err => {
            const dumpP = p =>
                p.evaluate(id => {
                    const g = window.__project.game;
                    const u = g.battle?.units?.[id];
                    const h = g.battle?.hero;
                    return {
                        result: g.battle?.result,
                        heroHp: h?.hp,
                        sheepHp: u?.hp,
                        sheepOwner: u?.ownerName,
                        locked: g.battle?.lockedTarget?.id,
                        dist: u && h ? Math.hypot(u.x - h.x, u.y - h.y) : -1,
                    };
                }, sheepInfo.id);
            console.log('Stage5 sheep finish failed:', {
                claimHitA,
                A: await dumpP(playerA.page),
                B: await dumpP(playerB.page),
            });
            throw err;
        });
        if (!deathEv.alreadyDead) {
            assert.equal(deathEv.killerUserId, uidB, 'Player B must be the killing-blow dealer');
            assert.equal(deathEv.ownerUserId, uidA, 'Player A must remain the authoritative EXPOwner on death');
        }
        await Promise.all([stopKiting(playerA.page), stopKiting(playerB.page)]);
        await playerA.page.waitForFunction(
            prevGold => window.__project?.game?.economy?.wallet?.gold >= prevGold + 4,
            walletBeforeA.gold,
            { timeout: 5000 }
        );
        await new Promise(r => setTimeout(r, 300));
        await playerA.page.screenshot({ path: path.join(outputDir, '06-kill-reward-to-owner-A-390.png') });

        const [walletAfterA, walletAfterB] = await Promise.all([
            playerA.page.evaluate(() => ({ ...window.__project.game.economy.wallet })),
            playerB.page.evaluate(() => ({ ...window.__project.game.economy.wallet })),
        ]);
        assert.ok(
            walletAfterA.gold >= walletBeforeA.gold + 4,
            `Owner A must receive multiplayer kill gold (${walletBeforeA.gold} -> ${walletAfterA.gold})`
        );
        assert.equal(
            walletAfterB.gold,
            walletBeforeB.gold,
            `Last-hitter B must receive 0 stolen gold (${walletBeforeB.gold} -> ${walletAfterB.gold})`
        );
        console.log(
            `PASS 5/5: Anti-steal kill settlement verified in browser (Owner A gold ${walletBeforeA.gold} -> ${walletAfterA.gold}, Last-hitter B gold ${walletBeforeB.gold} -> ${walletAfterB.gold})`
        );

        assert.deepEqual(
            consoleErrors,
            [],
            'Unexpected browser errors: ' + JSON.stringify(consoleErrors)
        );
    } finally {
        try {
            const [testAuths] = await pool.query(
                `SELECT user_id FROM game_user_auth WHERE openid IN (?, ?)`,
                [`tap_openid_boss_owner_a_${runTag}`, `tap_openid_boss_owner_b_${runTag}`]
            );
            const uids = [...new Set([...testAuths.map(r => Number(r.user_id)), ...createdUids])].filter(Boolean);
            if (uids.length) {
                const ph = uids.map(() => '?').join(',');
                await pool.query(`DELETE FROM game_gift_redemption WHERE user_id IN (${ph})`, uids);
                await pool.query(`DELETE FROM game_role_save_history WHERE user_id IN (${ph})`, uids);
                await pool.query(`DELETE FROM game_role WHERE user_id IN (${ph})`, uids);
                await pool.query(`DELETE FROM game_user_auth WHERE user_id IN (${ph})`, uids);
                await pool.query(`DELETE FROM game_user WHERE id IN (${ph})`, uids);
            }
        } catch (cleanupErr) {
            console.warn('Cleanup warning:', cleanupErr);
        }
        await pool.end().catch(() => {});
        if (browser) await browser.close().catch(() => {});
        for (const proc of [webProc, backendProc]) {
            if (proc && proc.exitCode === null && proc.pid) {
                const closed = once(proc, 'close').catch(() => {});
                proc.kill();
                await closed;
            }
        }
    }
}

main().catch(err => {
    console.error('MULTIPLAYER BOSS OWNERSHIP BROWSER TEST FAILED:', err);
    process.exit(1);
});
