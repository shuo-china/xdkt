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
const outputDir = process.env.PROJECT_TEST_REPORT || path.join(projectRoot, 'outputs/multiplayer-pk-20261207');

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

const waitGameReady = async (page, initialRoleName) => {
    await page.waitForFunction(
        () => window.__demoReady || window.__roleNamePending,
        null,
        { timeout: 60000 }
    );
    if (initialRoleName && (await page.evaluate(() => Boolean(window.__roleNamePending)))) {
        await tapHudNode(page, 'RoleNamePreviewInput');
        await page.keyboard.insertText(initialRoleName);
        await page.keyboard.press('Enter');
    }
    await page.waitForFunction(
        () =>
            window.__demoReady &&
            window.__project?.game?.economy &&
            window.__project?.game?.cloudSession &&
            window.__project?.game?.battle,
        null,
        { timeout: 60000 }
    );
};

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

async function tapRemotePlayerOnScreen(page, targetUserId) {
    const [x, y] = await page.evaluate(async uid => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const g = window.__project.game;
        const view = g.fieldMultiplayer?.getRemoteView(uid);
        if (!view || !view.root.activeInHierarchy) {
            throw new Error('Remote player view not active for userId=' + uid);
        }
        // Tap torso center (~halfway up to health bar)
        const worldPos = view.root.worldPosition;
        const torsoWorld = {
            x: worldPos.x,
            y: worldPos.y + view.barY * 0.45 * g.world.worldScale.y,
            z: 0,
        };
        const screen = g.canvas
            .getComponent('cc.Canvas')
            .cameraComponent.worldToScreen(torsoWorld);
        const canvas = document.querySelector('canvas');
        const rect = canvas.getBoundingClientRect();
        return [
            rect.left + (screen.x * rect.width) / canvas.width,
            rect.top + (1 - screen.y / canvas.height) * rect.height,
        ];
    }, targetUserId);
    await page.touchscreen.tap(x, y);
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
    const tapCodeA = `mock_tap_mp_a_${runTag}`;
    const tapCodeB = `mock_tap_mp_b_${runTag}`;
    const consoleErrors = [];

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

        async function createPlayerContext(width, height, tapCode, nickName, dpr = 2) {
            const ctx = await browser.newContext({
                viewport: { width, height },
                deviceScaleFactor: dpr,
                hasTouch: true,
            });
            await ctx.addInitScript(
                ({ code, nick }) => {
                    window.tap = {
                        login(opts) {
                            const res = { code };
                            setTimeout(() => opts?.success?.(res), 10);
                            return Promise.resolve(res);
                        },
                        getUserInfo(opts) {
                            const res = {
                                userInfo: {
                                    nickName: nick,
                                    avatarUrl: 'https://img.tapimg.com/default-avatar.png',
                                },
                            };
                            setTimeout(() => opts?.success?.(res), 10);
                            return Promise.resolve(res);
                        },
                        getUpdateManager() {
                            return {
                                onCheckForUpdate() {},
                                onUpdateReady() {},
                                onUpdateFailed() {},
                                applyUpdate() {
                                    location.reload();
                                },
                            };
                        },
                    };
                },
                { code: tapCode, nick: nickName }
            );
            const page = await ctx.newPage();
            page.on('pageerror', err => consoleErrors.push(`[${nickName} ${width}] pageerror: ${err.message}`));
            page.on('console', msg => {
                if (msg.type() === 'error') {
                    const txt = msg.text();
                    if (!txt.includes('ERR_CONNECTION_REFUSED') && !txt.includes('WebSocket connection')) {
                        consoleErrors.push(`[${nickName} ${width}] console.error: ${txt}`);
                    }
                }
            });
            return { ctx, page };
        }

        // 1. Both players log into Mengzhong Town
        const roleNameA = `烈火${String(runTag % 10000).padStart(4, '0')}`;
        const roleNameB = `青衫${String(runTag % 10000).padStart(4, '0')}`;
        const playerA = await createPlayerContext(390, 844, tapCodeA, roleNameA, 2);
        const playerB = await createPlayerContext(1280, 800, tapCodeB, roleNameB, 1);

        await playerA.page.goto(`${webOrigin}/`);
        await waitGameReady(playerA.page, roleNameA);
        await playerB.page.goto(`${webOrigin}/`);
        await waitGameReady(playerB.page, roleNameB);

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
                { timeout: 25000 }
            );
        }

        // Grant starter resources via gift code (plus stone & weapon enhancement on A) and ensure starting Peace mode
        const [uidA, uidB] = await Promise.all([
            playerA.page.evaluate(async () => {
                const g = window.__project.game;
                if (g.cloudSession.needsRoleName) {
                    await g.cloudSession.syncTapProfile();
                }
                await g.redeemGiftCode('xdkt666');
                await g.redeemGiftCode('19950424');
                await g.economy.performOnlineAction('upgrade_stone', {});
                const weaponInstId = g.economy.equipped.weapon;
                if (weaponInstId) {
                    for (let i = 0; i < 3; i++) {
                        await g.economy.performOnlineAction('enhance', { instanceId: weaponInstId }).catch(() => {});
                    }
                }
                g.topHud.setPkMode('peace');
                return g.cloudSession.userId;
            }),
            playerB.page.evaluate(async () => {
                const g = window.__project.game;
                if (g.cloudSession.needsRoleName) {
                    await g.cloudSession.syncTapProfile();
                }
                await g.redeemGiftCode('xdkt666');
                g.topHud.setPkMode('peace');
                return g.cloudSession.userId;
            }),
        ]);
        assert.notEqual(uidA, uidB);

        // 2. Player A & Player B open World Map -> select 试炼场 -> switch to 多人地图 -> Enter Multiplayer Map!
        async function enterMultiplayerForestFromWorldMap(page, captureModalPath) {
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
            if (captureModalPath) {
                await page.screenshot({ path: captureModalPath });
            }
            await tapHudNode(page, 'WorldMapTravelConfirm');
            await page.waitForFunction(
                () =>
                    window.__demoReady &&
                    window.__project?.game?.map?.id === 'squareForest' &&
                    window.__project?.game?.isMultiplayerField === true,
                null,
                { timeout: 45000 }
            );
        }

        await enterMultiplayerForestFromWorldMap(
            playerA.page,
            path.join(outputDir, '01-world-map-multiplayer-modal-390.png')
        );
        await enterMultiplayerForestFromWorldMap(playerB.page, null);
        console.log('PASS 1/6: World Map "多人地图" tab & travel into multiplayer squareForest verified');

        // Wait for both players to see each other in FieldMultiplayerController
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

        // Place Player A and Player B ~2.4 world units apart in an open corridor [gx .. gx+8.5] clear of all monster aggro radii
        const meetSpot = await playerA.page.evaluate(() => {
            const g = window.__project.game;
            const hx = g.battle.hero.x;
            const hy = g.battle.hero.y;
            const limitX = Math.max(12, Math.floor(g.map.width / 2) - 10);
            const limitY = Math.max(12, Math.floor(g.map.height / 2) - 4);
            let best = { x: hx, y: hy, score: -999 };
            for (let gx = -limitX; gx <= limitX; gx += 2) {
                for (let gy = -limitY; gy <= limitY; gy += 2) {
                    if (
                        !g.battle.canOccupy(gx, gy, g.battle.hero.radius) ||
                        !g.battle.canOccupy(gx + 2.4, gy + 0.2, g.battle.hero.radius) ||
                        !g.battle.canOccupy(gx + 5.5, gy + 0.2, g.battle.hero.radius) ||
                        !g.battle.canOccupy(gx + 8.5, gy + 0.2, g.battle.hero.radius)
                    ) {
                        continue;
                    }
                    let minClearance = 999;
                    for (const u of g.battle.units) {
                        if (u.kind === 'hero' || u.hp <= 0) continue;
                        const alert = Math.max(5.5, Number(u.alert) || 5.5);
                        const clampedX = Math.max(gx, Math.min(gx + 8.5, u.x));
                        const distToCorridor = Math.hypot(u.x - clampedX, u.y - (gy + 0.1));
                        minClearance = Math.min(minClearance, distToCorridor - alert);
                    }
                    const walkCost = Math.hypot(gx - hx, gy - hy) * 0.12;
                    const score = Math.min(minClearance, 8) * 3 - walkCost;
                    if (score > best.score) {
                        best = { x: gx, y: gy, score };
                    }
                }
            }
            return { x: best.x, y: best.y };
        });
        await Promise.all([
            walkHeroTo(playerA.page, meetSpot.x, meetSpot.y),
            walkHeroTo(playerB.page, meetSpot.x + 2.4, meetSpot.y + 0.2),
        ]);

        // Wait for Player B's position to settle on Player A's screen
        await playerA.page.waitForFunction(
            ({ uid, spotX }) => {
                const v = window.__project?.game?.fieldMultiplayer?.getRemoteView(uid);
                return v && Math.abs(v.renderX - (spotX + 2.4)) < 1.8;
            },
            { uid: uidB, spotX: meetSpot.x },
            { timeout: 10000 }
        );
        await new Promise(r => setTimeout(r, 350));

        // 3. PEACE MODE: Tap Player B on Player A's 390x844 screen -> selects Player B, shows TargetLockRing & "请切换攻击模式", does NOT chase/attack!
        const hpBeforePeaceTap = await playerB.page.evaluate(() => window.__project.game.battle.hero.hp);
        await tapRemotePlayerOnScreen(playerA.page, uidB);

        const peaceSelectState = await playerA.page.evaluate(uid => {
            const g = window.__project.game;
            const toastRoot = g.messages.root;
            const toastText = toastRoot.activeInHierarchy
                ? toastRoot.getChildByName('ToastMessage')?.getComponent('cc.Label')?.string || ''
                : '';
            return {
                pkMode: g.topHud.pkMode,
                lockedUserId: g.battle.lockedRemotePlayer?.userId ?? null,
                engageEnabled: g.battle.lockedRemotePlayer?.engageEnabled ?? null,
                ringVisible: Boolean(g.targetRing?.root?.activeInHierarchy),
                toastText,
                heroState: g.battle.hero.state,
            };
        }, uidB);

        assert.equal(peaceSelectState.pkMode, 'peace');
        assert.equal(peaceSelectState.lockedUserId, uidB, 'Peace mode tap must select the remote player');
        assert.equal(peaceSelectState.engageEnabled, false, 'Peace mode must NOT engage chasing/attacking');
        assert.equal(peaceSelectState.ringVisible, true, 'TargetLockRing must appear under selected player');
        assert.equal(peaceSelectState.toastText, '请切换攻击模式');
        await playerA.page.screenshot({
            path: path.join(outputDir, '02-peace-mode-select-toast-390.png'),
        });

        await new Promise(r => setTimeout(r, 700));
        const hpAfterPeaceWait = await playerB.page.evaluate(() => window.__project.game.battle.hero.hp);
        assert.equal(hpAfterPeaceWait, hpBeforePeaceTap, 'Peace mode must deal 0 damage to selected player');
        console.log('PASS 2/6: Peace mode click-to-select player, lock ring & "请切换攻击模式" toast verified');

        // 4. AUTO-BATTLE ISOLATION IN ALL MODE: When no player is selected, AutoBattle in All mode only targets monsters!
        // Tap empty ground corner or release lock first, switch to All mode, enable AutoBattle briefly
        await playerA.page.evaluate(() => {
            window.__project.game.battle.releaseRemoteTargetLock();
            window.__project.game.updateTargetRing();
        });
        await tapHudNode(playerA.page, 'PkModeButton'); // peace -> justice
        assert.equal(await playerA.page.evaluate(() => window.__project.game.topHud.pkMode), 'justice');
        await tapHudNode(playerA.page, 'PkModeButton'); // justice -> all
        await tapHudNode(playerA.page, 'AutoBattleButton'); // turn on auto-battle
        await new Promise(r => setTimeout(r, 650));
        const autoState = await playerA.page.evaluate(() => {
            const g = window.__project.game;
            return {
                pkMode: g.topHud.pkMode,
                autoEnabled: g.battle.autoBattleEnabled,
                lockedRemote: g.battle.lockedRemotePlayer,
                heroTargetId: g.battle.hero.target,
            };
        });
        assert.equal(autoState.pkMode, 'all');
        assert.equal(autoState.autoEnabled, true);
        assert.equal(autoState.lockedRemote, null, 'Auto-battle in All mode must never auto-target players');
        assert.notEqual(autoState.heroTargetId, -2, 'Auto-battle must only target monsters');

        // Switch back to Peace mode & turn off AutoBattle to test the exact Peace -> select -> switch to All -> immediate PK flow!
        await tapHudNode(playerA.page, 'AutoBattleButton');
        await tapHudNode(playerA.page, 'PkModeButton'); // all -> peace

        // Re-align Player A & Player B back at the quiet meadow meetSpot via legitimate movement
        await Promise.all([
            walkHeroTo(playerA.page, meetSpot.x, meetSpot.y),
            walkHeroTo(playerB.page, meetSpot.x + 2.4, meetSpot.y + 0.2),
        ]);
        await playerA.page.waitForFunction(
            ({ uid, spotX }) => {
                const v = window.__project?.game?.fieldMultiplayer?.getRemoteView(uid);
                return v && Math.abs(v.renderX - (spotX + 2.4)) < 1.8;
            },
            { uid: uidB, spotX: meetSpot.x },
            { timeout: 10000 }
        );
        await new Promise(r => setTimeout(r, 350));

        // 5. Select Player B in Peace mode, then cycle PkModeButton ("和平" -> "善恶" -> "全体") -> IMMEDIATELY chases & slashes Player B!
        const gearBeforeDeath = await playerB.page.evaluate(() => {
            const g = window.__project.game;
            const unsubscribe = g.cloudSession.subscribeFieldEvents(event => {
                if (event.type === 'player.death' && event.userId === g.cloudSession.userId) {
                    window.__deathDropIds = (event.droppedItems || []).map(drop => drop.instance.instanceId);
                    unsubscribe();
                }
            });
            return g.economy.ownedItems.map(item => item.id);
        });
        await tapRemotePlayerOnScreen(playerA.page, uidB);
        await playerA.page.waitForFunction(
            uid => window.__project?.game?.battle?.lockedRemotePlayer?.userId === uid,
            uidB
        );
        await tapHudNode(playerA.page, 'PkModeButton');
        const protectedSelection = await playerA.page.evaluate(() => {
            const game = window.__project.game;
            return [game.topHud.pkMode, game.battle.lockedRemotePlayer?.engageEnabled, game.messages.labels[0].string];
        });
        assert.deepEqual(protectedSelection, ['justice', false, '善恶模式：仅可攻击红名、褐名玩家。']);
        // Toggle to All to engage the same selected player, then switch back to Peace.
        await tapHudNode(playerA.page, 'PkModeButton');
        assert.equal(await playerA.page.evaluate(() => window.__project.game.battle.lockedRemotePlayer?.engageEnabled), true);
        await tapHudNode(playerA.page, 'PkModeButton');
        const clearedSelection = await playerA.page.evaluate(() => {
            const game = window.__project.game;
            return [
                game.topHud.pkMode,
                game.battle.lockedRemotePlayer,
                Boolean(game.targetRing?.root?.activeInHierarchy),
                game.battle.hero.target,
            ];
        });
        assert.deepEqual(clearedSelection, ['peace', null, false, -1]);

        await tapHudNode(playerA.page, 'PkModeButton'); // peace -> justice
        await tapHudNode(playerA.page, 'PkModeButton'); // justice -> all
        assert.equal(await playerA.page.evaluate(() => window.__project.game.battle.lockedRemotePlayer), null);
        await tapRemotePlayerOnScreen(playerA.page, uidB);

        // Wait for Player B's HP to drop from Player A's slashes!
        await playerB.page.waitForFunction(
            () => {
                const h = window.__project?.game?.battle?.hero;
                return h && h.hp < h.maxHp && h.hp > 0;
            },
            null,
            { timeout: 15000 }
        );
        await Promise.all([
            playerA.page.screenshot({
                path: path.join(outputDir, '03-all-mode-pk-slashing-390.png'),
            }),
            playerB.page.screenshot({
                path: path.join(outputDir, '04-peer-under-attack-1280.png'),
            }),
        ]);
        // Drift guard: while B moves away, A's swing must stay planted on both clients.
        await playerB.page.evaluate(() => {
            window.__project.game.keys.add(68); // hold D: walk away during PK
        });
        const driftSamples = await Promise.all([
            playerA.page.evaluate(async () => {
                const g = window.__project.game;
                const hero = g.battle.hero;
                const actor = g.actors.get(hero.id);
                const P = 1280 / 26;
                let worst = 0;
                const until = performance.now() + 1800;
                let prev = null;
                while (performance.now() < until) {
                    await new Promise(r => requestAnimationFrame(r));
                    if (hero.state !== 'attack') { prev = null; continue; }
                    const pos = { x: actor.root.position.x, y: actor.root.position.y };
                    worst = Math.max(worst, Math.hypot(pos.x - hero.x * P, pos.y - hero.y * P));
                    if (prev) worst = Math.max(worst, Math.hypot(pos.x - prev.x, pos.y - prev.y));
                    prev = pos;
                }
                return worst;
            }),
            playerB.page.evaluate(async uid => {
                const g = window.__project.game;
                let worst = 0;
                const until = performance.now() + 1800;
                let prev = null;
                while (performance.now() < until) {
                    await new Promise(r => requestAnimationFrame(r));
                    const v = g.fieldMultiplayer?.getRemoteView(uid);
                    const cur = v?.skeleton.getCurrent(0);
                    const attacking = cur && cur.animation.name === 'basic_attack_right' && cur.trackTime < cur.animationEnd;
                    if (!attacking) { prev = null; continue; }
                    if (prev) worst = Math.max(worst, Math.hypot(v.renderX - prev.x, v.renderY - prev.y));
                    prev = { x: v.renderX, y: v.renderY };
                }
                return worst;
            }, uidA),
        ]);
        await playerB.page.evaluate(() => window.__project.game.keys.delete(68));
        assert.ok(driftSamples[0] < 0.5, `Local attacker drifted ${driftSamples[0]}px during swing`);
        assert.ok(driftSamples[1] < 1e-6, `Remote attacker drifted ${driftSamples[1]} units during swing`);
        console.log('PASS 3/6: Auto-battle monster-only isolation & Peace->All immediate chase + slash PK verified (no drift during swings)');

        // 6. Verify the popup and reconcile equipment with the victim's authoritative death receipt.
        await playerB.page.waitForFunction(
            () =>
                window.__project?.game?.battle?.result === 'defeat' &&
                window.__project?.game?.deathRecovery?.root?.activeInHierarchy === true,
            null,
            { timeout: 40000 }
        );
        await playerB.page.screenshot({
            path: path.join(outputDir, '05-pk-defeat-recovery-popup-1280.png'),
        });
        await playerB.page.waitForFunction(() => Array.isArray(window.__deathDropIds));
        const { remaining, dropped } = await playerB.page.evaluate(() => ({
            remaining: window.__project.game.economy.ownedItems.map(item => item.id),
            dropped: window.__deathDropIds,
        }));
        assert.deepEqual([...remaining, ...dropped].sort(), gearBeforeDeath.sort());

        // Verify Player A automatically cleared target lock ring once Player B died
        const ringClearedOnA = await playerA.page.evaluate(
            () => !window.__project.game.targetRing?.root?.activeInHierarchy
        );
        assert.equal(ringClearedOnA, true, 'TargetLockRing must clear when defeated player dies');
        // Keep the corpse visible to both players while B stays on the death popup.
        await new Promise(r => setTimeout(r, 1800));
        const corpseState = await Promise.all([
            playerA.page.evaluate(uid => {
                const v = window.__project.game.fieldMultiplayer.getRemoteView(uid);
                return { exists: Boolean(v), visible: Boolean(v?.root.activeInHierarchy && v.rootOpacity.opacity > 0) };
            }, uidB),
            playerB.page.evaluate(() => {
                const g = window.__project.game;
                const hero = g.actors.get(g.battle.hero.id);
                return {
                    popup: g.deathRecovery.root.activeInHierarchy,
                    visible: hero.root.activeInHierarchy && hero.rootOpacity.opacity > 0,
                };
            }),
        ]);
        assert.equal(corpseState[0].exists, true, 'Dead player stays in room while on popup');
        assert.equal(corpseState[0].visible, true, 'Peer sees the corpse while the defeated player stays in the field');
        assert.equal(corpseState[1].popup, true);
        assert.equal(corpseState[1].visible, true, 'The defeated player sees the corpse behind the popup');
        await playerA.page.screenshot({ path: path.join(outputDir, '07-corpse-visible-peer-390.png') });
        await playerB.page.screenshot({ path: path.join(outputDir, '08-corpse-visible-popup-1280.png') });
        console.log('PASS 4/6: PK defeat popup, lock ring clear and corpse visibility on both clients verified');

        // Player B taps "免费回城" -> returns safely to Mengzhong Town
        await tapHudNode(playerB.page, 'DeathReturnToTown');
        await playerB.page.waitForFunction(
            () => window.__demoReady && window.__project?.game?.map?.id === 'mengzhong',
            null,
            { timeout: 30000 }
        );

        await playerA.page.waitForFunction(
            uid => !window.__project.game.fieldMultiplayer.getRemoteView(uid),
            uidB,
            { timeout: 10000 }
        );

        // 7. Compact 320x693 viewport verification + page reload persistence in multiplayer map
        const preReloadA = await playerA.page.evaluate(async () => {
            const g = window.__project.game;
            g.cloudSession.updateLocation('multi:squareForest', g.battle.hero.x, g.battle.hero.y, true);
            const flushed = await g.cloudSession.flushNow('manual');
            return {
                flushed,
                result: g.battle.result,
                hp: g.battle.hero.hp,
                savedMapId: g.cloudSession.savedMapId,
                pendingDefeat: g.economy.pendingDefeat,
            };
        });
        assert.equal(preReloadA.result, 'playing', 'Player A must still be alive before reload: ' + JSON.stringify(preReloadA));
        await playerA.page.setViewportSize({ width: 320, height: 693 });
        await new Promise(r => setTimeout(r, 300));
        await playerA.page.reload();
        await waitGameReady(playerA.page);
        const reloadedStateA = await playerA.page.evaluate(() => ({
            mapId: window.__project.game.map.id,
            isMulti: window.__project.game.isMultiplayerField,
            pkMode: window.__project.game.topHud.pkMode,
        }));
        assert.equal(reloadedStateA.mapId, 'squareForest');
        assert.equal(reloadedStateA.isMulti, true, 'Reloading in multiplayer map must preserve multiplayer mode');
        assert.equal(reloadedStateA.pkMode, 'all');
        await playerA.page.screenshot({
            path: path.join(outputDir, '06-multiplayer-reload-persisted-320.png'),
        });
        console.log('PASS 5/6: 320x693 compact viewport & multiplayer map reload persistence verified');

        // 8. Check the wallet against the server's receipt for the targeted sheep.
        const goldBeforeKill = await playerA.page.evaluate(() => {
            const g = window.__project.game;
            const hx = g.battle.hero.x;
            const hy = g.battle.hero.y;
            const livingSheep = g.battle.units.filter(u => u.kind === 'sheep' && u.hp > 0);
            if (!livingSheep.length) throw new Error('Expected a living shared sheep in squareForest');
            const sheep = livingSheep.sort(
                (a, b) => Math.hypot(a.x - hx, a.y - hy) - Math.hypot(b.x - hx, b.y - hy)
            )[0];
            const unsubscribe = g.cloudSession.subscribeFieldEvents(event => {
                if (event.type === 'monster.death' && event.monsterId === sheep.id && event.reward) {
                    window.__sheepGold = event.reward.gold;
                    unsubscribe();
                }
            });
            g.battle.lockTarget(sheep);
            return g.economy.wallet.gold;
        });
        await playerA.page.waitForFunction(
            prevGold => window.__sheepGold > 0 && window.__project.game.economy.wallet.gold > prevGold,
            goldBeforeKill,
            { timeout: 25000 }
        );
        const goldAfterKill = await playerA.page.evaluate(
            () => window.__project.game.economy.wallet.gold
        );
        const gainedGold = goldAfterKill - goldBeforeKill;
        assert.equal(gainedGold, await playerA.page.evaluate(() => window.__sheepGold));
        console.log(`PASS 6/6: Shared sheep reward matches wallet (${goldBeforeKill} -> ${goldAfterKill})`);

        assert.deepEqual(
            consoleErrors,
            [],
            'Unexpected browser errors: ' + JSON.stringify(consoleErrors)
        );
    } finally {
        try {
            const [testAuths] = await pool.query(
                `SELECT user_id FROM game_user_auth WHERE openid IN (?, ?)`,
                [`tap_openid_mp_a_${runTag}`, `tap_openid_mp_b_${runTag}`]
            );
            const uids = testAuths.map(r => Number(r.user_id)).filter(Boolean);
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
    console.error('MULTIPLAYER PK BROWSER TEST FAILED:', err);
    process.exit(1);
});
