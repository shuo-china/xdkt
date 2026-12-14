// Authoritative Solo Field & Production Hardening E2E Test (390x844 Chrome)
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
const outputDir = path.join(projectRoot, 'outputs/authoritative-solo-20261207');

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
            if ((await fetch(url)).ok) return;
        } catch {
            // Wait for boot.
        }
        await new Promise(r => setTimeout(r, 250));
    }
    throw new Error('Timed out waiting for ' + url);
}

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
            window.__project?.game?.world
                ?.getComponentsInChildren('cc.UITransform')
                .some(t => t.node.name === name && t.node.activeInHierarchy),
        nodeName,
        { timeout: 15000 }
    );
    const [x, y] = await page.evaluate(async name => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const g = window.__project.game;
        const t = g.world
            .getComponentsInChildren('cc.UITransform')
            .find(item => item.node.name === name && item.node.activeInHierarchy);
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

    const runTag = Date.now();
    const devAccount = `solo_auth_${runTag}`;
    const consoleErrors = [];
    let browser = null;

    try {
        const webOrigin = await new Promise((resolve, reject) => {
            webProc.once('error', reject);
            webProc.once('exit', code => reject(new Error('serve.cjs exited early: ' + code)));
            webProc.stdout.once('data', line =>
                resolve(new URL(line.toString().trim().split(' ').at(-1)).origin)
            );
        });
        await waitForHttpHealth(`http://127.0.0.1:${apiPort}/api/v1/health`);
        await pool.execute(
            `UPDATE game_version SET latest_version = '1.0.0', min_version = '1.0.0', maintenance_status = 0`
        );
        await fetch(`http://127.0.0.1:${apiPort}/api/v1/internal/refresh-version`, { method: 'POST' });

        // 1. Gateway reverse proxy blocks /api/v1/internal/* from public web origin
        const blockedInternal = await fetch(`${webOrigin}/api/v1/internal/refresh-version`, {
            method: 'POST',
        });
        assert.equal(blockedInternal.status, 403, 'Gateway must block /api/v1/internal/*');
        console.log('PASS 1/5: Gateway blocks /api/v1/internal/* with HTTP 403');

        browser = await chromium.launch({
            channel: 'chrome',
            headless: true,
            args: ['--no-proxy-server', '--enable-unsafe-swiftshader'],
        });
        const ctx = await browser.newContext({
            viewport: { width: 390, height: 844 },
            deviceScaleFactor: 2,
            hasTouch: true,
        });
        const page = await ctx.newPage();
        page.on('pageerror', err => consoleErrors.push(`pageerror: ${err.message}`));
        page.on('console', msg => {
            const txt = msg.text();
            if (
                msg.type() === 'error' &&
                !/ERR_CONNECTION_REFUSED|WebSocket connection|400|403|409|426/.test(txt)
            ) {
                consoleErrors.push(`console.error: ${txt}`);
            }
        });

        // 2. Navigate with malicious URL params (?map=scorchingCanyon&test=1&online=1) -> must stay in mengzhong & hide debug DOM
        await page.goto(
            `${webOrigin}/?devAccount=${encodeURIComponent(devAccount)}&map=scorchingCanyon&test=1&online=1`
        );
        await page.waitForFunction(() => window.__demoReady || window.__roleNamePending, null, {
            timeout: 60000,
        });
        if (await page.evaluate(() => !!window.__roleNamePending)) {
            await tapHudNode(page, 'RoleNamePreviewInput');
            await page.keyboard.insertText(('S' + runTag.toString(36)).slice(0, 10));
            await page.keyboard.press('Enter');
        }
        await page.waitForFunction(
            () =>
                window.__demoReady &&
                window.__project?.game?.economy &&
                window.__project?.game?.cloudSession?.chatConnected,
            null,
            { timeout: 60000 }
        );

        const bootAudit = await page.evaluate(() => {
            const g = window.__project.game;
            const rawEnvelope = JSON.parse(g.cloudSession.store.currentRaw);
            const econSave = JSON.parse(rawEnvelope.records['project.economy.v1']);
            return {
                mapId: g.map.id,
                debugDomExists: Boolean(document.getElementById('project-debug')),
                mapSelectDomExists: Boolean(document.getElementById('project-map-selection')),
                isAuthoritative: g.economy.isServerAuthoritative,
                seedsMasked:
                    econSave.rng === 1 &&
                    econSave.enhancementRng === undefined &&
                    econSave.weaponLuckRng === undefined &&
                    econSave.dropBonusRng === undefined &&
                    econSave.weaponAffixRng === undefined,
            };
        });
        assert.equal(bootAudit.mapId, 'mengzhong', 'URL ?map=scorchingCanyon bypass must be blocked');
        assert.equal(bootAudit.debugDomExists, false, '#project-debug cheat DOM must not exist');
        assert.equal(bootAudit.mapSelectDomExists, false, '#project-map-selection DOM must not exist');
        assert.equal(bootAudit.isAuthoritative, true);
        assert.equal(bootAudit.seedsMasked, true, 'All 5 RNG seeds must be masked to 0 on client');
        console.log(
            'PASS 2/5: URL ?map= & ?test=1 bypass blocked, debug cheat DOM stripped, and RNG seeds masked'
        );

        // 3. Settings -> Live MySQL Announcement + UI Gift Code redemption via /api/v1/role/action
        await page.evaluate(() => window.__project.game.openSoundSettings());
        await page.waitForFunction(() => window.__project?.game?.soundSettings?.root?.activeInHierarchy);
        await tapHudNode(page, 'GameAnnouncementEntry');
        await page.waitForFunction(
            () => window.__project?.game?.soundSettings?.announcement?.root?.activeInHierarchy
        );
        await page.screenshot({ path: path.join(outputDir, '01-live-announcement-390.png') });

        // Close announcement back to settings, open GiftCodeEntry, redeem xdkt666
        await page.evaluate(() => window.__project.game.soundSettings.back());
        await tapHudNode(page, 'GiftCodeEntry');
        await page.waitForFunction(
            () => window.__project?.game?.soundSettings?.giftPage?.activeInHierarchy
        );
        await page.evaluate(() => {
            window.__project.game.soundSettings.giftInput.string = 'xdkt666';
        });
        await tapHudNode(page, 'GiftCodeSubmit');
        await page.waitForFunction(() => window.__project.game.economy.wallet.gold >= 1000, null, {
            timeout: 10000,
        });
        await page.evaluate(() => window.__project.game.soundSettings.close());

        // Also test buy_random_scrolls + upgrade_stone via authoritative UI/EconomyStore methods
        await page.evaluate(async () => {
            const g = window.__project.game;
            await g.economy.performOnlineAction('buy_random_scrolls', { quantity: 3 });
            await g.economy.performOnlineAction('upgrade_stone', {});
        });
        const afterTownActions = await page.evaluate(() => ({
            gold: window.__project.game.economy.wallet.gold,
            yuanbao: window.__project.game.economy.wallet.yuanbao,
            scrolls: window.__project.game.economy.randomScrolls,
            stoneLevel: window.__project.game.economy.stone,
        }));
        assert.equal(afterTownActions.scrolls, 3);
        assert.equal(afterTownActions.stoneLevel, 2);

        // Attempt forged save.push from browser to overwrite gold or mapId -> must be rejected (400/403)
        const tamperResults = await page.evaluate(async () => {
            const g = window.__project.game;
            const s = g.cloudSession;
            const forged = JSON.parse(s.store.currentRaw);
            const forgedEcon = JSON.parse(forged.records['project.economy.v1']);
            forgedEcon.gold = 9999999;
            forged.records['project.economy.v1'] = JSON.stringify(forgedEcon);
            const resGold = await fetch(`${s.serverOrigin}/api/v1/role/save`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${s.token}`,
                    'X-Client-Version': s.clientVersion,
                },
                body: JSON.stringify({
                    baseRevision: s.saveRevision,
                    savePayload: JSON.stringify(forged),
                    mapId: 'mengzhong',
                    posX: 0,
                    posY: 0,
                    reason: 'forged',
                }),
            });
            const resMap = await fetch(`${s.serverOrigin}/api/v1/role/save`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${s.token}`,
                    'X-Client-Version': s.clientVersion,
                },
                body: JSON.stringify({
                    baseRevision: s.saveRevision,
                    savePayload: s.store.currentRaw,
                    mapId: 'scorchingCanyon',
                    posX: 0,
                    posY: 0,
                    reason: 'forged_map',
                }),
            });
            return { goldStatus: resGold.status, mapStatus: resMap.status };
        });
        assert.ok(
            tamperResults.goldStatus === 400 || tamperResults.goldStatus === 403,
            `Forged gold save.push must be rejected, got ${tamperResults.goldStatus}`
        );
        assert.equal(
            tamperResults.mapStatus,
            403,
            'Forged mapId override in save.push must be rejected with HTTP 403'
        );
        console.log(
            'PASS 3/5: Live DB announcement, gift code UI, scroll purchase, bloodstone upgrade & 403 save-tamper rejection verified'
        );

        // 4. Travel to Solo Field (squareForest) via World Map UI -> verify isServerField=true & isMultiplayerField=false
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
        await tapHudNode(page, 'WorldMapTravelConfirm');
        await page.waitForFunction(
            () =>
                window.__demoReady &&
                window.__project?.game?.map?.id === 'squareForest' &&
                window.__project?.game?.isServerField === true &&
                window.__project?.game?.isMultiplayerField === false,
            null,
            { timeout: 45000 }
        );

        // Wait for solo monsters from server snapshot
        await page.waitForFunction(
            () =>
                window.__project?.game?.battle?.units?.some(u => u.kind !== 'hero' && u.hp > 0),
            null,
            { timeout: 10000 }
        );

        // Test authoritative Random Teleport Scroll in Solo Field
        const scrollsBeforeUse = await page.evaluate(() => window.__project.game.economy.randomScrolls);
        await page.waitForFunction(() => window.__project.game.canUseFieldControls(), null, { timeout: 10000 });
        const scrollError = await page.evaluate(async () => {
            try {
                await window.__project.game.useRandomScroll();
                return null;
            } catch (error) {
                return String(error && error.message ? error.message : error);
            }
        });
        assert.equal(scrollError, null, 'Random scroll use failed: ' + scrollError);
        await page.waitForFunction(
            prev =>
                !window.__project.game.randomTeleportPending &&
                window.__project.game.economy.randomScrolls === prev - 1,
            scrollsBeforeUse,
            { timeout: 10000 }
        );
        console.log('PASS 4/5: Solo field server room entry & authoritative random teleport scroll verified');

        // 5. Lock onto nearest living Lv.1 sheep in Solo Field and verify server-settled kill (gold + EXP + DB sync)
        const beforeKill = await page.evaluate(() => {
            const g = window.__project.game;
            const hx = g.battle.hero.x;
            const hy = g.battle.hero.y;
            const livingSheep = g.battle.units.filter(u => u.kind === 'sheep' && u.hp > 0);
            if (!livingSheep.length) throw new Error('Expected living solo sheep in squareForest');
            const target = livingSheep.sort(
                (a, b) => Math.hypot(a.x - hx, a.y - hy) - Math.hypot(b.x - hx, b.y - hy)
            )[0];
            g.battle.lockTarget(target);
            return {
                gold: g.economy.wallet.gold,
                exp: g.economy.totalExperience,
                userId: g.cloudSession.userId,
            };
        });

        await page.waitForFunction(
            prevGold => window.__project?.game?.economy?.wallet?.gold > prevGold,
            beforeKill.gold,
            { timeout: 30000 }
        );
        await page.screenshot({ path: path.join(outputDir, '02-solo-server-kill-settled-390.png') });

        const afterKill = await page.evaluate(() => ({
            gold: window.__project.game.economy.wallet.gold,
            exp: window.__project.game.economy.totalExperience,
            level: window.__project.game.battle.progression.level,
        }));
        assert.ok(afterKill.gold > beforeKill.gold, 'Solo monster kill must award server-settled gold');
        assert.ok(
            afterKill.exp > beforeKill.exp || afterKill.level > 1,
            'Solo monster kill must award server-settled EXP'
        );

        const [dbRows] = await pool.query(
            `SELECT gold, map_id FROM game_role WHERE user_id = ?`,
            [beforeKill.userId]
        );
        assert.equal(Number(dbRows[0].gold), afterKill.gold, 'MySQL game_role.gold must match HUD gold');
        assert.equal(dbRows[0].map_id, 'squareForest', 'MySQL game_role.map_id must be solo squareForest');
        console.log(
            `PASS 5/5: Solo field server combat settled (${beforeKill.gold} -> ${afterKill.gold} gold) & persisted in MySQL`
        );

        assert.deepEqual(
            consoleErrors,
            [],
            'Unexpected browser errors: ' + JSON.stringify(consoleErrors)
        );
    } finally {
        try {
            const [auths] = await pool.query(
                `SELECT user_id FROM game_user_auth WHERE openid = ?`,
                [`dev_${devAccount}`]
            );
            const uids = auths.map(r => Number(r.user_id)).filter(Boolean);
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
    console.error('AUTHORITATIVE SOLO BROWSER TEST FAILED:', err);
    process.exit(1);
});
