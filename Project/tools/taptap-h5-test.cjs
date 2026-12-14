const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { once } = require('node:events');
const { spawn } = require('node:child_process');
const { chromium, devices } = require('playwright');

const root = path.resolve(process.argv[2]);
const prefix = '/v/0123456789abcdef/';
const previousRoot = process.argv[4] && path.resolve(process.argv[4]);
const previousPrefix = '/previous-player/';
const offlineQuery = '?test=1';
const offlineSaveKey = 'project.qa.economy.v1';
const unlearned = {gongsha:0,cisha:0,liehuo:0,kaitian:0,zhuri:0};
const mime = {
    '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css',
    '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp',
    '.ico': 'image/x-icon', '.wav': 'audio/wav', '.mp3': 'audio/mpeg',
    '.ttf': 'font/ttf', '.svg': 'image/svg+xml',
};
const server = http.createServer((req, res) => {
    const name = new URL(req.url, 'http://localhost').pathname;
    const previous = previousRoot && name.startsWith(previousPrefix);
    const directory = previous ? previousRoot : root;
    const relative = name === '/favicon.ico' ? 'favicon.ico' :
        previous ? (decodeURIComponent(name.slice(previousPrefix.length)) || 'index.html') :
        name.startsWith(prefix) ? (decodeURIComponent(name.slice(prefix.length)) || 'index.html') : '';
    const file = path.resolve(directory, relative);
    const stat = relative && file.startsWith(directory + path.sep) && fs.statSync(file, { throwIfNoEntry: false });
    if (!stat || !stat.isFile()) {
        res.writeHead(404).end();
        return;
    }
    res.writeHead(200, {
        'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
        'Content-Length': stat.size,
        'Content-Security-Policy': "script-src 'self'; object-src 'none'",
    });
    fs.createReadStream(file).pipe(res);
});

async function ready(page, id = 'mengzhong') {
    await page.waitForFunction(map => window.__demoReady && window.__project?.game.map.id === map,
        id, { timeout: 45000 });
    assert.equal(await page.locator('#taptap-startup').isHidden(), true);
}

async function checkFieldPopupsWithoutCanvasId(page) {
    const state = await page.evaluate(async () => {
        const g = window.__project.game;
        const original = document.getElementById;
        document.getElementById = function(id) {
            return id === 'GameCanvas' ? null : original.call(this, id);
        };
        try {
            await g.randomScroll.activate();
            const purchaseOpen = g.randomScroll.purchaseOpen;
            const purchaseScale = g.randomScroll.panel.scale.x;
            g.randomScroll.close();
            g.deathRecovery.show();
            return { purchaseOpen, purchaseScale, recoveryOpen: g.deathRecovery.root.active,
                recoveryScale: g.deathRecovery.panel.scale.x };
        } finally {
            document.getElementById = original;
            g.randomScroll.close();
            g.deathRecovery.hide();
        }
    });
    assert.ok(state.purchaseOpen && state.recoveryOpen);
    assert.ok(state.purchaseScale > 0 && Number.isFinite(state.purchaseScale));
    assert.ok(state.recoveryScale > 0 && Number.isFinite(state.recoveryScale));
    console.log('PASS random scroll purchase and death recovery layout without a GameCanvas DOM id');
}

async function checkSkillPage(page, expected) {
    const result = await page.evaluate(async () => {
        const g=window.__project.game;
        if(g.popups.state.page!=='skills')g.openNavigationPage('skills');
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        const labels=g.popups.root.getComponentsInChildren('cc.Label')
            .filter(l=>l.node.activeInHierarchy && l.node.name.startsWith('SkillLevel-'));
        return {levels:g.economy.snapshot.skills,
            plaques:Object.fromEntries(labels.map(l=>[l.node.name.slice('SkillLevel-'.length),l.string]))};
    });
    assert.deepEqual(result.levels,expected);
    assert.deepEqual(result.plaques,Object.fromEntries(Object.entries(expected)
        .map(([id,level])=>[id,level?'Lv.'+level+' / 4':'未学习'])));
}

async function tapSkillControl(page,name) {
    const point=await page.evaluate(async name=>{
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        const g=window.__project.game;
        const target=g.popups.root.getComponentsInChildren('cc.UITransform').find(t=>t.node.activeInHierarchy&&t.node.name===name);
        if(!target)throw Error('Missing control '+name);
        const box=target.getBoundingBoxToWorld(),cam=g.canvas.getComponent('cc.Canvas').cameraComponent;
        const screen=cam.worldToScreen({x:box.center.x,y:box.center.y,z:0});
        const canvas=document.querySelector('canvas'),rect=canvas.getBoundingClientRect();
        return [rect.left+screen.x*rect.width/canvas.width,rect.top+(1-screen.y/canvas.height)*rect.height];
    },name);
    await page.touchscreen.tap(...point);
}

