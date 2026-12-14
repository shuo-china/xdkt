const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

const projectRoot = path.resolve(__dirname, '..');
const outDir = path.resolve(projectRoot, '../outputs/attacker-list-20261209');
fs.mkdirSync(outDir, { recursive: true });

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

async function waitForUrl(url, timeoutMs = 20000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        try {
            const r = await fetch(url);
            if (r.ok) return;
        } catch {}
        await new Promise(r => setTimeout(r, 200));
    }
    throw new Error('Timed out waiting for ' + url);
}

(async () => {
    const port = await getFreePort();
    const server = spawn(process.execPath, [path.join(projectRoot, 'tools/serve.cjs')], {
        cwd: projectRoot,
        env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' },
        stdio: ['ignore', 'pipe', 'pipe'],
    });

    const baseUrl = `http://127.0.0.1:${port}`;
    const consoleErrors = [];
    let browser;
    try {
        await waitForUrl(baseUrl + '/');
        browser = await chromium.launch({ channel: 'chrome', headless: true });

        // Test on 390x844 (deviceScaleFactor 2 -> 780x1688 real phone viewport)
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
        const page = await context.newPage();
        page.on('console', msg => {
            if (msg.type() === 'error') consoleErrors.push(msg.text());
        });
        page.on('pageerror', err => consoleErrors.push(String(err)));

        await page.goto(`${baseUrl}/?test=1&map=squareForest`, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => Boolean(window.__demoReady === true), null, { timeout: 60000 });
        const hasHud = await page.evaluate(() => Boolean(window.__demo?.game?.attackerListHud));
        assert.strictEqual(hasHud, true, 'attackerListHud must be mounted on field map');

        // Hide debug UI overlay if present in test mode so screenshot is clean
        await page.evaluate(() => {
            document.querySelectorAll('button').forEach(el => {
                if (/调试|掉落预览|怪物测试/.test(el.textContent || '')) el.style.display = 'none';
            });
            const g = window.__demo.game;
            // Record 6 attackers -> oldest (101) must be evicted; most recent (106) at top
            const model = g.attackerListModel;
            const now = Date.now();
            model.clear();
            model.recordAttack({ userId: 101, nickname: '最早被顶掉', level: 30, hp: 90, maxHp: 100 }, now - 500);
            model.recordAttack({ userId: 102, nickname: '天涯浪子', level: 41, hp: 55, maxHp: 100 }, now - 400);
            model.recordAttack({ userId: 103, nickname: '铁血战狼', level: 38, hp: 90, maxHp: 100 }, now - 300);
            model.recordAttack({ userId: 104, nickname: 'PlayerName12', level: 45, hp: 40, maxHp: 100 }, now - 200);
            model.recordAttack({ userId: 105, nickname: '狂刀无敌', level: 39, hp: 82, maxHp: 100 }, now - 100);
            model.recordAttack({ userId: 106, nickname: '一二三四五六', level: 42, hp: 65, maxHp: 100 }, now);

            // Lock top attacker (106) to inspect golden locked style
            g.battle.lockRemotePlayer({
                userId: 106,
                x: g.battle.hero.x + 2,
                y: g.battle.hero.y,
                hp: 65,
                maxHp: 100,
                dead: false,
                radius: 0.45,
                hurtRadius: 0.45,
                engageEnabled: false,
            });
        });

        await page.waitForTimeout(250);

        // 1. Verify collapsed minimap state + capture screenshot
        const collapsedSnap = await page.evaluate(() => {
            const g = window.__demo.game;
            return {
                minimapExpanded: Boolean(g.minimap?.isExpanded),
                attackerList: g.attackerListHud.getLayoutSnapshot(),
            };
        });
        assert.strictEqual(collapsedSnap.minimapExpanded, false);
        assert.strictEqual(collapsedSnap.attackerList.visible, true);
        assert.strictEqual(collapsedSnap.attackerList.rows.length, 3, 'must cap at 3 rows');
        const expectedScale = 120 / 130;
        assert.ok(Math.abs(collapsedSnap.attackerList.scale - expectedScale) < 0.002, `expected narrow-capsule scale ${expectedScale.toFixed(3)}, got ${collapsedSnap.attackerList.scale}`);
        assert.deepStrictEqual(
            collapsedSnap.attackerList.rows.map(r => r.userId),
            [106, 105, 104],
            'most recent 3 attackers on top and older entries evicted'
        );
        assert.strictEqual(collapsedSnap.attackerList.rows[0].locked, true, 'Row 0 must show locked state');
        assert.strictEqual(collapsedSnap.attackerList.rows[1].locked, false);
        for (const row of collapsedSnap.attackerList.rows) {
            assert.ok(!('orbFillRange' in row), 'left orb is reference art, not a second HP gauge');
            assert.ok(Math.abs(row.hpFillRange - row.hpRatio) < 0.002, 'horizontal bar fill must match HP ratio');
        }
        await page.screenshot({ path: path.join(outDir, 'collapsed-390.png') });

        // 2. Expand minimap and verify FIXED position (identical Y bounds!) and exact midpoint of row 2 (index 1)
        await page.evaluate(() => {
            const g = window.__demo.game;
            g.minimap.expanded = true;
            g.minimap.layout();
        });
        await page.waitForTimeout(250);

        const expandedSnap = await page.evaluate(() => {
            const g = window.__demo.game;
            const collapseBox = g.minimap.collapseArt.getComponent('cc.UITransform').getBoundingBoxToWorld();
            const autoBox = g.autoBattleButton.root.getComponent('cc.UITransform').getBoundingBoxToWorld();
            return {
                minimapExpanded: Boolean(g.minimap?.isExpanded),
                expandedMapBottomWorldY: collapseBox.yMin,
                autoBattleTopWorldY: autoBox.yMax,
                attackerList: g.attackerListHud.getLayoutSnapshot(),
            };
        });
        assert.strictEqual(expandedSnap.minimapExpanded, true);
        for (let i = 0; i < 3; i++) {
            const dy = Math.abs(expandedSnap.attackerList.rows[i].bounds.yMin - collapsedSnap.attackerList.rows[i].bounds.yMin);
            assert.ok(dy < 0.5, `Row ${i} must stay fixed when minimap expands/collapses (dy=${dy})`);
        }
        const row1 = expandedSnap.attackerList.rows[1];
        const row1CenterWorldY = (row1.bounds.yMin + row1.bounds.yMax) / 2;
        const expectedMidWorldY = (expandedSnap.expandedMapBottomWorldY + expandedSnap.autoBattleTopWorldY) / 2;
        const midpointErr = Math.abs(row1CenterWorldY - expectedMidWorldY);
        assert.ok(
            midpointErr < 1.0,
            `Row 2 (index 1) center Y (${row1CenterWorldY.toFixed(2)}) must match midpoint between expanded minimap bottom (${expandedSnap.expandedMapBottomWorldY.toFixed(2)}) and auto-battle top (${expandedSnap.autoBattleTopWorldY.toFixed(2)}) = ${expectedMidWorldY.toFixed(2)} (err=${midpointErr.toFixed(2)})`
        );
        await page.screenshot({ path: path.join(outDir, 'expanded-390.png') });

        // 3. Verify HP sync updates horizontal bar live
        await page.evaluate(() => {
            const g = window.__demo.game;
            g.attackerListModel.syncPlayer(105, { hp: 20, maxHp: 100 });
        });
        await page.waitForTimeout(150);
        const afterHp = await page.evaluate(() => window.__demo.game.attackerListHud.getLayoutSnapshot());
        assert.ok(Math.abs(afterHp.rows[1].hpFillRange - 0.2) < 0.002, 'HP bar must update to 20%');

        // 4. Verify death removes entry from list
        await page.evaluate(() => {
            window.__demo.game.attackerListModel.syncPlayer(104, { hp: 0, dead: true });
        });
        await page.waitForTimeout(150);
        const afterDeath = await page.evaluate(() => window.__demo.game.attackerListHud.getLayoutSnapshot());
        assert.strictEqual(afterDeath.rows.length, 2, 'dead attacker must be removed');
        assert.deepStrictEqual(afterDeath.rows.map(r => r.userId), [106, 105]);

        // 5. Verify 10s expiry hides unlocked rows while keeping locked row (106) alive, then hides all once unlocked
        await page.evaluate(() => {
            const g = window.__demo.game;
            const past = Date.now() - 10_500;
            for (const entry of g.attackerListModel.entries) {
                entry.lastAttackedAt = past;
            }
        });
        await page.waitForTimeout(150);
        const afterExpireLocked = await page.evaluate(() => window.__demo.game.attackerListHud.getLayoutSnapshot());
        assert.strictEqual(afterExpireLocked.visible, true, 'locked attacker must remain visible past 10s');
        assert.deepStrictEqual(afterExpireLocked.rows.map(r => r.userId), [106], 'only locked row survives 10s timeout');

        await page.evaluate(() => {
            window.__demo.game.battle.releaseRemoteTargetLock();
        });
        await page.waitForTimeout(150);
        const afterUnlock = await page.evaluate(() => window.__demo.game.attackerListHud.getLayoutSnapshot());
        assert.strictEqual(afterUnlock.visible, false, 'list must auto-hide once expired locked row is unlocked');
        assert.strictEqual(afterUnlock.rows.length, 0);

        assert.strictEqual(consoleErrors.length, 0, 'Unexpected console errors: ' + consoleErrors.join('; '));
        console.log('attacker-list-browser-test PASS', {
            scale390: expandedSnap.attackerList.scale,
            rows: expandedSnap.attackerList.rows.map(r => `${r.nickname}(Lv.${r.level},${Math.round(r.hpRatio * 100)}%,locked=${r.locked})`),
        });
    } finally {
        if (browser) await browser.close();
        server.kill();
    }
})().catch(err => {
    console.error(err);
    process.exit(1);
});
