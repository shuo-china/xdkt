// Initial-user role naming end-to-end: fresh TapTap accounts must name their role before entering the game.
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
const outputDir = process.env.PROJECT_TEST_REPORT || path.join(projectRoot, 'outputs/role-name-onboarding-20261207');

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

async function tapNode(page, nodeName) {
    await page.waitForFunction(
        name => window.__project?.game?.hud
            ?.getComponentsInChildren('cc.UITransform')
            .some(t => t.node.name === name && t.node.activeInHierarchy),
        nodeName,
        { timeout: 15000 }
    );
    const [x, y] = await page.evaluate(async name => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const g = window.__project.game;
        const t = g.hud.getComponentsInChildren('cc.UITransform').find(i => i.node.name === name && i.node.activeInHierarchy);
        const box = t.getBoundingBoxToWorld();
        const screen = g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen({ x: box.center.x, y: box.center.y, z: 0 });
        const canvas = document.querySelector('canvas');
        const rect = canvas.getBoundingClientRect();
        return [rect.left + (screen.x * rect.width) / canvas.width, rect.top + (1 - screen.y / canvas.height) * rect.height];
    }, nodeName);
    await page.touchscreen.tap(x, y);
}

const toastText = page => page.evaluate(() => {
    const root = window.__project?.game?.messages?.root;
    return root?.activeInHierarchy ? root.getChildByName('ToastMessage').getComponent('cc.Label').string : '';
});

async function waitToast(page, fragment) {
    await page.waitForFunction(
        f => {
            const root = window.__project?.game?.messages?.root;
            return root?.activeInHierarchy && root.getChildByName('ToastMessage').getComponent('cc.Label').string.includes(f);
        },
        fragment,
        { timeout: 10000 }
    ).catch(async () => {
        throw new Error(`Expected toast containing "${fragment}", got "${await toastText(page)}"`);
    });
}

const waitNamingPage = page => page.waitForFunction(
    () => window.__roleNamePending === true && window.__project?.game?.hud
        ?.getComponentsInChildren('cc.UITransform')
        .some(t => t.node.name === 'RoleNamePreview' && t.node.activeInHierarchy),
    null,
    { timeout: 60000 }
);

const waitGameReady = page => page.waitForFunction(
    () => window.__demoReady && window.__roleNamePending === false && window.__project?.game?.cloudSession?.chatConnected,
    null,
    { timeout: 60000 }
);

async function typeName(page, text) {
    await tapNode(page, 'RoleNamePreviewInput');
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Backspace');
    await page.keyboard.insertText(text);
    await page.locator('canvas').evaluate(() => document.activeElement?.blur());
}

