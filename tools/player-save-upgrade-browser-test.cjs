// Run the extracted release ZIPs and a compiled next-format fixture on one static origin.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {once} = require('node:events');
const {chromium} = require('playwright');

const [general, platform, next, output] = process.argv.slice(2).map(p => path.resolve(p));
const browserChannel = process.env.PLAYER_SAVE_BROWSER || 'chrome';
const prefix = '/v/ab0123456789cdef/';
const mounts = [[prefix,general], ['/platform/game/',platform], ['/next/',next], ['/',general]];
const mime = {'.html':'text/html; charset=utf-8','.json':'application/json','.js':'application/javascript',
    '.css':'text/css','.ttf':'font/ttf','.wasm':'application/wasm','.webp':'image/webp',
    '.png':'image/png','.jpg':'image/jpeg','.mp3':'audio/mpeg','.wav':'audio/wav','.ico':'image/x-icon'};
const server = http.createServer((req,res) => {
    const url = new URL(req.url,'http://localhost');
    if (url.pathname === '/blank') { res.writeHead(200,{'Content-Type':'text/html'}).end('<title>QA</title>'); return; }
    const [mount,dir] = mounts.find(([base]) => url.pathname.startsWith(base));
    const file = path.resolve(dir, decodeURIComponent(url.pathname.slice(mount.length)) || 'index.html');
    const stat = file.startsWith(dir + path.sep) && fs.statSync(file,{throwIfNoEntry:false});
    if (!stat || !stat.isFile()) { res.writeHead(404).end(); return; }
    res.writeHead(200,{'Content-Type':mime[path.extname(file)] || 'application/octet-stream',
        'Content-Length':stat.size,'Cache-Control':'no-cache'});
    fs.createReadStream(file).on('error',() => res.destroy()).pipe(res);
});
const main = 'project.player.progress', backup = main+'.backup', checkpoint = main+'.before-upgrade';
const historical = {'project.economy.v1':'{truncated', 'project.inventory.v1':'{"version":1,"quantities":{"old":99}}',
    'project.combat':'{"enabled":{"cisha":false}}', 'project.equipment':'{"weapon":"old-qa-weapon"}',
    'project.player.save':fs.readFileSync(path.join(__dirname,'fixtures/player-save-v1.json'),'utf8').trim(),
    'project.player.save.backup':'truncated preview backup'};
const ready = page => page.waitForFunction(() => window.__demoReady && window.__project?.game.map.id === 'mengzhong',
    null, {timeout:90000});
const raw = (page,key) => page.evaluate(k => localStorage.getItem(k), key);
const state = page => page.evaluate(() => __project.game.economy.snapshot);
const saveCopy = page => page.evaluate(keys => Object.fromEntries(keys.map(k => [k,localStorage.getItem(k)])),
    [main,backup,checkpoint]);

