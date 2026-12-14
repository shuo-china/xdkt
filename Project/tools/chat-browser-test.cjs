// Chat end-to-end: two online players in 盟重土城 exchange world / current messages through the real server.
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { chromium } = require('playwright');

const projectRoot = path.resolve(__dirname, '..');
const serverRoot = path.resolve(projectRoot, '../server');
const mysql2 = require(path.join(serverRoot, 'node_modules/mysql2/promise'));
const outputDir = process.env.CHAT_TEST_OUTPUT || path.join(projectRoot, 'outputs/chat-integration-20261207');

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

async function stopProcess(proc) {
    if (!proc?.pid || proc.exitCode !== null || proc.signalCode !== null) return;
    const closed = once(proc, 'close');
    proc.kill();
    await closed;
}

async function nodeScreenPoint(page, nodeName) {
    await page.waitForFunction(
        name => window.__project?.game?.hud
            ?.getComponentsInChildren('cc.UITransform')
            .some(t => t.node.name === name && t.node.activeInHierarchy),
        nodeName,
        { timeout: 15000 }
    );
    return page.evaluate(async name => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const g = window.__project.game;
        const t = g.hud.getComponentsInChildren('cc.UITransform').find(item => item.node.name === name && item.node.activeInHierarchy);
        const box = t.getBoundingBoxToWorld();
        const screen = g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen({ x: box.center.x, y: box.center.y, z: 0 });
        const canvas = document.querySelector('canvas');
        const rect = canvas.getBoundingClientRect();
        return [rect.left + (screen.x * rect.width) / canvas.width, rect.top + (1 - screen.y / canvas.height) * rect.height];
    }, nodeName);
}

async function tapNode(page, nodeName) {
    const [x, y] = await nodeScreenPoint(page, nodeName);
    await page.touchscreen.tap(x, y);
}

async function chatBox(page) {
    return page.evaluate(() => {
        const box = window.__project.game.hud.getComponentsInChildren('cc.UITransform').find(t => t.node.name === 'ChatPanel').getBoundingBoxToWorld();
        const g = window.__project.game;
        const cam = g.canvas.getComponent('cc.Canvas').cameraComponent;
        const a = cam.worldToScreen({ x: box.xMin, y: box.yMax, z: 0 }), b = cam.worldToScreen({ x: box.xMax, y: box.yMin, z: 0 });
        const canvas = document.querySelector('canvas'), rect = canvas.getBoundingClientRect();
        const sx = v => rect.left + (v * rect.width) / canvas.width, sy = v => rect.top + (1 - v / canvas.height) * rect.height;
        return { x: Math.floor(sx(a.x)) - 4, y: Math.floor(sy(a.y)) - 4, width: Math.ceil(sx(b.x) - sx(a.x)) + 8, height: Math.ceil(sy(b.y) - sy(a.y)) + 8 };
    });
}

const visibleRows = page => page.evaluate(() => {
    const hud = window.__project.game.hud;
    const rows = hud.getComponentsInChildren('cc.UITransform').filter(t => /^ChatRow-\d+$/.test(t.node.name) && t.node.activeInHierarchy);
    return rows.map(t => {
        const sender = t.node.getChildByName('Sender').getComponent('cc.Label').string;
        const text = t.node.getChildByName('MessageText').getComponent('cc.Label').string;
        return sender + text;
    });
});

const toastText = page => page.evaluate(() => {
    const root = window.__project.game.messages.root;
    return root.activeInHierarchy ? root.getChildByName('ToastMessage').getComponent('cc.Label').string : '';
});

const waitGameReady = page => page.waitForFunction(
    () => window.__demoReady && window.__project?.game?.economy && window.__project?.game?.cloudSession?.chatConnected,
    null,
    { timeout: 60000 }
);

async function typeAndSend(page, text, via) {
    await tapNode(page, 'ChatInputEditor');
    await page.waitForFunction(() => window.__project.game.chatHud.isEditing, null, { timeout: 5000 });
    await page.keyboard.type(text);
    if (via === 'enter') await page.keyboard.press('Enter');
    else {
        await page.locator('canvas').evaluate(() => document.activeElement?.blur());
        await tapNode(page, 'ChatSendPreview');
    }
}

