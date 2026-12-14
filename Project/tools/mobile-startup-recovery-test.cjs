const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, devices } = require('playwright');

async function checkRecovery(browser, base, baseline = false) {
    const results = {};
    for (const mode of ['cache', 'manifest', 'network', 'resume']) {
        const page = await browser.newPage({ ...devices['Pixel 7'] });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        try {
            await page.addInitScript(mode => {
                const state = window.bootProbe = {
                    pageId: Math.random(), cacheOpened: false, repaired: false,
                    target: '', attempts: [], partial: 0, healthy: {}, repeated: [],
                };
                const fetchFile = window.fetch.bind(window);
                if (mode === 'cache') {
                    const original = CacheStorage.prototype.open;
                    CacheStorage.prototype.open = function (name) {
                        if (!name.startsWith('project-game-assets:')) return original.call(this, name);
                        state.cacheOpened = true;
                        return new Promise(() => {});
                    };
                }
                window.fetch = async (input, init) => {
                    const url = String(input);
                    if (mode === 'manifest' && /\/startup-assets\./.test(url)) {
                        state.attempts.push(init?.cache);
                        if (state.attempts.length === 1) return new Promise(() => {});
                        if (state.attempts.length === 2) return new Response('{');
                    }
                    if (mode === 'network' && /\/startup-assets\./.test(url)) {
                        const response = await fetchFile(input, init);
                        const blob = await response.blob();
                        // Delay the second half so the page can show manifest progress before any native file.
                        const half = Math.floor(blob.size / 2);
                        return new Response(new ReadableStream({ async start(controller) {
                            controller.enqueue(new Uint8Array(await blob.slice(0, half).arrayBuffer()));
                            await new Promise(resolve => setTimeout(resolve, 1200));
                            controller.enqueue(new Uint8Array(await blob.slice(half).arrayBuffer()));
                            controller.close();
                        } }), { headers: response.headers });
                    }
                    if (!url.includes('/native/')) return fetchFile(input, init);
                    if (!state.target && /\/detail-bold\.ttf$/.test(url)) state.target = url;
                    if (url !== state.target || mode === 'cache' || mode === 'manifest') {
                        if (state.healthy[url]) state.repeated.push(url);
                        state.healthy[url] = true;
                        return fetchFile(input, init);
                    }
                    state.attempts.push(init?.cache);
                    if (mode === 'network' && state.attempts.length === 1) {
                        return new Response(new ReadableStream({ start(controller) {
                            controller.enqueue(new Uint8Array([1]));
                        } }));
                    }
                    if (mode === 'network' && state.attempts.length === 2) return new Response('short');
                    if (mode === 'resume' && !state.repaired) return new Response('', { status: 503 });
                    return fetchFile(input, init);
                };
                const monitor = setInterval(() => {
                    if (Object.keys(state.healthy).length) return clearInterval(monitor);
                    const value = parseInt(document.querySelector('.loading-percent')?.textContent, 10);
                    if (value > 0) state.partial = value;
                }, 100);
            }, mode);
            await page.goto(base, { waitUntil: 'domcontentloaded' });
            const status = page.locator('.loading-status');
            const beforeId = await page.evaluate(() => bootProbe.pageId);
            if (baseline) {
                if (mode === 'cache') await page.waitForFunction(() => bootProbe.cacheOpened);
                else await page.waitForFunction(() => bootProbe.attempts.length > 0, null, { timeout: 65000 });
                if (mode === 'resume') await page.waitForFunction(() => document.querySelector('.loading-status')?.textContent.includes('失败'));
                else await page.waitForTimeout(5500);
                assert.equal(await page.evaluate(() => !!window.__demoReady), false);
            } else {
                if (mode === 'resume') {
                    await page.waitForFunction(
                        () => document.querySelector('.loading-status')?.textContent.includes('请检查网络后重试'),
                        null,
                        { timeout: 90000 }
                    );
                    const before = await page.evaluate(() => {
                        bootProbe.repaired = true;
                        return { count: Object.keys(bootProbe.healthy).length, percent: document.querySelector('progress').value };
                    });
                    assert.ok(before.count > 0 && before.percent > 0, 'The player must retain partial progress');
                    await page.locator('#taptap-startup').click();
                }
                await page.waitForFunction(() => window.__demoReady && window.__project?.game.map.id === 'mengzhong',
                    null, { timeout: 120000 });
                assert.equal(await page.locator('#taptap-startup').isHidden(), true);
                assert.equal(await page.evaluate(() => bootProbe.pageId), beforeId);
            }
            const result = await page.evaluate(() => {
                const { cacheOpened, attempts, partial, healthy, repeated } = bootProbe;
                return { cacheOpened, attempts, manifestProgress: partial, uniqueHealthy: Object.keys(healthy).length,
                    repeatedHealthy: repeated.length, ready: !!window.__demoReady };
            });
            result.status = await status.textContent();
            result.percent = await page.locator('.loading-percent').textContent();
            if (!baseline) {
                assert.deepEqual(errors, []);
                assert.equal(result.repeatedHealthy, 0);
                if (mode === 'cache') assert.equal(result.cacheOpened, true);
                if (mode === 'network') assert.ok(result.manifestProgress > 0);
                if (mode !== 'cache') {
                    assert.equal(result.attempts.length, mode === 'resume' ? 4 : 3);
                    assert.ok(result.attempts.slice(1).every(cache => cache === 'reload'));
                }
            }
            results[mode] = result;
            console.log(mode, JSON.stringify(result));
        } finally { await page.close(); }
    }
    return results;
}

module.exports = { checkRecovery };
if (require.main === module) (async () => {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--no-proxy-server', '--enable-unsafe-swiftshader'] });
    try {
        const result = await checkRecovery(browser, process.env.QA_URL || 'http://127.0.0.1:9400/', process.argv.includes('--baseline'));
        if (process.env.MOBILE_QA_OUTPUT) {
            fs.mkdirSync(process.env.MOBILE_QA_OUTPUT, { recursive: true });
            fs.writeFileSync(path.join(process.env.MOBILE_QA_OUTPUT, 'startup-recovery.json'), JSON.stringify(result, null, 2));
        }
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