async function visit(page,url) {
    await page.bringToFront();
    await page.goto(url);
    await ready(page);
}
async function buyStone(page) {
    await page.evaluate(() => __project.game.popups.openTownFunction('bloodstone',{origin:'npc'}));
    const pos = await page.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const g = __project.game, button = g.popups.bloodstoneUpgrade.action;
        const box = button.getComponent('cc.UITransform').getBoundingBoxToWorld();
        const p = g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen({x:box.center.x,y:box.center.y,z:0});
        const canvas = document.querySelector('canvas'), rect = canvas.getBoundingClientRect();
        return [rect.left+p.x*rect.width/canvas.width, rect.top+(1-p.y/canvas.height)*rect.height];
    });
    await page.mouse.click(...pos);
    await page.waitForFunction(() => __project.game.economy.stone === 2);
}
async function earnForestReward(page,origin) {
    await page.evaluate(async()=>{
        const world=__project.game.worldMap;
        await world.open();await world.select('newborn-forest');
    });
    await page.waitForFunction(()=>__project.game.worldMap.destination.currentPreview?.texture?.isValid);
    const point=await page.evaluate(async()=>{
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const g=__project.game, node=g.worldMap.destination.confirmButton;
        const box=node.getComponent('cc.UITransform').getBoundingBoxToWorld();
        const screen=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen({x:box.center.x,y:box.center.y,z:0});
        const canvas=document.querySelector('canvas'), rect=canvas.getBoundingClientRect();
        return [rect.left+screen.x*rect.width/canvas.width,rect.top+(1-screen.y/canvas.height)*rect.height];
    });
    await page.mouse.click(...point);
    await page.waitForFunction(()=>window.__demoReady && __project.game.map.id==='squareForest',null,{timeout:90000});
    assert.deepEqual(await page.evaluate(()=>__project.game.economy.wallet),{gold:0,yuanbao:0});
    // Re-enter at the map's standard spawn to make the keyboard combat route repeatable.
    await page.goto(origin+'/?map=squareForest');
    await page.waitForFunction(() => window.__demoReady && __project.game.map.id==='squareForest',null,{timeout:90000});
    const until = Date.now()+90000;
    while(Date.now()<until) {
        const motion = await page.evaluate(() => {
            const game=__project.game, b=game.battle, h=b.hero;
            if(game.economy.totalExperience>0) return 'earned';
            const animals=b.units.filter(u=>u.hp>0&&(u.kind==='deer'||u.kind==='sheep'));
            if(h.target>=0 || !animals.length) return null;
            const close=(x,y)=>animals.some(u=>Math.hypot(x-u.x,y-u.y)<h.alert-.5);
            if(close(h.x,h.y)) return null;
            const walkable=(x,y)=>Math.abs(x)+h.radius<game.map.width/2 && Math.abs(y)+h.radius<game.map.height/2
                && b.canOccupy(x,y,h.radius) && game.map.obstacles.every(o=>Math.hypot(x-o.x,y-o.y)>=h.radius+o.radius);
            const moves=[[1,0,'ArrowRight'],[-1,0,'ArrowLeft'],[0,1,'ArrowUp'],[0,-1,'ArrowDown']];
            const queue=[[0,0,null]], seen=new Set(['0,0']);
            for(let n=0;n<queue.length;n++) {
                const [i,j,first]=queue[n], x=h.x+.8*i, y=h.y+.8*j;
                if(first && close(x,y)) return first;
                for(const [di,dj,key] of moves) {
                    const id=[i+di,j+dj].join(',');
                    if(seen.has(id)||!walkable(x+.8*di,y+.8*dj)||!walkable(x+.4*di,y+.4*dj))continue;
                    seen.add(id);queue.push([i+di,j+dj,first||key]);
                }
            }
            return null;
        });
        if(motion==='earned')break;
        if(motion)await page.keyboard.down(motion);
        await page.waitForTimeout(motion?225:375);
        if(motion)await page.keyboard.up(motion);
    }
    assert.ok(await page.evaluate(()=>__project.game.battle.kills>0 && __project.game.economy.totalExperience>0));
    await page.evaluate(()=>__project.game.returnToMengzhong());
    await ready(page);
}
async function exportAndCompare(page, expected) {
    const pending = page.waitForEvent('download');
    await page.getByRole('button',{name:'导出存档'}).click();
    const download = await pending;
    assert.equal(download.suggestedFilename(),'小刀开天-存档备份.json');
    const stream = await download.createReadStream(), chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    assert.deepEqual(JSON.parse(Buffer.concat(chunks).toString('utf8')), expected);
}
async function run() {
    fs.mkdirSync(output,{recursive:true});
    for (const [,dir] of mounts) assert.ok(fs.existsSync(path.join(dir,'index.html')),dir);
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    const origin = 'http://127.0.0.1:'+server.address().port;
    let browser;
    try {
        browser = await chromium.launch({channel:browserChannel,args:['--no-proxy-server','--enable-unsafe-swiftshader']});
        const ctx = await browser.newContext({viewport:{width:390,height:844}});
        const problems = [], expectedFailure = new Set();
        ctx.on('page', p => {
            p.on('pageerror', error => problems.push(error.message));
            p.on('console', entry => {
                if (entry.type() === 'error' && !(expectedFailure.has(p) && entry.text().includes('Forest initialization failed')))
                    problems.push(entry.text());
            });
            p.on('response', r => { if(r.status()>=400) problems.push(r.status()+' '+r.url()); });
        });
        const first = await ctx.newPage();
        await first.goto(origin+'/blank');
        await first.evaluate(old => { for(const [k,v] of Object.entries(old)) localStorage.setItem(k,v); }, historical);
        await visit(first, origin+'/');
        const fresh = await state(first);
        assert.deepEqual(fresh.skills,{gongsha:0,cisha:0,liehuo:0,kaitian:0,zhuri:0});
        assert.deepEqual([fresh.gold,fresh.yuanbao,fresh.vip,fresh.stone,fresh.experienceMilli,fresh.instances.length],[0,0,0,1,0,2]);
        const starter=await first.evaluate(()=>{
            const g=__project.game, hud=g.topHud, worn=g.equipmentStore, s=g.economy.snapshot;
            return {level:g.economy.characterLevel,vipLabel:hud.vipLabel.string,visible:hud.vipBadge.activeInHierarchy,
                levelLabel:hud.levelAmount.string.replace(/^Lv /,''),gold:hud.values.gold,diamonds:hud.values.yuanbao,
                gear:['weapon','outfit','bloodstone'].map(slot=>worn.get(slot).name),
                weapon:s.instances.find(i=>i.instanceId===s.equipped.weapon).enhancement,
                outfit:s.instances.find(i=>i.instanceId===s.equipped.outfit).enhancement,
                bloodstoneEnhancement:worn.get('bloodstone').detail?.enhancement??0,stone:g.economy.stoneItem.id};
        });
        assert.deepEqual(starter,{level:1,vipLabel:'VIP 0',visible:true,levelLabel:'1',gold:0,diamonds:0,
            gear:['木剑','布衣','原生血晶'],weapon:0,outfit:0,bloodstoneEnhancement:0,stone:'recovery-stone-tier-01-20261104'});
        await first.screenshot({path:path.join(output,'fresh-player-390.png')});
        await first.evaluate(()=>__project.game.openNavigationPage('equipment'));
        assert.deepEqual(await first.evaluate(()=>__project.game.popups.root.getComponentsInChildren('cc.Label')
            .filter(l=>l.node.activeInHierarchy && /^\+\d+$/.test(l.string)).map(l=>l.string)),[]);
        await first.screenshot({path:path.join(output,'fresh-equipment-390.png')});
        await first.evaluate(()=>__project.game.popups.close());
        await first.reload();await ready(first);
        assert.deepEqual(await state(first),fresh);
        assert.equal(await first.evaluate(() => __project.game.combatSettings.enabled.cisha),true);
        await earnForestReward(first,origin);
        const firstReward=await state(first);
        assert.ok(firstReward.gold>0 && firstReward.experienceMilli>0);
        // Settle a test boss through the real reward rules, so upgrades spend earned currency.
        const gemsBefore=await first.evaluate(()=>{
            const e=__project.game.economy;
            if(!e.claimKill('qa-upgrade-boss',0,'womaForestTemple','womaLeader'))throw Error('Missing boss reward');
            return e.wallet.yuanbao;
        });
        await buyStone(first);
        assert.equal((await state(first)).yuanbao,gemsBefore-80);
        await first.evaluate(() => {
            const g = __project.game, e = g.economy;
            e.enhance(e.equipped.weapon);
            e.upgradeSkill('gongsha');
            g.combatSettings.setEnabled('cisha', false);
        });
        const earned = await state(first), oldRaw = await raw(first,main);
        const oldData = JSON.parse(oldRaw);
        assert.ok(earned.experienceMilli > 0 && earned.instances.find(i => i.instanceId===earned.equipped.weapon).enhancement===1);
        assert.equal(earned.skills.gongsha,1);
        assert.ok(Object.keys(earned.spawns).some(key=>key.startsWith('squareForest|')));
        assert.equal(await raw(first,backup),oldRaw);
        assert.equal(await raw(first,checkpoint),null);
        for(const [k,v] of Object.entries(historical)) assert.equal(await raw(first,k),v);
        console.log('PASS fresh launch with damaged prelaunch progress, stone button, enhancement, rewards and settings');
        await visit(first,origin+prefix);
        assert.equal(await raw(first,main),oldRaw);
        const oldTab = first;
        const platformPage = await ctx.newPage();
        await visit(platformPage,origin+'/platform/game/');
        assert.deepEqual(await state(platformPage),earned);
        assert.equal(await raw(platformPage,main),oldRaw);
        assert.equal(await platformPage.evaluate(() => __project.game.combatSettings.enabled.cisha),false);
        await platformPage.close();
        console.log('PASS both shipping packages resume the exact save from another directory');

        const failedUpdate = await ctx.newPage();
        expectedFailure.add(failedUpdate);
        const beforeFailedUpdate = await saveCopy(oldTab);
        await failedUpdate.goto(origin+'/next/?qaSaveConversion=omit');
        await failedUpdate.getByText(/存档升级缺少已有数据/).waitFor({timeout:90000});
        assert.deepEqual(await saveCopy(failedUpdate),beforeFailedUpdate);
        await failedUpdate.close();
        console.log('PASS an incomplete migration preserves all original records without a new-character grant');

        const future = await ctx.newPage();
        await visit(future,origin+'/next/');
        const upgraded = JSON.parse(await raw(future,main));
        assert.equal(upgraded.version, oldData.version+1);
        assert.equal(await raw(future,checkpoint),oldRaw);
        assert.deepEqual(await state(future),{...earned,loadoutPreset:0});
        assert.equal(await future.evaluate(() => __project.game.combatSettings.enabled.cisha),false);
        assert.deepEqual(Object.keys(upgraded.records).sort(),Object.keys(oldData.records).sort());
        for(const key of Object.keys(oldData.records)) if(key !== 'project.economy.v1')
            assert.equal(upgraded.records[key],oldData.records[key]);
        const stale = await oldTab.evaluate(() => {
            try { __project.game.economy.spendTravelGold(25); return ''; } catch(e) { return String(e.message); }
        });
        assert.match(stale,/其他页面|另一窗口/);
        await future.evaluate(() => __project.game.economy.spendTravelGold(133));
        const spent = await state(future), after = await raw(future,main);
        assert.equal(spent.gold,earned.gold-133);
        assert.equal(await raw(future,backup),after);
        expectedFailure.add(oldTab);
        await oldTab.bringToFront();
        await oldTab.reload();
        await oldTab.getByText(/此存档来自较新的游戏版本/).waitFor({timeout:90000});
        assert.equal(await oldTab.evaluate(() => !!window.__demoReady),false);
        const protectedCopies=await saveCopy(oldTab);
        await exportAndCompare(oldTab, protectedCopies);
        assert.equal(await raw(oldTab,main),after);
        await oldTab.close();
        await future.bringToFront();
        await future.evaluate(k => localStorage.setItem(k,'{truncated main'),main);
        await future.reload();
        await ready(future);
        assert.deepEqual(await state(future),spent);
        assert.equal(await raw(future,main),after);
        assert.equal(await raw(future,backup),after);
        assert.equal(await raw(future,checkpoint),oldRaw);
        console.log('PASS actual compiled next format, checkpoint, stale tab, downgrade, export and mirror restore');

        const other = await browser.newContext({viewport:{width:320,height:568}});
        const damaged = await other.newPage();
        await damaged.goto(origin+'/blank');
        await damaged.evaluate(s => localStorage.setItem('project.economy.v1',JSON.stringify({...s,gold:999999})),earned);
        await visit(damaged,origin+'/platform/game/');
        assert.deepEqual(await damaged.evaluate(()=>__project.game.economy.wallet),{gold:0,yuanbao:0});
        await damaged.evaluate(([a,b]) => { localStorage.setItem(a,'damaged main');localStorage.setItem(b,'damaged backup'); },[main,backup]);
        const doubleBroken = await saveCopy(damaged);
        await damaged.reload();
        await damaged.getByText(/本地存档无法校验/).waitFor({timeout:90000});
        await exportAndCompare(damaged,doubleBroken);
        assert.deepEqual(await saveCopy(damaged),doubleBroken);
        assert.deepEqual(problems,[]);
        await other.close();
        const summary={browser:browserChannel,starter,freeFirstMap:true,firstForestExperience:firstReward.experienceMilli/1000,
            baseSchema:oldData.version,testUpdateSchema:upgraded.version,oldDataIsolated:true,
            sameOriginPaths:['/',prefix,'/platform/game/','/next/'],walletAfterUpgrade:{gold:earned.gold,diamonds:earned.yuanbao},
            stone:earned.stone,enhancement:1,gongsha:earned.skills.gongsha,experience:earned.experienceMilli/1000,spawnRecords:Object.keys(earned.spawns).length,
            laterPurchasePersisted:true,settingsPersisted:true,preUpgradeByteIdentical:true,incompleteMigrationPreserved:true,checkedExport:true,
            truncatedMainRestored:true,doubleCorruptionPreserved:true,unexpectedBrowserErrors:problems};
        fs.writeFileSync(path.join(output,'save-upgrade.json'),JSON.stringify(summary,null,2));
        console.log('PASS',JSON.stringify(summary));
    } finally {
        if(browser)await browser.close();
        server.close();
    }
}
run().catch(error => { console.error(error); process.exitCode=1; });