async function checkFirstLearn(page) {
    const before=await page.evaluate(()=>{
        const e=window.__project.game.economy;
        if(e.skillRequirement('cisha')!=='角色20级解锁')throw Error('Missing Cisha level gate');
        for(let i=0;i<100 && e.characterLevel<20;i++){
            if(!e.claimKill('first-skill-qa-'+i,0,'womaForestTemple','womaLeader'))throw Error('Missing test reward');
        }
        if(e.characterLevel!==20)throw Error('Expected level 20 before learning Cisha');
        return e.wallet;
    });
    await checkSkillPage(page,unlearned);
    await tapSkillControl(page,'SkillHeader-cisha');
    await page.waitForFunction(()=>window.__project.game.popups.skills.snapshot().expanded==='cisha');
    await tapSkillControl(page,'SkillAction-cisha');
    await page.waitForFunction(()=>window.__project.game.economy.level('cisha')===1);
    const learned={...unlearned,cisha:1};
    await checkSkillPage(page,learned);
    assert.deepEqual(await page.evaluate(()=>window.__project.game.economy.wallet),{gold:before.gold-800,yuanbao:before.yuanbao-8});
    await page.reload();
    await ready(page);
    await checkSkillPage(page,learned);
    console.log('PASS level-20 Cisha learned through its button with the correct payment and restored on reload');
}

async function checkPriorPlayer(browser,base) {
    const page=await browser.newPage({...devices['Pixel 7']});
    try {
        await page.goto(new URL(previousPrefix+offlineQuery,base).href);
        await ready(page);
        const levels={gongsha:3,cisha:2,liehuo:1,kaitian:0,zhuri:1};
        const original=await page.evaluate(({levels,key})=>{
            const e=window.__project.game.economy;
            e.transaction(s=>{s.gold=5_000_000;s.yuanbao=10_000;s.experienceMilli=100_000_000*1000;});
            for(const [id,rank] of Object.entries(levels))while(e.level(id)<rank)e.upgradeSkill(id);
            return {raw:localStorage.getItem(key),economy:e.snapshot};
        },{levels,key:offlineSaveKey});
        assert.ok(original.raw);
        await checkSkillPage(page,levels);
        await page.goto(base+offlineQuery);
        await ready(page);
        await checkSkillPage(page,levels);
        assert.equal(await page.evaluate(key=>localStorage.getItem(key),offlineSaveKey),original.raw);
        assert.deepEqual(await page.evaluate(()=>window.__project.game.economy.snapshot),original.economy);
        console.log('PASS previous TapTap player resumes all five saved skill ranks and byte-identical progress',levels);
    } finally {await page.close();}
}