async function main() {
    fs.mkdirSync(outputDir, { recursive: true });
    const apiPort = await getFreePort();
    const tsxCli = path.join(serverRoot, 'node_modules/tsx/dist/cli.mjs');
    const pool = mysql2.createPool({
        host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD ?? '',
        database: process.env.DB_NAME || 'xdkt', charset: 'utf8mb4',
    });
    const backendProc = spawn(process.execPath, [tsxCli, path.join(serverRoot, 'src/index.ts')], {
        cwd: serverRoot,
        env: { ...process.env, NODE_ENV: 'development', HOST: '127.0.0.1', PORT: String(apiPort), ALLOW_MOCK_TAP_AUTH: 'true', ALLOW_DEV_LOGIN: 'true' },
        windowsHide: true,
    });
    const webProc = spawn(process.execPath, [path.join(__dirname, 'serve.cjs')], {
        cwd: projectRoot,
        env: { ...process.env, HOST: '127.0.0.1', PORT: '0', GAME_SERVER_ORIGIN: `http://127.0.0.1:${apiPort}` },
        windowsHide: true,
    });
    const runTag = Date.now();
    const codes = [`mock_tap_rn_a_${runTag}`, `mock_tap_rn_b_${runTag}`, `mock_tap_rn_c_${runTag}`];
    const errors = [];
    let browser = null;
    try {
        const webOrigin = await new Promise((resolve, reject) => {
            webProc.once('error', reject);
            webProc.once('exit', code => reject(new Error('serve.cjs exited early: ' + code)));
            webProc.stdout.once('data', line => resolve(new URL(line.toString().trim().split(' ').at(-1)).origin));
        });
        await waitForHttpHealth(`http://127.0.0.1:${apiPort}/api/v1/health`);
        await pool.execute(`UPDATE game_version SET latest_version = '1.0.0', min_version = '1.0.0', maintenance_status = 0`);
        await fetch(`http://127.0.0.1:${apiPort}/api/v1/internal/refresh-version`, { method: 'POST' });
        browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-proxy-server', '--enable-unsafe-swiftshader'] });

        const open = async (code, width, height) => {
            const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width >= 1000 ? 1 : 2, hasTouch: true });
            await ctx.addInitScript(c => {
                window.tap = {
                    login(opts) { const res = { code: c }; setTimeout(() => opts?.success?.(res), 10); return Promise.resolve(res); },
                    getUserInfo(opts) { const res = { userInfo: { nickName: 'TapTap平台名', avatarUrl: '' } }; setTimeout(() => opts?.success?.(res), 10); return Promise.resolve(res); },
                    getUpdateManager() { return { onCheckForUpdate() {}, onUpdateReady() {}, onUpdateFailed() {}, applyUpdate() { location.reload(); } }; },
                };
            }, code);
            const page = await ctx.newPage();
            page.on('pageerror', err => errors.push(`[${width}] pageerror: ${err.message}`));
            page.on('console', msg => {
                const txt = msg.text();
                if (msg.type() === 'error' && !/ERR_CONNECTION_REFUSED|WebSocket connection|400|409|426/.test(txt)) errors.push(`[${width}] console.error: ${txt}`);
            });
            await page.goto(`${webOrigin}/`);
            return { ctx, page };
        };

        // 1. Fresh account (390x844) lands on the naming page; the game is not ready yet.
        const A = await open(codes[0], 390, 844);
        await waitNamingPage(A.page);
        assert.equal(await A.page.evaluate(() => Boolean(window.__demoReady)), false);
        assert.equal(await A.page.evaluate(() => window.__project.game.cloudSession.needsRoleName), true);
        await A.page.waitForTimeout(400);
        await A.page.screenshot({ path: path.join(outputDir, '01-naming-page-390.png') });
        console.log('PASS 1/6: fresh account shows the role naming page before entering the game');

        // 2. Client-side validation: empty, too short, too long, illegal characters.
        await tapNode(A.page, 'RoleNamePreviewConfirm');
        await waitToast(A.page, '请输入角色名');
        await typeName(A.page, '刀');
        await tapNode(A.page, 'RoleNamePreviewConfirm');
        await waitToast(A.page, '过短');
        await typeName(A.page, '狂刀无双霸天下');
        await tapNode(A.page, 'RoleNamePreviewConfirm');
        await waitToast(A.page, '过长');
        await typeName(A.page, '狂刀_1');
        await tapNode(A.page, 'RoleNamePreviewConfirm');
        await waitToast(A.page, '仅支持');
        assert.equal(await A.page.evaluate(() => window.__roleNamePending), true);
        await A.page.screenshot({ path: path.join(outputDir, '02-validation-toast-390.png') });
        console.log('PASS 2/6: empty / short / long / illegal names are rejected with toasts');

        // 3. Refresh before naming: the naming page appears again.
        await A.page.reload();
        await waitNamingPage(A.page);
        console.log('PASS 3/6: refreshing before naming shows the naming page again');

        // 4. Valid name enters the game and persists to MySQL.
        const nameA = '刀客' + Array.from(String(runTag).slice(-4), n => '零一二三四五六七八九'[Number(n)]).join(''); // six Chinese characters
        await typeName(A.page, nameA);
        await A.page.waitForTimeout(150);
        await A.page.screenshot({ path: path.join(outputDir, '03-name-typed-390.png') });
        await tapNode(A.page, 'RoleNamePreviewConfirm');
        await waitGameReady(A.page);
        const stateA = await A.page.evaluate(() => ({
            nickname: window.__project.game.cloudSession.nickname,
            needs: window.__project.game.cloudSession.needsRoleName,
            overlay: window.__project.game.hud.getComponentsInChildren('cc.UITransform').some(t => t.node.name === 'RoleNamePreview' && t.node.isValid),
            userId: window.__project.game.cloudSession.userId,
            map: window.__project.game.map.id,
        }));
        assert.equal(stateA.nickname, nameA);
        assert.equal(stateA.needs, false);
        assert.equal(stateA.overlay, false);
        assert.equal(stateA.map, 'mengzhong');
        const [rowsA] = await pool.query(`SELECT r.role_name, r.name_set, u.nickname FROM game_role r JOIN game_user u ON u.id = r.user_id WHERE r.user_id = ?`, [stateA.userId]);
        assert.equal(rowsA[0].role_name, nameA);
        assert.equal(Number(rowsA[0].name_set), 1);
        assert.equal(rowsA[0].nickname, nameA);
        assert.equal(await A.page.evaluate(() => window.__project.game.cloudSession.syncTapProfile()), nameA, 'TapTap nickname must not overwrite the role name');
        await A.page.screenshot({ path: path.join(outputDir, '04-entered-town-390.png') });
        console.log('PASS 4/6: valid name enters 盟重土城, persists to MySQL and is not overwritten by TapTap profile');

        // 5. Refresh after naming: straight into the game, no naming page.
        await A.page.reload();
        await waitGameReady(A.page);
        assert.equal(await A.page.evaluate(() => window.__project.game.cloudSession.nickname), nameA);
        console.log('PASS 5/6: named account skips the naming page after refresh');

        // 6. Second fresh account (320x693) cannot take a used name; third account (1280x800) layout check.
        const B = await open(codes[1], 320, 693);
        await waitNamingPage(B.page);
        await B.page.waitForTimeout(400);
        await B.page.screenshot({ path: path.join(outputDir, '05-naming-page-320.png') });
        await typeName(B.page, nameA);
        await tapNode(B.page, 'RoleNamePreviewConfirm');
        await waitToast(B.page, '已被占用');
        assert.equal(await B.page.evaluate(() => window.__roleNamePending), true);
        await B.page.screenshot({ path: path.join(outputDir, '06-duplicate-name-320.png') });
        const nameB = 'Warrior' + Array.from(String(runTag).slice(-5), n => 'abcdefghij'[Number(n)]).join(''); // twelve Latin letters
        await typeName(B.page, nameB);
        await B.page.keyboard.press('Enter');
        await waitGameReady(B.page);
        assert.equal(await B.page.evaluate(() => window.__project.game.cloudSession.nickname), nameB);

        const C = await open(codes[2], 1280, 800);
        await waitNamingPage(C.page);
        await C.page.waitForTimeout(400);
        await C.page.screenshot({ path: path.join(outputDir, '07-naming-page-1280.png') });
        console.log('PASS 6/6: duplicate names are refused, unique 12-letter ASCII name accepted, 320/1280 layouts captured');

        assert.deepEqual(errors, [], 'Unexpected browser errors: ' + JSON.stringify(errors));
    } finally {
        try {
            const [auths] = await pool.query(
                `SELECT user_id FROM game_user_auth WHERE openid IN (?, ?, ?)`,
                codes.map(c => 'tap_openid_' + c.slice('mock_tap_'.length))
            );
            const uids = auths.map(r => Number(r.user_id)).filter(Boolean);
            if (uids.length) {
                const ph = uids.map(() => '?').join(',');
                for (const t of ['game_gift_redemption', 'game_role_save_history', 'game_role', 'game_user_auth']) {
                    await pool.query(`DELETE FROM ${t} WHERE user_id IN (${ph})`, uids);
                }
                await pool.query(`DELETE FROM game_user WHERE id IN (${ph})`, uids);
            }
        } catch (err) {
            console.warn('Cleanup warning:', err);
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
    console.error('ROLE NAME BROWSER TEST FAILED:', err);
    process.exit(1);
});
