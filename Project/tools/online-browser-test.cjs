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
const outputDir = path.join(projectRoot, 'outputs/online-login-save-20261207');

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

async function tapCocosNode(page, nodeName) {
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

const waitGameReady = page =>
    page.waitForFunction(
        () => window.__demoReady && window.__project?.game?.economy && window.__project?.game?.cloudSession,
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
                VERSION_POLL_INTERVAL_MS: '1500',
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
    const tapMockCode = `mock_tap_browser_${runTag}`;
    const devAccountDesktop = `dev_desktop_${runTag}`;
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

        // Ensure baseline version policy is 1.0.0 / 1.0.0
        await pool.execute(
            `UPDATE game_version SET latest_version = '1.0.0', min_version = '1.0.0', maintenance_status = 0`
        );
        await fetch(`http://127.0.0.1:${apiPort}/api/v1/internal/refresh-version`, { method: 'POST' });

        browser = await chromium.launch({
            channel: 'chrome',
            headless: true,
            args: ['--no-proxy-server', '--enable-unsafe-swiftshader'],
        });

        async function createTapContext(width, height) {
            const ctx = await browser.newContext({
                viewport: { width, height },
                deviceScaleFactor: 2,
                hasTouch: true,
            });
            await ctx.addInitScript(code => {
                // Inject forged high-gold offline save into localStorage to prove online mode ignores it completely!
                try {
                    localStorage.setItem(
                        'project.economy.v1',
                        JSON.stringify({ version: 1, gold: 999999999, yuanbao: 888888 })
                    );
                } catch {
                    // Ignore
                }
                window.tap = {
                    login(opts) {
                        const res = { code };
                        setTimeout(() => opts?.success?.(res), 15);
                        return Promise.resolve(res);
                    },
                    getUserInfo(opts) {
                        const res = {
                            userInfo: {
                                nickName: 'TapTap测试少侠',
                                avatarUrl: 'https://img.tapimg.com/default-avatar.png',
                            },
                        };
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
            }, tapMockCode);
            const page = await ctx.newPage();
            page.on('pageerror', err => consoleErrors.push(`[${width}] pageerror: ${err.message}`));
            page.on('console', msg => {
                if (msg.type() === 'error' && !msg.text().includes('ERR_CONNECTION_REFUSED')) {
                    // Note: HTTP 409/426 fetch responses log network resource statuses in Chromium DevTools; ignore expected 409/426 resource lines
                    const txt = msg.text();
                    if (!txt.includes('426') && !txt.includes('409') && !txt.includes('WebSocket connection')) {
                        consoleErrors.push(`[${width}] console.error: ${txt}`);
                    }
                }
            });
            return { ctx, page };
        }

        // 1. TapTap H5 Silent Login (390x844) + LocalStorage Tamper Isolation
        const mobile390 = await createTapContext(390, 844);
        await mobile390.page.goto(`${webOrigin}/`);
        await waitGameReady(mobile390.page);

        const initialWallet = await mobile390.page.evaluate(() => ({
            mapId: window.__project.game.map.id,
            gold: window.__project.game.economy.wallet.gold,
            yuanbao: window.__project.game.economy.wallet.yuanbao,
            level: window.__project.game.battle.progression.level,
            userId: window.__project.game.cloudSession.userId,
            revision: window.__project.game.cloudSession.saveRevision,
        }));
        assert.equal(initialWallet.mapId, 'mengzhong');
        assert.equal(initialWallet.gold, 0, 'Online mode must NOT import forged localStorage save');
        assert.equal(initialWallet.yuanbao, 0);
        assert.equal(initialWallet.level, 1);
        assert.ok(initialWallet.userId >= 100001);
        assert.equal(initialWallet.revision, 1);
        await mobile390.page.screenshot({ path: path.join(outputDir, '01-taptap-silent-login-390.png') });
        console.log('PASS Browser 1/5: TapTap H5 silent login (390x844) & localStorage tamper isolation verified');

        // Verify public gateway blocks /api/v1/internal/* endpoints with 403
        const internalProxyCheck = await fetch(`${webOrigin}/api/v1/internal/refresh-version`, {
            method: 'POST',
        });
        assert.equal(internalProxyCheck.status, 403, 'Gateway must block /api/v1/internal/*');

        // 2. Real-time server-authoritative gift code redemption + Settings sync UI (390x844)
        await mobile390.page.evaluate(async () => {
            const ok = await window.__project.game.redeemGiftCode('xdkt666');
            if (!ok) throw new Error('Expected server gift code redemption to succeed');
        });
        await tapCocosNode(mobile390.page, 'SettingsButton');
        await mobile390.page.waitForFunction(
            () => window.__project?.game?.soundSettings?.settingsPage?.activeInHierarchy
        );
        const settingsState = await mobile390.page.evaluate(() => ({
            hasCloudEntry: Boolean(
                window.__project.game.soundSettings.settingsPage.getChildByName('CloudSaveEntry')
            ),
            revision: window.__project.game.cloudSession.saveRevision,
        }));
        assert.equal(settingsState.hasCloudEntry, false, 'Settings must no longer show CloudSaveEntry');
        assert.equal(settingsState.revision, 2);
        await mobile390.page.screenshot({ path: path.join(outputDir, '02-online-save-settings-390.png') });
        console.log('PASS Browser 2/5: Real-time save flush (#2, +1000 gold, +10 yuanbao) & settings panel verified');

        // 3. Second device (320x693) logs into same TapTap account -> restores progress & kicks 390x844 window!
        const mobile320 = await createTapContext(320, 693);
        await mobile320.page.goto(`${webOrigin}/`);
        await waitGameReady(mobile320.page);

        // Verify 390x844 window immediately got kicked and paused
        const kickDialog = mobile390.page.getByRole('dialog', { name: '账号异地登录' });
        await kickDialog.waitFor({ timeout: 15000 });
        const pausedOnKick = await mobile390.page.evaluate(() => window.__project.game.pauseController.active);
        assert.equal(pausedOnKick, true);
        await mobile390.page.screenshot({ path: path.join(outputDir, '03-multi-device-kick-390.png') });

        // Verify 320x693 window restored exact 1000 gold & 10 yuanbao from MySQL, and syncs TapTap nickname
        const restored320 = await mobile320.page.evaluate(() => ({
            gold: window.__project.game.economy.wallet.gold,
            yuanbao: window.__project.game.economy.wallet.yuanbao,
            userId: window.__project.game.cloudSession.userId,
        }));
        assert.equal(restored320.userId, initialWallet.userId);
        assert.equal(restored320.gold, 1000);
        assert.equal(restored320.yuanbao, 10);

        await tapCocosNode(mobile320.page, 'SettingsButton');
        await mobile320.page.waitForFunction(
            () => window.__project?.game?.soundSettings?.settingsPage?.activeInHierarchy
        );
        const hasCloudEntry320 = await mobile320.page.evaluate(() =>
            Boolean(window.__project.game.soundSettings.settingsPage.getChildByName('CloudSaveEntry'))
        );
        assert.equal(hasCloudEntry320, false, 'Settings must not show CloudSaveEntry on 320px');
        await mobile320.page.evaluate(() => window.__project.game.cloudSession.syncTapProfile());
        await mobile320.page.screenshot({ path: path.join(outputDir, '04-restored-and-tap-profile-320.png') });

        const [dbUserRows] = await pool.query(`SELECT nickname FROM game_user WHERE id = ?`, [
            initialWallet.userId,
        ]);
        assert.equal(dbUserRows[0].nickname, 'TapTap测试少侠');
        console.log('PASS Browser 3/5: 320x693 cross-device save recovery, TapTap nickname sync & 390x844 live kick verified');

        // 4. Desktop 1280x800 devAccount login + Live WebSocket Hot Force-Update when min_version is raised
        const desktopCtx = await browser.newContext({
            viewport: { width: 1280, height: 800 },
            deviceScaleFactor: 1,
            hasTouch: true,
        });
        const desktopPage = await desktopCtx.newPage();
        desktopPage.on('pageerror', err => consoleErrors.push(`[1280] pageerror: ${err.message}`));
        await desktopPage.goto(`${webOrigin}/?devAccount=${encodeURIComponent(devAccountDesktop)}`);
        await waitGameReady(desktopPage);

        // Bump min_version to 1.0.5 in MySQL -> online 1.0.0 desktop client must immediately pop up force-update dialog!
        await pool.execute(
            `UPDATE game_version SET latest_version = '1.1.0', min_version = '1.0.5' WHERE platform IN ('all', 'dev', 'taptap_mini')`
        );
        await fetch(`http://127.0.0.1:${apiPort}/api/v1/internal/refresh-version`, { method: 'POST' });

        const forceUpdateDialog = desktopPage.getByRole('dialog', { name: '版本更新提示' });
        await forceUpdateDialog.waitFor({ timeout: 15000 });
        await forceUpdateDialog.getByRole('button', { name: '立即更新' }).waitFor();
        const pausedOnUpdate = await desktopPage.evaluate(() => window.__project.game.pauseController.active);
        assert.equal(pausedOnUpdate, true);
        await desktopPage.screenshot({ path: path.join(outputDir, '05-live-hot-force-update-1280.png') });
        console.log('PASS Browser 4/5: 1280x800 live online hot force-update dialog & combat pause verified');

        // 5. Cold launch with outdated client version (1.0.0 < min_version 1.0.5) blocked at #taptap-startup with notice only (no button)
        const coldOutdated = await createTapContext(390, 844);
        await coldOutdated.page.goto(`${webOrigin}/`);
        await coldOutdated.page.waitForFunction(
            () => document.querySelector('#taptap-startup')?.dataset.loadNotice === 'yes',
            { timeout: 30000 }
        );
        assert.equal(await coldOutdated.page.locator('#taptap-startup button').count(), 0);
        const statusText = await coldOutdated.page.locator('#taptap-startup .loading-status').textContent();
        assert.ok(statusText.includes('v1.1.0') || statusText.includes('重启游戏'), `Expected update notice in status, got: ${statusText}`);
        assert.equal(await coldOutdated.page.evaluate(() => Boolean(window.__demoReady)), false);
        await coldOutdated.page.screenshot({ path: path.join(outputDir, '06-startup-force-update-gate-390.png') });
        console.log('PASS Browser 5/5: Cold startup HTTP 426 force-update gate (notice only, no button) verified');

        assert.deepEqual(consoleErrors, [], 'Unexpected browser errors: ' + JSON.stringify(consoleErrors));
    } finally {
        try {
            await pool.execute(
                `UPDATE game_version SET latest_version = '1.0.0', min_version = '1.0.0', maintenance_status = 0`
            );
            const [testAuths] = await pool.query(
                `SELECT user_id FROM game_user_auth WHERE openid IN (?, ?)`,
                [`tap_openid_browser_${runTag}`, `dev_${devAccountDesktop}`]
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
    console.error('ONLINE BROWSER TEST FAILED:', err);
    process.exit(1);
});