async function main() {
    fs.mkdirSync(outputDir, { recursive: true });
    const apiPort = await getFreePort();
    const tsxCli = path.join(serverRoot, 'node_modules/tsx/dist/cli.mjs');
    const schema = 'chat_test_' + randomBytes(8).toString('hex');
    const db = {
        host: '127.0.0.1', port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD ?? '',
    };
    const admin = await mysql2.createConnection(db);
    const startBackend = () => spawn(process.execPath, [tsxCli, path.join(serverRoot, 'src/index.ts')], {
        cwd: serverRoot,
        env: { ...process.env, NODE_ENV: 'development', HOST: '127.0.0.1', PORT: String(apiPort), ALLOW_DEV_LOGIN: 'true',
            DB_HOST: db.host, DB_PORT: String(db.port), DB_USER: db.user, DB_PASSWORD: db.password, DB_NAME: schema,
            MONSTER_REWARD_DIR: path.join(os.tmpdir(), schema) },
        stdio: ['ignore', 'ignore', 'inherit'], windowsHide: true,
    });
    const runTag = Date.now();
    const accounts = { a: `chat_a_${runTag}`, b: `chat_b_${runTag}`, c: `chat_c_${runTag}` };
    const errors = [];
    let browser, webProc, backendProc;
    let created = false;
    try {
        await admin.query('CREATE DATABASE ?? CHARACTER SET utf8mb4', [schema]);
        created = true;
        backendProc = startBackend();
        webProc = spawn(process.execPath, [path.join(__dirname, 'serve.cjs')], {
            cwd: projectRoot,
            env: { ...process.env, HOST: '127.0.0.1', PORT: '0', GAME_SERVER_ORIGIN: `http://127.0.0.1:${apiPort}` },
            windowsHide: true,
        });
        const webOrigin = await new Promise((resolve, reject) => {
            webProc.once('error', reject);
            webProc.once('exit', code => reject(new Error('serve.cjs exited early: ' + code)));
            webProc.stdout.once('data', line => resolve(new URL(line.toString().trim().split(' ').at(-1)).origin));
        });
        await waitForHttpHealth(`http://127.0.0.1:${apiPort}/api/v1/health`);
        browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-proxy-server', '--enable-unsafe-swiftshader'] });

        const open = async (account, width, height, extra = '', sharedContext) => {
            const ctx = sharedContext ?? await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width >= 1000 ? 1 : 2, hasTouch: true });
            const page = await ctx.newPage();
            page.on('pageerror', err => errors.push(`[${width}] pageerror: ${err.message}`));
            page.on('console', msg => {
                const txt = msg.text();
                if (msg.type() === 'error' && !/ERR_CONNECTION_REFUSED|WebSocket connection|426|409/.test(txt)) errors.push(`[${width}] console.error: ${txt}`);
            });
            await page.goto(`${webOrigin}/?devAccount=${encodeURIComponent(account)}${extra}`);
            await page.waitForFunction(() => window.__demoReady || window.__roleNamePending, null, { timeout: 60000 });
            if (await page.evaluate(() => !!window.__roleNamePending)) {
                const nickname = 'Q' + account.replace(/[^a-z0-9]/gi, '').slice(4, 5) + runTag.toString(36);
                await tapNode(page, 'RoleNamePreviewInput');
                await page.keyboard.insertText(nickname);
                await page.keyboard.press('Enter');
            }
            await waitGameReady(page);
            return { ctx, page };
        };

        // 1. Two players in town; the chat box starts empty (preview samples removed).
        const A = await open(accounts.a, 390, 844);
        const B = await open(accounts.b, 390, 844);
        assert.equal(await A.page.evaluate(() => window.__project.game.map.id), 'mengzhong');
        assert.equal(await A.page.evaluate(() => window.__project.game.chatHud.currentTab), '综合');
        assert.deepEqual(await visibleRows(A.page), []);
        await A.page.screenshot({ path: path.join(outputDir, '01-empty-collapsed-390.png'), clip: await chatBox(A.page) });
        const nickA = await A.page.evaluate(() => window.__project.game.cloudSession.nickname);

        // 2. Restore both choices before the first message, then send with Enter.
        await tapNode(A.page, 'ChatPanel');
        await A.page.waitForFunction(() => window.__project.game.chatHud.isExpanded);
        await tapNode(A.page, 'ChatTab-当前');
        assert.equal(await A.page.evaluate(() => window.__project.game.chatHud.currentTab), '当前');
        await A.page.screenshot({ path: path.join(outputDir, '09-send-channel-closed.png'), clip: await chatBox(A.page) });
        assert.equal(await A.page.evaluate(() => window.__project.game.chatHud.sendChannel), 'local', 'send channel defaults to current');
        await tapNode(A.page, 'ChatSendChannelToggle');
        await tapNode(A.page, 'ChatSendChannel-world');

        // A second account on the same device must neither inherit nor overwrite A's choices.
        const other = await open(accounts.c, 390, 844, '', A.ctx);
        assert.deepEqual(await other.page.evaluate(() => {
            const chat = window.__project.game.chatHud;
            return [chat.currentTab, chat.sendChannel];
        }), ['综合', 'local']);
        await tapNode(other.page, 'ChatTab-世界');
        await other.page.close();
        await A.page.reload();
        await waitGameReady(A.page);
        assert.deepEqual(await A.page.evaluate(() => {
            const chat = window.__project.game.chatHud;
            return [chat.currentTab, chat.sendChannel, chat.channelTriggerLabel.string, chat.isExpanded];
        }), ['当前', 'world', '世界', false], 'view and send channels survive re-entry independently');
        await tapNode(A.page, 'ChatPanel');
        await A.page.waitForFunction(() => window.__project.game.chatHud.isExpanded);
        const heroBefore = await A.page.evaluate(() => ({ x: window.__project.game.battle.hero.x, y: window.__project.game.battle.hero.y }));
        await typeAndSend(A.page, 'wasd大家好', 'enter');
        assert.equal(await A.page.evaluate(() => window.__project.game.chatHud.currentTab), '当前', 'sending does not switch viewing tab');
        await tapNode(A.page, 'ChatTab-世界');
        await tapNode(A.page, 'ChatSendChannelToggle');
        await A.page.screenshot({ path: path.join(outputDir, '10-send-channel-open.png'), clip: await chatBox(A.page) });
        await tapNode(A.page, 'ChatSendChannel-local');
        assert.equal(await A.page.evaluate(() => window.__project.game.chatHud.currentTab), '世界', 'choosing a sender channel does not switch viewing tab');
        assert.equal(await A.page.evaluate(() => window.__project.game.chatHud.channelMenu.active), false);
        // Immediately try again: refused locally within 2 s, draft kept.
        await typeAndSend(A.page, '太快了', 'button');
        await A.page.waitForFunction(() => window.__project.game.messages.root.activeInHierarchy);
        assert.match(await toastText(A.page), /发言太快/);
        assert.equal(await A.page.evaluate(() => window.__project.game.chatHud.draft), '太快了', 'refused draft is kept');
        await B.page.waitForFunction(text => window.__project.game.cloudSession.chat.view('世界', 6).some(m => m.text === text), 'wasd大家好', { timeout: 8000 });
        const heroAfter = await A.page.evaluate(() => ({ x: window.__project.game.battle.hero.x, y: window.__project.game.battle.hero.y }));
        assert.deepEqual(heroAfter, heroBefore, 'typing in chat must not move the hero');
        assert.equal(await A.page.evaluate(() => window.__project.game.cloudSession.chat.view('世界', 6).at(-1)?.text), 'wasd大家好');
        await B.page.waitForFunction(() => window.__project.game.hud.getComponentsInChildren('cc.Label').some(l => l.node.name === 'MessageText' && l.node.activeInHierarchy && l.string === 'wasd大家好'));
        assert.deepEqual(await visibleRows(B.page), [`${nickA}：wasd大家好`]);
        const senderId = await A.page.evaluate(() => window.__project.game.cloudSession.userId);
        const worldBubbleOnB = await B.page.evaluate(uid => {
            const actor = window.__project.game.townRemotePlayers?.getRemoteRoot(uid);
            return actor?.getChildByName('OverheadChatBubble')?.getChildByName('BubbleText')?.getComponent('cc.Label')?.string ?? null;
        }, senderId);
        assert.equal(worldBubbleOnB, null, 'world channel message must not pop up an overhead chat bubble');
        console.log('PASS Chat 1/5: world message typed (hero still), delivered to chat box without overhead bubble');

        // 3. After 2 s, the kept 当前 draft goes out via the send button (with standard press animation) and reaches the town room.
        await A.page.waitForTimeout(2100);
        await tapNode(A.page, 'ChatSendPreview');
        const pressedFace = await A.page.evaluate(() => {
            const face = window.__project.game.hud.getComponentsInChildren('cc.UITransform').find(t => t.node.name === 'ChatSendFace')?.node;
            return face ? { y: face.position.y, sx: face.scale.x, sy: face.scale.y } : null;
        });
        assert.ok(pressedFace && pressedFace.y < -0.5 && Math.abs(pressedFace.sx - 0.99) < 0.005, 'send button must play standard press animation: ' + JSON.stringify(pressedFace));
        await B.page.waitForFunction(() => window.__project.game.cloudSession.chat.view('当前', 6).some(m => m.text === '太快了'), null, { timeout: 8000 });
        await B.page.waitForFunction(uid => {
            const actor = window.__project.game.townRemotePlayers?.getRemoteRoot(uid);
            return actor?.getChildByName('OverheadChatBubble')?.getChildByName('BubbleText')?.getComponent('cc.Label')?.string === '太快了';
        }, senderId);
        await A.page.waitForFunction(() => window.__project.game.cloudSession.chat.view('当前', 6).length === 1);
        assert.equal(await A.page.evaluate(() => window.__project.game.chatHud.draft), '', 'draft clears after sending');
        await A.page.waitForTimeout(300);
        const releasedFace = await A.page.evaluate(() => {
            const face = window.__project.game.hud.getComponentsInChildren('cc.UITransform').find(t => t.node.name === 'ChatSendFace')?.node;
            return face ? { y: face.position.y, sx: face.scale.x, sy: face.scale.y } : null;
        });
        assert.ok(releasedFace && Math.abs(releasedFace.y) < 0.01 && Math.abs(releasedFace.sx - 1) < 0.005, 'send button must spring back after release: ' + JSON.stringify(releasedFace));
        assert.equal(await A.page.evaluate(() => window.__project.game.chatHud.currentTab), '世界');
        assert.deepEqual(await visibleRows(A.page), [nickA + '：wasd大家好']);
        await tapNode(A.page, 'ChatTab-当前');
        await A.page.waitForTimeout(300);
        assert.deepEqual(await visibleRows(A.page), [nickA + '：太快了']);
        await A.page.screenshot({ path: path.join(outputDir, '02-local-expanded-390.png'), clip: await chatBox(A.page) });
        console.log('PASS Chat 2/5: 2-second interval enforced, draft kept, current-channel message delivered via send button');

        // 4. 综合 merges both; B sees both in the collapsed box.
        await tapNode(A.page, 'ChatTab-综合');
        await A.page.waitForTimeout(300);
        assert.deepEqual(await visibleRows(A.page), [`${nickA}：wasd大家好`, `${nickA}：太快了`]);
        await B.page.waitForTimeout(300);
        assert.deepEqual(await visibleRows(B.page), [`${nickA}：wasd大家好`, `${nickA}：太快了`]);
        await B.page.screenshot({ path: path.join(outputDir, '03-combined-collapsed-390.png'), clip: await chatBox(B.page) });
        console.log('PASS Chat 3/5: 综合 tab merges world and current in time order');

        // 5. A third player in a single-player field: URL ?map= bypass is blocked, then legitimate solo travel replays world history & allows current channel.
        const C = await open(accounts.c, 320, 693, '&map=squareForest');
        assert.equal(await C.page.evaluate(() => window.__project.game.map.id), 'mengzhong');
        await C.page.evaluate(() =>
            window.__project.game.switchMap('squareForest', { gold: 0, yuanbao: 0 }, true, undefined, '试炼场', 'solo')
        );
        await C.page.waitForFunction(
            () => window.__demoReady && window.__project?.game?.map?.id === 'squareForest',
            null,
            { timeout: 30000 }
        );
        assert.equal(await C.page.evaluate(() => window.__project.game.map.id), 'squareForest');
        assert.equal(await C.page.evaluate(() => window.__project.game.isMultiplayerField), false);
        await C.page.waitForFunction(() => window.__project.game.cloudSession.chat.view('世界', 6).some(m => m.text === 'wasd大家好'));
        assert.deepEqual(await C.page.evaluate(() => window.__project.game.cloudSession.chat.view('当前', 6)), []);
        await tapNode(C.page, 'ChatPanel');
        await C.page.waitForFunction(() => window.__project.game.chatHud.isExpanded);
        await tapNode(C.page, 'ChatTab-世界');
        await tapNode(C.page, 'ChatSendChannelToggle');
        await tapNode(C.page, 'ChatSendChannel-local');
        await typeAndSend(C.page, '有人吗', 'enter');
        await C.page.waitForFunction(() => window.__project.game.cloudSession.chat.view('当前', 6).some(m => m.text === '有人吗'), null, { timeout: 8000 });
        assert.equal(await toastText(C.page), '');
        assert.equal(await B.page.evaluate(() => window.__project.game.cloudSession.chat.view('当前', 6).some(m => m.text === '有人吗')), false, 'solo local message must stay isolated from town');
        await tapNode(C.page, 'ChatTab-世界');
        await C.page.waitForTimeout(300);
        await C.page.screenshot({ path: path.join(outputDir, '04-field-world-history-320.png'), clip: await chatBox(C.page) });
        console.log('PASS Chat 4/5: single-player field replays world history and allows current channel');

        // 6. Desktop 1280 reload of A keeps world history from the server; layout screenshot.
        await A.ctx.close();
        const D = await open(accounts.a, 1280, 800);
        await D.page.waitForFunction(() => window.__project.game.cloudSession.chat.view('世界', 6).length >= 1);
        await D.page.waitForFunction(() => window.__project.game.cloudSession.chat.view('当前', 6).some(m => m.text === '太快了'));
        await tapNode(D.page, 'ChatPanel');
        await D.page.waitForFunction(() => window.__project.game.chatHud.isExpanded);
        await D.page.waitForTimeout(400);
        await D.page.screenshot({ path: path.join(outputDir, '05-reload-history-1280.png'), clip: await chatBox(D.page) });
        await D.page.screenshot({ path: path.join(outputDir, '06-full-1280.png') });
        await B.page.screenshot({ path: path.join(outputDir, '07-full-390.png') });
        await C.page.screenshot({ path: path.join(outputDir, '08-full-320.png') });
        console.log('PASS Chat 5/6: reload replays world and room history at 1280');

        // 7. Long chat history: touch-drag on mobile (390) and mouse-wheel on desktop (1280) scroll back through older messages without jumping on new arrivals.
        const seedHistory = async (page) => {
            await page.evaluate(() => {
                const store = window.__project.game.cloudSession.chat;
                const base = Date.now() - 60000;
                const batch = Array.from({ length: 25 }, (_, i) => ({
                    id: 9000 + i + 1,
                    channel: 'world',
                    userId: 999,
                    nickname: '老玩家',
                    text: `历史消息${String(i + 1).padStart(2, '0')}`,
                    ts: base + i * 1000,
                }));
                store.applyHistory('world', batch);
            });
            await page.waitForTimeout(200);
        };

        await seedHistory(B.page);
        await tapNode(B.page, 'ChatPanel');
        await B.page.waitForFunction(() => window.__project.game.chatHud.isExpanded);
        await tapNode(B.page, 'ChatTab-世界');
        await B.page.waitForTimeout(300);
        const initialB = await B.page.evaluate(() => ({
            maxScroll: window.__project.game.chatHud.maxScroll,
            scrollTop: window.__project.game.chatHud.scrollTop,
            stuck: window.__project.game.chatHud.isStuckToBottom,
        }));
        assert.ok(initialB.maxScroll > 200, 'long history must overflow and be scrollable: ' + JSON.stringify(initialB));
        assert.equal(initialB.stuck, true);
        const bottomRowsB = await visibleRows(B.page);
        assert.ok(bottomRowsB.some(r => r.includes('历史消息25')), 'bottom view must show newest message: ' + JSON.stringify(bottomRowsB));
        assert.equal(bottomRowsB.some(r => r.includes('历史消息01')), false, 'oldest message should start above the fold');

        const [mx, my] = await nodeScreenPoint(B.page, 'ChatMessagesMask');
        const cdpB = await B.ctx.newCDPSession(B.page);
        for (let drag = 0; drag < 5; drag++) {
            await cdpB.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: mx, y: my - 40, id: 1 }] });
            for (let step = 1; step <= 8; step++) {
                await cdpB.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: mx, y: my - 40 + step * 20, id: 1 }] });
                await B.page.waitForTimeout(16);
            }
            await cdpB.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await B.page.waitForTimeout(120);
        }
        await B.page.waitForTimeout(400);
        const scrolledB = await B.page.evaluate(() => ({
            scrollTop: window.__project.game.chatHud.scrollTop,
            stuck: window.__project.game.chatHud.isStuckToBottom,
        }));
        assert.equal(scrolledB.stuck, false, 'dragging down must disengage stickToBottom');
        assert.ok(scrolledB.scrollTop < initialB.maxScroll * 0.25, 'dragging down must scroll near top: ' + JSON.stringify(scrolledB));
        const topRowsB = await visibleRows(B.page);
        assert.ok(topRowsB.some(r => r.includes('历史消息01') || r.includes('历史消息02')), 'older history must be visible after scrolling: ' + JSON.stringify(topRowsB));
        await B.page.screenshot({ path: path.join(outputDir, '11-scrolled-history-390.png'), clip: await chatBox(B.page) });

        // New message arrives while scrolled up: reading position must stay put.
        await B.page.evaluate(() => {
            window.__project.game.cloudSession.chat.receive({
                id: 9099,
                channel: 'world',
                userId: 999,
                nickname: '老玩家',
                text: '新来消息26',
                ts: Date.now(),
            });
        });
        await B.page.waitForTimeout(200);
        const afterArrivalB = await B.page.evaluate(() => ({
            scrollTop: window.__project.game.chatHud.scrollTop,
            stuck: window.__project.game.chatHud.isStuckToBottom,
        }));
        assert.equal(afterArrivalB.stuck, false, 'new message must not yank user back to bottom');
        assert.ok(Math.abs(afterArrivalB.scrollTop - scrolledB.scrollTop) < 1, 'scrollTop must remain stationary on new arrival');

        // Desktop 1280 mouse wheel scrolling.
        await seedHistory(D.page);
        await tapNode(D.page, 'ChatTab-世界');
        await D.page.waitForTimeout(300);
        const [dx, dy] = await nodeScreenPoint(D.page, 'ChatMessagesMask');
        await D.page.mouse.move(dx, dy);
        for (let i = 0; i < 8; i++) {
            await D.page.mouse.wheel(0, -180);
            await D.page.waitForTimeout(30);
        }
        const wheelUpD = await D.page.evaluate(() => ({
            scrollTop: window.__project.game.chatHud.scrollTop,
            maxScroll: window.__project.game.chatHud.maxScroll,
            stuck: window.__project.game.chatHud.isStuckToBottom,
        }));
        assert.equal(wheelUpD.stuck, false, 'mouse wheel up must scroll into history');
        assert.ok(wheelUpD.scrollTop < wheelUpD.maxScroll - 100, 'mouse wheel up must move scrollTop upward: ' + JSON.stringify(wheelUpD));
        for (let i = 0; i < 12; i++) {
            await D.page.mouse.wheel(0, 180);
            await D.page.waitForTimeout(30);
        }
        const wheelDownD = await D.page.evaluate(() => ({
            scrollTop: window.__project.game.chatHud.scrollTop,
            maxScroll: window.__project.game.chatHud.maxScroll,
            stuck: window.__project.game.chatHud.isStuckToBottom,
        }));
        assert.equal(wheelDownD.stuck, true, 'mouse wheel down to bottom must re-engage stickToBottom');
        console.log('PASS Chat 6/6: long history scrolls via touch drag (390) and mouse wheel (1280), preserving reading position');

        const retryDraft = '限频后保留的草稿';
        await tapNode(B.page, 'ChatSendChannelToggle');
        await tapNode(B.page, 'ChatSendChannel-world');
        const initialSendAt = await B.page.evaluate(() => {
            // Start the real server cooldown without updating the client's local precheck.
            const sent = window.__project.game.cloudSession.sendCommand({ type: 'chat.send', channel: 'world', text: '服务端限频检查' });
            if (!sent) throw new Error('Chat connection unavailable for rate-limit check');
            return Date.now();
        });
        await B.page.waitForFunction(() => window.__project.game.cloudSession.chat.view('世界', 1)[0]?.text === '服务端限频检查');
        assert.equal(await B.page.evaluate(text => window.__project.game.cloudSession.chat.validateDraft(text, 'world').ok, retryDraft), true);
        await typeAndSend(B.page, retryDraft, 'button');
        await B.page.waitForFunction(() => window.__project.game.messages.root.activeInHierarchy);
        assert.match(await toastText(B.page), /发言太快/);
        assert.equal(await B.page.evaluate(() => window.__project.game.chatHud.draft), retryDraft);
        assert.ok(!(await D.page.evaluate(text => window.__project.game.cloudSession.chat.view('世界', 100).some(m => m.text === text), retryDraft)));
        await B.page.screenshot({ path: path.join(outputDir, '12-rate-limit-retained-390.png'), clip: await chatBox(B.page) });
        await B.page.waitForTimeout(Math.max(0, initialSendAt + 5200 - Date.now()));
        await tapNode(B.page, 'ChatSendPreview');
        await D.page.waitForFunction(text => window.__project.game.cloudSession.chat.view('世界', 1)[0]?.text === text, retryDraft);
        await B.page.waitForFunction(() => window.__project.game.chatHud.draft === '');
        console.log('PASS Chat 7/8: server rejects a send, draft stays, retry delivers it and clears the draft');

        const connectedPages = [B.page, D.page];
        for (const page of connectedPages) {
            await page.evaluate(() => { window.__preRestartSocket = window.__project.game.cloudSession.ws; });
        }
        await stopProcess(backendProc);
        backendProc = startBackend();
        await waitForHttpHealth(`http://127.0.0.1:${apiPort}/api/v1/health`);
        await Promise.all(connectedPages.map(page => page.waitForFunction(() => {
            const session = window.__project.game.cloudSession;
            return session.chatConnected && session.ws !== window.__preRestartSocket;
        })));
        await tapNode(D.page, 'ChatSendChannelToggle');
        await tapNode(D.page, 'ChatSendChannel-world');
        const afterRestart = '重连后收到的新消息';
        await typeAndSend(D.page, afterRestart, 'enter');
        for (const page of connectedPages) {
            await page.waitForFunction(text => {
                const rows = window.__project.game.cloudSession.chat.view('世界', 100);
                return rows.at(-1)?.text === text && rows.filter(m => m.id === rows.at(-1).id).length === 2;
            }, afterRestart);
            await page.waitForFunction(text => window.__project.game.hud.getComponentsInChildren('cc.Label')
                .some(label => label.node.name === 'MessageText' && label.node.activeInHierarchy && label.string === text), afterRestart);
        }
        await D.page.waitForFunction(() => window.__project.game.chatHud.draft === '');
        await D.page.screenshot({ path: path.join(outputDir, '13-reconnect-world-1280.png'), clip: await chatBox(D.page) });
        console.log('PASS Chat 8/8: same message ID across a real server restart renders on both reconnected clients');
        assert.deepEqual(errors, [], 'Unexpected browser errors: ' + JSON.stringify(errors));
    } finally {
        await browser?.close().catch(() => {});
        await Promise.all([stopProcess(webProc), stopProcess(backendProc)]);
        try {
            if (created) await admin.query('DROP DATABASE ??', [schema]);
        } finally {
            await admin.end();
        }
    }
}

main().catch(err => {
    console.error('CHAT BROWSER TEST FAILED:', err);
    process.exit(1);
});