async function check(browser, base, mode) {
    const page = await browser.newPage({ ...devices['Pixel 7'] });
    const problems = [];
    const prefixUrl = new URL(base);
    page.on('pageerror', error => problems.push(error.message));
    page.on('console', message => { if (message.type() === 'error') problems.push(message.text()); });
    page.on('requestfailed', request => {
        if (request.failure().errorText !== 'net::ERR_ABORTED') problems.push(request.url());
    });
    page.on('request', request => {
        const url = new URL(request.url());
        if (url.protocol === 'blob:' && url.origin === prefixUrl.origin) return;
        if (url.origin !== prefixUrl.origin || url.pathname.endsWith('.wasm') ||
            !(url.pathname.startsWith(prefix) || url.pathname === '/favicon.ico')) problems.push(url.href);
    });
    page.on('response', response => { if (response.status() >= 400) problems.push(response.url()); });
    try {
        if (mode !== 'normal') {
            await page.addInitScript(mode => {
                const blocked = () => { throw new DOMException('Denied by the test WebView', 'SecurityError'); };
                if(mode!=='webgl1')Object.defineProperty(window, 'localStorage', { get: blocked });
                if (mode === 'memory') {
                    Object.defineProperty(window, 'sessionStorage', { get: blocked });
                    Object.defineProperty(window, 'caches', { get: blocked });
                }
                history.replaceState = blocked;
                window.WebGL2RenderingContext = undefined;
                window.WebAssembly = undefined;
            }, mode);
        }
        await page.goto(base+offlineQuery);
        await ready(page);
        assert.equal(await page.title(), '小刀开天');
        const copy = await page.evaluate(() => {
            const labels = __project.game.canvas.getComponentsInChildren('cc.Label');
            return [document.body.innerText, ...labels.filter(l => l.node.activeInHierarchy).map(l => l.string)].join('\n');
        });
        assert.doesNotMatch(copy, /当前版本仅(?:用于|供)|战斗测试/);
        assert.equal(await page.getByRole('button', { name: '重置资源', includeHidden: true }).count(), 0);
        if (mode !== 'normal') {
            assert.equal(await page.evaluate(() => !!document.getElementById('GameCanvas').getContext('webgl')), true);
        }
        const initial = await page.evaluate(() => window.__project.game.economy.wallet);
        assert.deepEqual(initial,{gold:0,yuanbao:0});
        const starter=await page.evaluate(()=>{
            const g=window.__project.game,e=g.economy,s=e.snapshot;
            return {level:e.characterLevel,vip:e.vip,shown:g.topHud.vipLabel.string,visible:g.topHud.vipBadge.activeInHierarchy,
                xp:e.totalExperience,gear:['weapon','outfit','bloodstone'].map(slot=>g.equipmentStore.get(slot).name),
                equipped:Object.keys(s.equipped).sort(),enhancements:s.instances.map(i=>i.enhancement),stone:e.stone};
        });
        assert.deepEqual(starter,{level:1,vip:0,shown:'VIP 0',visible:false,xp:0,gear:['木剑','布衣','原生血晶'],
            equipped:['outfit','weapon'],enhancements:[0,0],stone:1});
        console.log('PASS TapTap fresh character:',mode,JSON.stringify({...initial,...starter}));
        await checkSkillPage(page,unlearned);
        const enabled=await page.evaluate(()=>{
            const b=window.__project.game.battle;
            return {gongsha:b.gongshaEnabled,cisha:b.cishaEnabled,liehuo:b.enabled.liehuo,kaitian:b.enabled.kaitian,zhuri:b.enabled.zhuri};
        });
        assert.ok(Object.values(enabled).every(v=>v===false));
        if(mode==='normal'&&process.argv[3]){
            fs.mkdirSync(process.argv[3],{recursive:true});
            await page.screenshot({path:path.join(process.argv[3],'新角色技能页.png')});
        }
        await page.evaluate(()=>window.__project.game.popups.close());
        const before = await page.evaluate(() => {
            const e=window.__project.game.economy; e.transaction(s=>{s.gold=1250;});return e.wallet.gold;
        });
        await page.evaluate(() => window.__project.game.switchMap('squareForest', { gold: 500, yuanbao: 0 }, true));
        await ready(page, 'squareForest');
        if (mode === 'normal') await checkFieldPopupsWithoutCanvasId(page);
        await page.evaluate(() => window.__project.game.returnToMengzhong());
        await ready(page);
        const current = await page.evaluate(() => window.__project.game.economy.wallet.gold);
        assert.equal(current, before - 500);
        await page.reload();
        await ready(page);
        assert.equal(await page.evaluate(() => window.__project.game.economy.wallet.gold),
            mode === 'memory' ? initial.gold : current);
        await checkSkillPage(page,unlearned);
        if(mode==='normal')await checkFirstLearn(page);
        assert.deepEqual(problems, []);
        console.log('PASS startup, travel and reload:', mode);
    } catch (error) {
        throw new Error(mode + ' ' + JSON.stringify(problems), { cause: error });
    } finally {
        await page.close();
    }
}

async function checkRetry(browser, base) {
    const page = await browser.newPage({ ...devices['Pixel 7'] });
    try {
        const pattern = '**/taptap-player.*.js';
        await page.route(pattern, route => route.fulfill({ status: 503 }));
        await page.goto(base+offlineQuery);
        await page.getByText('游戏加载失败（H5-SCRIPT）').waitFor({ timeout: 10000 });
        await page.unroute(pattern);
        await page.getByRole('button', { name: '点击重试' }).tap();
        await page.waitForURL(url => url.pathname === new URL(base).pathname && url.searchParams.has('_u'));
        await ready(page);
        console.log('PASS visible startup failure and retry');
    } finally {
        await page.close();
    }
}

async function gameplay(base, output) {
    const atlasCount = fs.readdirSync(root, { recursive: true }).filter(file => file.endsWith('.atlas')).length;
    for (const test of ['loading', 'streaming', 'startup-recovery']) {
        const script = path.join(__dirname, 'mobile-' + test + '-test.cjs');
        const child = spawn(process.execPath, [script], {
            env: { ...process.env, QA_URL: base, MOBILE_QA_OUTPUT: output, EXPECTED_ATLASES: String(atlasCount) },
            stdio: 'inherit',
            windowsHide: true,
        });
        const [code] = await once(child, 'exit');
        assert.equal(code, 0, test + ' gameplay verification failed');
    }
}

async function run() {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port + prefix;
    try {
        const browser = await chromium.launch({
            channel: 'chrome',
            args: ['--no-proxy-server', '--enable-unsafe-swiftshader'],
        });
        try {
            for (const mode of ['normal','webgl1','session','memory']) await check(browser, base, mode);
            if(previousRoot)await checkPriorPlayer(browser,base);
            await checkRetry(browser, base);
        } finally {
            await browser.close();
        }
        if (process.argv[3]) await gameplay(base, path.resolve(process.argv[3]));
    } finally {
        server.close();
    }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
