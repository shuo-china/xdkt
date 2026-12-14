// Exercise two immutable releases on one origin, with an isolated pointer and browser cache.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

async function run() {
    const releases = path.resolve(process.env.DEMO_RELEASES_ROOT || path.join(__dirname, '../build/mobile-web'));
    const [first, second] = process.argv.slice(2);
    for (const id of [first, second]) assert.match(id, /^[a-f0-9]{16}$/);
    const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'h5-version-cache-'));
    const oldId = '000000000000000a', newId = '000000000000000b', sharedId = '0000000000000000';
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'h5-release-profile-'));
    let server, context;
    try {
        for (const [file, target] of [[oldId, first], [newId, second], [sharedId, sharedId]])
            fs.symlinkSync(path.join(releases, target), path.join(temporary, file), 'junction');
        const select = id => fs.writeFileSync(path.join(temporary, 'current.json'), JSON.stringify({ release: id }));
        select(oldId);
        const env = { ...process.env, PORT: '0', HOST: '127.0.0.1', DEMO_RELEASES_ROOT: temporary };
        delete env.DEMO_RELEASE; delete env.DEMO_BUILD_ROOT;
        server = spawn(process.execPath, [path.join(__dirname, 'serve.cjs')], { env, windowsHide: true });
        const [line] = await once(server.stdout, 'data');
        const origin = new URL(line.toString().trim().split(' ').at(-1)).origin;
        // An upgrade shares a user's disk cache across tabs. Incognito's small memory cache evicts
        // the old town assets partway through the new full-player download.
        context = await chromium.launchPersistentContext(profile,{channel:'chrome',headless:true,
            args:['--no-proxy-server','--enable-unsafe-swiftshader','--disk-cache-size=268435456'],
            viewport:{width:390,height:844},deviceScaleFactor:2});
        const issues = [];
        context.on('page', p => {
            p.on('pageerror', e => issues.push(e.message));
            p.on('response', r => {if (r.status() >= 400) issues.push(r.status() + ' ' + r.url());});
        });
        await context.addInitScript(() => performance.setResourceTimingBufferSize(4096));
        async function visit(page, id) {
            // The game signals readiness on a rendered frame. Activate the tab being opened.
            await page.bringToFront();
            await page.goto(origin + '/?map=mengzhong');
            await page.waitForFunction(() => window.__demoReady, null, {timeout:60000});
            assert.equal(new URL(page.url()).pathname, '/v/' + id + '/');
            return page.evaluate(async () => {
                const rows = performance.getEntries().filter(r => r.name.includes('/v/0000000000000000/'))
                    .map(r => ({url:r.name,body:r.encodedBodySize,wire:r.transferSize}));
                const name = 'project-game-assets:/v/0000000000000000/';
                if (window.prepareGameResources && await caches.has(name)) {
                    const measured = new Set(rows.map(row => row.url));
                    for (const request of await (await caches.open(name)).keys())
                        if (!measured.has(request.url)) rows.push({url:request.url,body:0,wire:0});
                }
                return rows;
            });
        }
        const oldPage = await context.newPage(), newPage = await context.newPage();
        const cold = await visit(oldPage,oldId);
        const coldUrls = new Set(cold.map(r => r.url));
        assert(cold.some(r => r.wire > 0 && r.url.includes('/engine/')), 'Missing engine download');
        assert(cold.some(r => r.wire > 0 && r.url.includes('/native/')), 'Missing shared artwork');
        select(newId);
        const next = await visit(newPage,newId);
        const overlap = next.filter(r => coldUrls.has(r.url));
        assert(overlap.length > 20, 'Expected shared startup assets on upgrade');
        assert(overlap.every(r => r.wire === 0), 'Identical assets downloaded again on upgrade');
        await oldPage.bringToFront();
        assert(await oldPage.evaluate(async () => {
            const map = window.__project.game.worldMap;
            if (!await map.open()) return false;
            await map.select('centipede-cave');
            const valid = !!map.destination?.currentPreview?.texture;
            map.close();
            return valid;
        }), 'Old tab failed to fetch its delayed map preview');
        select(oldId);
        const rollback = await visit(newPage,oldId);
        assert(rollback.filter(r => coldUrls.has(r.url)).every(r => r.wire === 0), 'Rollback reloaded shared bytes');
        assert.deepEqual(issues, []);
        const result = { first, second, distinctArtifacts:first!==second, coldSharedRequests:cold.length,
            reusedOnUpgrade:overlap.length, reusedEncodedBytes:overlap.reduce((n,r)=>n+r.body,0),
            oldTabPreview:true, rollback:true };
        if (process.env.MOBILE_QA_OUTPUT)
            fs.writeFileSync(path.join(process.env.MOBILE_QA_OUTPUT, 'cross-release.json'), JSON.stringify(result,null,2));
        console.log(JSON.stringify(result));
    } finally {
        if (context) await context.close();
        if (path.dirname(profile) === path.resolve(os.tmpdir()) && path.basename(profile).startsWith('h5-release-profile-'))
            fs.rmSync(profile,{recursive:true,force:true,maxRetries:3});
        if (server && server.exitCode === null) {const closed = once(server,'close'); server.kill(); await closed;}
        // Each directory entry is a junction to an immutable release. Unlink only the junction.
        for (const name of [oldId, newId, sharedId]) {
            const link = path.join(temporary,name);
            if (fs.existsSync(link)) fs.unlinkSync(link);
        }
        fs.rmSync(path.join(temporary,'current.json'),{force:true});
        fs.rmdirSync(temporary);
    }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
