const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

const projectRoot = path.resolve(__dirname, '..');
const serverRoot = path.resolve(projectRoot, '../server');
const mysql2 = require(path.join(serverRoot, 'node_modules/mysql2/promise'));
const outputDir = path.join(projectRoot, 'outputs/town-multiplayer-20261207');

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
            // Wait for server boot.
        }
        await new Promise(r => setTimeout(r, 250));
    }
    throw new Error('Timed out waiting for ' + url);
}

const waitGameReady = page =>
    page.waitForFunction(
        () =>
            window.__demoReady &&
            window.__project?.game?.economy &&
            window.__project?.game?.cloudSession &&
            window.__project?.game?.townRemotePlayers,
        null,
        { timeout: 60000 }
    );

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

    const backendProc = spawn(process.execPath, [tsxCli, path.join(serverRoot, 'src/index.ts')], {
        cwd: serverRoot,
        env: {
            ...process.env,
            NODE_ENV: 'development',
            HOST: '127.0.0.1',
            PORT: String(apiPort),
            ALLOW_MOCK_TAP_AUTH: 'true',
            ALLOW_DEV_LOGIN: 'true',
            VERSION_POLL_INTERVAL_MS: '1500',
        },
        windowsHide: true,
    });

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
    const consoleErrors = [];
    const createdUserIds = [];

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

        async function createPlayer(code, nickname, width, height) {
            const ctx = await browser.newContext({
                viewport: { width, height },
                deviceScaleFactor: 2,
                hasTouch: width < 600,
            });
            await ctx.addInitScript(
                ({ c, n }) => {
                    window.tap = {
                        login(opts) {
                            const res = { code: c };
                            setTimeout(() => opts?.success?.(res), 15);
                            return Promise.resolve(res);
                        },
                        getUserInfo(opts) {
                            const res = { userInfo: { nickName: n, avatarUrl: '' } };
                            setTimeout(() => opts?.success?.(res), 15);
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
                { c: code, n: nickname }
            );
            const page = await ctx.newPage();
            page.on('pageerror', err => consoleErrors.push(`[${nickname}] pageerror: ${err.message}`));
            page.on('console', msg => {
                if (msg.type() === 'error') {
                    const txt = msg.text();
                    if (!txt.includes('ERR_CONNECTION_REFUSED') && !txt.includes('WebSocket connection')) {
                        consoleErrors.push(`[${nickname}] console.error: ${txt}`);
                    }
                }
            });
            await page.goto(`${webOrigin}/`);
            await waitGameReady(page);
            const info = await page.evaluate(async () => {
                const g = window.__project.game;
                const s = g.cloudSession;
                await s.syncTapProfile().catch(() => {});
                return {
                    userId: s.userId,
                    nickname: s.nickname,
                    mapId: g.map.id,
                };
            });
            createdUserIds.push(info.userId);
            return { ctx, page, ...info };
        }

        // 1. Launch Player A (390x844 mobile), Player B (1280x720 desktop), and Player C (320x693 compact mobile) in mengzhong
        // All three enter at default spawn (0, -1.6) — they must NEVER stack on top of each other!
        const playerA = await createPlayer(`mock_tap_town_a_${runTag}`, '青龙战神', 390, 844);
        const playerB = await createPlayer(`mock_tap_town_b_${runTag}`, '白虎剑侠', 1280, 720);
        const playerC = await createPlayer(`mock_tap_town_c_${runTag}`, '朱雀豪杰', 320, 693);

        assert.equal(playerA.mapId, 'mengzhong');
        assert.equal(playerB.mapId, 'mengzhong');
        assert.equal(playerC.mapId, 'mengzhong');
        console.log(
            'Player A:',
            playerA.userId,
            playerA.nickname,
            'Player B:',
            playerB.userId,
            playerB.nickname,
            'Player C:',
            playerC.userId,
            playerC.nickname
        );

        // Wait for all 3 players to see the other 2 peers in town
        for (const [viewer, peer1, peer2] of [
            [playerA, playerB, playerC],
            [playerB, playerA, playerC],
            [playerC, playerA, playerB],
        ]) {
            await viewer.page.waitForFunction(
                ({ id1, nick1, id2, nick2 }) => {
                    const list = window.__project.game.townRemotePlayers.getSnapshotList();
                    return (
                        list.some(p => p.userId === id1 && p.label.includes(nick1)) &&
                        list.some(p => p.userId === id2 && p.label.includes(nick2))
                    );
                },
                {
                    id1: peer1.userId,
                    nick1: peer1.nickname,
                    id2: peer2.userId,
                    nick2: peer2.nickname,
                },
                { timeout: 15000 }
            );
        }

        // Wait briefly for initial relocation & render frames to settle
        await Promise.all([
            playerA.page.waitForTimeout(250),
            playerB.page.waitForTimeout(250),
            playerC.page.waitForTimeout(250),
        ]);

        // Verify non-overlapping entry positions across all 3 clients without any manual move!
        const readPositions = page =>
            page.evaluate(() => ({
                hero: {
                    x: window.__project.game.battle.hero.x,
                    y: window.__project.game.battle.hero.y,
                },
                remotes: window.__project.game.townRemotePlayers.getSnapshotList(),
            }));
        const [posA, posB, posC] = await Promise.all([
            readPositions(playerA.page),
            readPositions(playerB.page),
            readPositions(playerC.page),
        ]);
        const gapAB = Math.hypot(posA.hero.x - posB.hero.x, posA.hero.y - posB.hero.y);
        const gapAC = Math.hypot(posA.hero.x - posC.hero.x, posA.hero.y - posC.hero.y);
        const gapBC = Math.hypot(posB.hero.x - posC.hero.x, posB.hero.y - posC.hero.y);
        console.log('Entry positions:', {
            A: posA.hero,
            B: posB.hero,
            C: posC.hero,
            gaps: { gapAB: +gapAB.toFixed(3), gapAC: +gapAC.toFixed(3), gapBC: +gapBC.toFixed(3) },
        });
        assert.ok(gapAB >= 1.3, `Players A and B stacked on entry! gapAB=${gapAB}`);
        assert.ok(gapAC >= 1.3, `Players A and C stacked on entry! gapAC=${gapAC}`);
        assert.ok(gapBC >= 1.3, `Players B and C stacked on entry! gapBC=${gapBC}`);

        // Verify remote views on Player A's screen match Player B and C's separated positions
        const bOnA = posA.remotes.find(p => p.userId === playerB.userId);
        const cOnA = posA.remotes.find(p => p.userId === playerC.userId);
        assert.ok(Math.hypot(bOnA.x - posB.hero.x, bOnA.y - posB.hero.y) < 0.15);
        assert.ok(Math.hypot(cOnA.x - posC.hero.x, cOnA.y - posC.hero.y) < 0.15);

        await playerA.page.screenshot({ path: path.join(outputDir, 'entry-non-overlap-390.png') });
        await playerB.page.screenshot({ path: path.join(outputDir, 'entry-non-overlap-1280.png') });
        await playerC.page.screenshot({ path: path.join(outputDir, 'entry-non-overlap-320.png') });

        // Verify remote player's bottom shadow matches local hero's shadow identically
        const shadowCompare = await playerA.page.evaluate(remoteId => {
            const g = window.__project.game;
            const localHeroRoot = g.actors.get(0).root;
            const remoteRoot = g.objects.children.find(n => n.name === `remote-player-${remoteId}`);
            const readShadow = root => {
                const s = root.getChildByName('Shadow');
                const ui = s.getComponent('cc.UITransform');
                const op = s.getComponent('cc.UIOpacity');
                const sp = s.getComponent('cc.Sprite');
                return {
                    x: s.position.x,
                    y: s.position.y,
                    width: ui.width,
                    height: ui.height,
                    opacity: op.opacity,
                    sizeMode: sp.sizeMode,
                    frameUuid: sp.spriteFrame?._uuid || '',
                };
            };
            return {
                local: readShadow(localHeroRoot),
                remote: readShadow(remoteRoot),
            };
        }, playerB.userId);
        assert.deepEqual(shadowCompare.remote, shadowCompare.local);
        console.log('PASS 1/5: 3-player non-overlapping entry spawn, mutual visibility & shadow geometry verified');

        // 2. Player collision volume test:
        // Player B tries to navigate directly onto stationary Player A's exact coordinates -> blocked by collision body, A stays unmoved!
        await playerB.page.evaluate(target => {
            window.__project.game.battle.navigateTo(target);
        }, posA.hero);
        await playerB.page.waitForFunction(
            () =>
                window.__project.game.battle.navigationPath.length === 0 &&
                window.__project.game.battle.hero.state === 'idle',
            null,
            { timeout: 10000 }
        );
        await playerA.page.waitForTimeout(250);
        await playerB.page.waitForTimeout(250);

        const [afterCollideA, afterCollideB] = await Promise.all([
            readPositions(playerA.page),
            readPositions(playerB.page),
        ]);
        const collideGap = Math.hypot(
            afterCollideA.hero.x - afterCollideB.hero.x,
            afterCollideA.hero.y - afterCollideB.hero.y
        );
        assert.ok(
            collideGap >= 1.07 && collideGap < 1.32,
            `Player B should stop right outside Player A's collision body (~1.08), got ${collideGap}`
        );
        assert.ok(
            Math.hypot(afterCollideA.hero.x - posA.hero.x, afterCollideA.hero.y - posA.hero.y) < 0.01,
            'Stationary Player A must not be displaced when Player B walks into them'
        );

        // Now Player B navigates to an open point (0, -3.8) across the plaza, detouring cleanly without overlapping A or C
        await playerB.page.evaluate(() => {
            window.__project.game.battle.navigateTo({ x: 2.8, y: -3.2 });
        });
        await playerA.page.waitForFunction(
            targetId => {
                const remote = window.__project.game.townRemotePlayers
                    .getSnapshotList()
                    .find(p => p.userId === targetId);
                return remote && Math.hypot(remote.x - 2.8, remote.y - -3.2) < 0.6 && !remote.moving;
            },
            playerB.userId,
            { timeout: 15000 }
        );
        await playerA.page.waitForTimeout(300);
        await playerB.page.waitForTimeout(300);

        await playerA.page.screenshot({ path: path.join(outputDir, 'playerA-390-two-players.png') });
        await playerB.page.screenshot({ path: path.join(outputDir, 'playerB-1280-two-players.png') });
        console.log('PASS 2/5: Player-to-player collision blocking, stationary stability & detour movement sync verified');

        // 3. Change Player A's outfit & weapon and verify Player B sees the real appearance update
        const chosen = await playerA.page.evaluate(async () => {
            const g = window.__project.game;
            const nextOutfit = g.outfits.find(o => o.id !== g.outfitId)?.id || g.outfitId;
            const nextWeapon = g.weapons.find(w => w.id !== g.weaponId)?.id || g.weaponId;
            await g.setOutfit(nextOutfit, false);
            await g.setWeapon(nextWeapon, false);
            return { nextOutfit, nextWeapon };
        });
        await playerB.page.waitForFunction(
            ({ targetId, outfitId, weaponId }) => {
                const remote = window.__project.game.townRemotePlayers
                    .getSnapshotList()
                    .find(p => p.userId === targetId);
                return remote && remote.outfitId === outfitId && remote.weaponId === weaponId;
            },
            { targetId: playerA.userId, outfitId: chosen.nextOutfit, weaponId: chosen.nextWeapon },
            { timeout: 15000 }
        );
        await playerB.page.waitForTimeout(300);
        await playerB.page.screenshot({ path: path.join(outputDir, 'playerB-1280-after-outfit-sync.png') });
        console.log('PASS 3/4: Live outfit & weapon appearance sync verified:', chosen);

        // 4. Close Player A and Player C -> Player B sees remote count return cleanly to 0
        await playerA.ctx.close();
        await playerC.ctx.close();
        await playerB.page.waitForFunction(
            () => window.__project.game.townRemotePlayers.count === 0,
            null,
            { timeout: 15000 }
        );
        await playerB.ctx.close();
        console.log('PASS 4/5: Disconnect cleanup verified (remote count returned to 0)');

        assert.equal(consoleErrors.length, 0, 'Unexpected browser errors:\n' + consoleErrors.join('\n'));
        console.log('ALL TOWN MULTIPLAYER BROWSER TESTS PASSED');
    } finally {
        if (browser) await browser.close().catch(() => {});
        backendProc.kill();
        webProc.kill();
        if (createdUserIds.length > 0) {
            const placeholders = createdUserIds.map(() => '?').join(',');
            await pool
                .query(`DELETE FROM game_role_save_history WHERE user_id IN (${placeholders})`, createdUserIds)
                .catch(() => {});
            await pool
                .query(`DELETE FROM game_role WHERE user_id IN (${placeholders})`, createdUserIds)
                .catch(() => {});
            await pool
                .query(`DELETE FROM game_user_auth WHERE user_id IN (${placeholders})`, createdUserIds)
                .catch(() => {});
            await pool
                .query(`DELETE FROM game_user WHERE id IN (${placeholders})`, createdUserIds)
                .catch(() => {});
        }
        await pool.end().catch(() => {});
    }
}

main().catch(err => {
    console.error('TOWN MULTIPLAYER BROWSER TEST FAILED:', err);
    process.exit(1);
});
