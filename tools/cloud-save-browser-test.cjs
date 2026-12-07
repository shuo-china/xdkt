// Run two independent browser profiles against the extracted uploads. Only the test pages receive a TapTap adapter.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {once}=require('node:events');
const {chromium}=require('playwright');
const [oldDir,newDir,output,previousRelease]=process.argv.slice(2).map(p=>path.resolve(p));
const packed=new Set([oldDir,newDir,previousRelease].filter(root=>root&&
    fs.readdirSync(root).some(name=>name.startsWith('taptap-config.'))));
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json',
    '.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.ico':'image/x-icon','.ttf':'font/ttf','.mp3':'audio/mpeg','.wav':'audio/wav'};
const server=http.createServer((req,res)=>{
    const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),formal=previousRelease&&name.startsWith('/formal/');
    const old=name.startsWith('/previous/')||formal;
    const root=formal?previousRelease:old?oldDir:newDir,prefix=formal?'/formal/':old?'/previous/':'/game/';
    const file=path.resolve(root,name.startsWith(prefix)?name.slice(prefix.length)||'index.html':'favicon.ico');
    const stat=file.startsWith(root+path.sep)&&fs.statSync(file,{throwIfNoEntry:false});
    if(!stat?.isFile()){res.writeHead(404).end();return;}
    const headers={'Content-Length':stat.size,'Content-Type':mime[path.extname(file)]||'application/octet-stream'};
    if(packed.has(root))headers['Content-Security-Policy']="script-src 'self'; object-src 'none'";
    res.writeHead(200,headers);fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
});
const accounts=new Map(),events=[],errors=[];
const pages=[];
let seq=0;
async function mount(browser,width=390,mode='normal',user='A'){
    const context=await browser.newContext({viewport:{width,height:width===320?568:844},hasTouch:true,deviceScaleFactor:1});
    const state={user,offline:false,readFailure:false,writeError:0};
    await context.exposeFunction('archiveTransport',async ({op,opt,data,now})=>{
        if(state.offline)throw Error('offline');
        if(!accounts.has(state.user))accounts.set(state.user,new Map());
        const space=accounts.get(state.user);
        if(op==='getArchiveList')return {saves:[...space.values()].map(({raw,...rest})=>rest)};
        const old=opt.archiveUUID&&space.get(opt.archiveUUID);
        if(op==='getArchiveData'){
            if(state.readFailure)throw Error('archive data temporarily unavailable');
            assert.ok(old&&old.fileId===opt.archiveFileId);return {raw:old.raw};
        }
        if(op==='deleteArchive'){assert.ok(old);space.delete(old.uuid);events.push({user:state.user,op,uuid:old.uuid,at:now});return {};}
        if(state.writeError)return {errno:state.writeError};
        if(op==='updateArchive')assert.ok(old,'UUID must belong to the current account');
        const uuid=old?.uuid||'00000000-0000-4000-8000-'+String(++seq).padStart(12,'0'),fileId='file-'+(++seq);
        space.set(uuid,{uuid,fileId,raw:data,...opt.archiveMetaData,createdTime:old?.createdTime||Math.floor(now/1000),modifiedTime:Math.floor(now/1000)});
        events.push({user:state.user,op,uuid,empty:data==='{}',at:now});return {uuid,fileId};
    });
    await context.addInitScript(mode=>{
        if(!location.pathname.startsWith('/game/'))return;
        const backing=window.localStorage,clock=window.sessionStorage,now=Date.now.bind(Date);
        Date.now=()=>now()+Number(clock.getItem('qa.clock')||0);
        window.advanceSaveTestClock=delta=>clock.setItem('qa.clock',String(Number(clock.getItem('qa.clock')||0)+delta));
        if(mode!=='normal')for(const key of ['localStorage','sessionStorage'])
            Object.defineProperty(window,key,{get(){throw new DOMException('Storage unavailable','SecurityError');}});
        const files=new Map();
        const fs={writeFile:o=>{files.set(o.filePath,o.data);o.success({});},readFile:o=>o.success({data:files.get(o.filePath)}),
            unlink:o=>{files.delete(o.filePath);o.success?.({});}};
        if(mode==='files'){
            const prefix='mock-tap-file:';
            fs.readdirSync=base=>Object.keys(backing).filter(k=>k.startsWith(prefix+base+'/')).map(k=>k.slice(prefix.length+base.length+1));
            fs.writeFileSync=(p,data)=>backing.setItem(prefix+p,data);
            fs.readFileSync=p=>{const v=backing.getItem(prefix+p);if(v===null)throw Error('No such file');return v;};
            fs.renameSync=(a,b)=>{fs.writeFileSync(b,fs.readFileSync(a));backing.removeItem(prefix+a);};
            fs.unlinkSync=p=>backing.removeItem(prefix+p);
        }
        const manager={};
        for(const op of ['createArchive','updateArchive','getArchiveList','getArchiveData','deleteArchive'])manager[op]=o=>{
            const {success,fail,...opt}=o;
            const data=files.get(opt.archiveFilePath);
            window.archiveTransport({op,opt,data,now:Date.now()}).then(result=>{
                if(result.errno)fail({errno:result.errno,errMsg:'injected platform error'});
                else if(op==='getArchiveData'){const filePath='tapfile://tmp/'+opt.archiveFileId;files.set(filePath,result.raw);success({filePath});}
                else success(result);
            },e=>fail({errMsg:String(e)}));
        };
        window.tap={env:{USER_DATA_PATH:'tapfile://usr'},getFileSystemManager:()=>fs,getCloudSaveManager:()=>manager};
    },mode);
    const page=await context.newPage();
    pages.push(page);
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,350));});
    page.on('pageerror',e=>errors.push(String(e)));return {context,page,state};
}
const ready=p=>p.waitForFunction(()=>window.__demoReady&&window.__project?.game?.economy,null,{timeout:90000});
const profile=p=>p.evaluate(()=>{const e=__project.game.economy;return {level:e.characterLevel,xp:e.snapshot.experienceMilli,gold:e.wallet.gold,diamonds:e.wallet.yuanbao,skills:e.snapshot.skills};});
const advance=(p,n)=>p.evaluate(delta=>window.advanceSaveTestClock(delta),n);
const reconnect=p=>p.evaluate(()=>window.dispatchEvent(new Event('online')));
async function tap(p,name){
    await p.waitForFunction(name=>__project.game.hud.getComponentsInChildren('cc.UITransform').some(t=>t.node.name===name&&t.node.activeInHierarchy),name,{timeout:12000});
    const point=await p.evaluate(async name=>{
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const g=__project.game,t=g.hud.getComponentsInChildren('cc.UITransform').find(t=>t.node.name===name&&t.node.activeInHierarchy);
        if(!t)throw Error('Missing '+name);
        const b=t.getBoundingBoxToWorld(),v=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen({x:b.center.x,y:b.center.y,z:0});
        const c=document.querySelector('canvas'),r=c.getBoundingClientRect();return [r.left+v.x*r.width/c.width,r.top+(1-v.y/c.height)*r.height];
    },name);await p.touchscreen.tap(...point);
}
const label=(p,name)=>p.evaluate(name=>__project.game.hud.getComponentsInChildren('cc.Label').find(l=>l.node.name===name&&l.node.activeInHierarchy)?.string,name);
const waitStatus=(p,state)=>p.waitForFunction(state=>__project.game.cloudSession.status===state,state,{timeout:18000});
const waitToast=(p,message,detail='')=>p.waitForFunction(({message,detail})=>{
    const root=__project.game.messages.root;
    return root.activeInHierarchy&&root.getChildByName('ToastMessage').getComponent('cc.Label').string===message&&
        root.getChildByName('ToastDetail').getComponent('cc.Label').string===detail;
},{message,detail},{timeout:18000});
const settingsLayouts=[];
async function checkSettings(p,cloud){
    await p.waitForFunction(()=>window.__project?.game?.soundSettings?.settingsPage.activeInHierarchy);
    const layout=await p.evaluate(()=>{
        const game=__project.game,popup=game.soundSettings,home=popup.settingsPage;
        const entry=home.getChildByName('CloudSaveEntry'),gift=home.getChildByName('GiftCodeEntry');
        const card=popup.template.panel,height=card.getComponent('cc.UITransform').height;
        const camera=game.canvas.getComponent('cc.Canvas').cameraComponent,center=card.worldPosition;
        const tip=camera.worldToScreen({x:center.x,y:center.y+height*card.worldScale.y,z:center.z});
        const canvas=document.querySelector('canvas'),px=(tip.y-camera.worldToScreen(center).y)*canvas.getBoundingClientRect().height/canvas.height;
        return {width:innerWidth,height,cssHeight:px,supported:game.cloudSession.supportsCloud,
            labels:entry?.getComponentsInChildren('cc.Label').map(l=>l.string)??[],
            titleY:entry?.getChildByName('SaveEntryTitle')?.position.y,
            cloudEntry:!!entry,cloudPage:!!popup.cloudPage,giftDivider:!!gift?.getComponent('cc.Graphics'),
            recovery:!!home.getChildByName('LocalRecover')||home.getComponentsInChildren('cc.Label').some(label=>label.string==='找回本机角色'),
            rows:['MuteToggle','GiftCodeEntry','CloudSaveEntry','GameAnnouncementEntry'].map(name=>home.getChildByName(name)).filter(n=>n?.activeInHierarchy).map(n=>n.position.y)};
    });
    assert.equal(layout.supported,cloud);assert.equal(layout.cloudEntry,cloud);assert.equal(layout.cloudPage,cloud);
    assert.equal(layout.giftDivider,true);assert.deepEqual(layout.labels,cloud?['存档管理']:[]);
    if(cloud)assert.equal(layout.titleY,0);
    assert.equal(layout.recovery,false);
    const count=3+Number(cloud);
    assert.deepEqual(layout.rows,Array.from({length:count},(_,i)=>-56+((count-1)/2-i)*216));
    assert.ok(layout.height>(count-1)*216);
    assert.ok(layout.cssHeight>0);settingsLayouts.push(layout);return layout;
}
async function settings(p){await tap(p,'SettingsButton');await checkSettings(p,true);await tap(p,'CloudSaveEntry');}

async function startupPrompt(p,gold){
    const dialog=p.getByRole('dialog',{name:'发现云备份'});
    await dialog.getByText(gold.toLocaleString('en-US'),{exact:true}).waitFor({timeout:90000});
    assert.equal(await p.evaluate(()=>!!window.__demoReady),false);
    assert.equal(await p.locator('#taptap-startup').isVisible(),true);
    return dialog;
}

async function chooseGold(dialog,gold){
    const radios=dialog.getByRole('radio');
    if(await radios.count())await dialog.getByRole('radio',{name:new RegExp('金币 '+gold.toLocaleString('en-US')+' ·')}).check();
}
async function publish(p){
    for(let i=0;i<4;i++){
        await advance(p,180000);
        await p.evaluate(()=>__project.game.cloudSession.manual());
        if(await p.evaluate(()=>__project.game.cloudSession.status==='已备份'))return;
    }
    throw Error('Backup did not verify: '+await p.evaluate(()=>__project.game.cloudSession.status));
}
async function restore(p,gold,cancel=false){
    await p.waitForFunction(()=>!__project.game.cloudSession.working);
    await tap(p,'CloudRestore');
    const dialog=p.getByRole('dialog',{name:'从云端恢复'});
    await dialog.getByText(gold.toLocaleString('en-US'),{exact:true}).waitFor();
    await chooseGold(dialog,gold);
    assert.equal(await p.evaluate(()=>__project.game.soundSettings.root.getComponent('cc.UIOpacity').opacity),0);
    if(cancel){await p.getByRole('button',{name:'返回',exact:true}).click();return;}
    await p.getByRole('button',{name:'恢复到本机'}).click();
    await p.waitForFunction(value=>window.__demoReady&&__project.game.economy.wallet.gold===value,gold,{timeout:90000});
}
async function run(){
    fs.mkdirSync(output,{recursive:true});server.listen(0,'127.0.0.1');await once(server,'listening');
    const base='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--no-proxy-server']});
    try{
        const T=await mount(browser,390,'normal','timer-only'),t=T.page;await t.goto(base+'/game/');await ready(t);
        await t.evaluate(()=>__project.game.economy.transaction(s=>{s.gold=31415;return true;}));
        const feedback=await mount(browser,390,'normal','manual-feedback'),f=feedback.page;
        await f.goto(base+'/game/');await ready(f);
        await f.evaluate(()=>__project.game.economy.transaction(s=>{s.gold=15926;return true;}));
        await settings(f);
        const checkSaveFields=()=>f.evaluate(()=>__project.game.soundSettings.cloudPage.children.map(n=>n.getComponent('cc.Label')?.string).filter(v=>v!==undefined));
        assert.deepEqual(await checkSaveFields(),['最近备份　—','云档号　'+[...accounts.get('manual-feedback').keys()][0].slice(-6)]);
        assert.deepEqual(await f.evaluate(()=>__project.game.soundSettings.cloudPage.children.map(n=>n.name)),
            ['CloudTime','CloudId','CloudBackup','CloudRestore','UndoCloudRestore','SaveBack']);
        await tap(f,'CloudRestore');await waitToast(f,'从云端恢复失败','当前账号尚无云备份。');
        await tap(f,'CloudBackup');await waitToast(f,'已安排备份，稍后上传');
        assert.equal(events.filter(row=>row.user==='manual-feedback'&&!row.empty).length,0);
        await advance(f,61000);await reconnect(f);await waitToast(f,'备份成功');await waitStatus(f,'已备份');
        await f.waitForFunction(()=>__project.game.soundSettings.cloudTime.string!=='最近备份　—');
        assert.equal(events.filter(row=>row.user==='manual-feedback'&&!row.empty).length,1);
        await f.waitForFunction(()=>!__project.game.messages.root.activeInHierarchy);
        await f.screenshot({path:path.join(output,'存档管理-390.png')});
        await f.evaluate(()=>{window.sameRestorePage=true;});
        await restore(f,15926);await waitToast(f,'从云端恢复成功');
        assert.equal(await f.evaluate(()=>window.sameRestorePage),true);
        await tap(f,'CloudBackup');await waitToast(f,'备份成功');
        assert.equal(events.filter(row=>row.user==='manual-feedback'&&!row.empty).length,1);
        feedback.state.offline=true;
        await tap(f,'CloudRestore');await waitToast(f,'从云端恢复失败','暂时无法读取云备份，请检查网络后重试。');
        feedback.state.offline=false;
        feedback.state.writeError=400008;
        await f.evaluate(()=>__project.game.economy.transaction(s=>{s.gold+=7;return true;}));
        await advance(f,61000);
        await tap(f,'CloudBackup');await waitToast(f,'备份失败','TapTap 云存档服务暂不可用，请稍后重试。（400008）');
        assert.equal((await profile(f)).gold,15933);
        assert.equal(events.filter(row=>row.user==='manual-feedback'&&!row.empty).length,1);
        await f.screenshot({path:path.join(output,'备份平台失败-390.png')});
        feedback.state.writeError=0;
        await publish(f);
        assert.equal(events.filter(row=>row.user==='manual-feedback'&&!row.empty).length,2);
        await feedback.context.close();
        const A=await mount(browser),a=A.page;await a.goto(base+'/previous/');await ready(a);
        await a.evaluate(()=>__project.game.economy.transaction(s=>{s.gold=54321;s.experienceMilli=3210000;return true;}));
        const previous=await profile(a),oldText=await a.evaluate(()=>localStorage.getItem('project.economy.v1'));
        await a.goto(base+'/game/');await ready(a);
        assert.equal(await a.locator('.cloud-role-panel').count(),0);const migrated=await profile(a);
        assert.deepEqual({...migrated,level:previous.level},previous);
        assert.equal(await a.evaluate(()=>localStorage.getItem('project.economy.v1')),oldText);
        await tap(a,'SettingsButton');await checkSettings(a,true);await a.screenshot({path:path.join(output,'设置入口-390.png')});
        await tap(a,'CloudSaveEntry');await advance(a,61000);await reconnect(a);await waitStatus(a,'已备份');
        await a.screenshot({path:path.join(output,'云存档已备份-390.png')});
        const B=await mount(browser,320),b=B.page;await b.goto(base+'/game/');
        const startup=await startupPrompt(b,54321);
        assert.equal(await startup.locator('tr').count(),5);
        assert.equal(await b.evaluate(()=>Object.keys(localStorage).some(k=>k.endsWith('.project.player.progress'))),false);
        await b.screenshot({path:path.join(output,'进游戏前恢复确认-320.png')});
        await startup.getByRole('button',{name:'开始新角色'}).click();
        await ready(b);assert.equal((await profile(b)).gold,0);
        const [stillBackedUp]=accounts.get('A').values();
        assert.equal(JSON.parse(JSON.parse(stillBackedUp.raw).records['project.economy.v1']).gold,54321);
        await settings(b);await restore(b,54321,true);assert.equal((await profile(b)).gold,0);
        await restore(b,54321);await waitToast(b,'从云端恢复成功');assert.deepEqual(await profile(b),migrated);
        await settings(b);await waitStatus(b,'已备份');await b.screenshot({path:path.join(output,'换机恢复-320.png')});
        await b.evaluate(()=>__project.game.economy.transaction(s=>{s.gold+=8;return true;}));
        await publish(b);
        await B.context.close();
        await a.evaluate(()=>__project.game.economy.transaction(s=>{s.gold+=20;return true;}));
        await publish(a);
        const amounts=()=>[...accounts.get('A').values()].filter(s=>s.raw!=='{}').map(s=>JSON.parse(JSON.parse(s.raw).records['project.economy.v1']).gold);
        assert.ok(amounts().includes(54329)&&amounts().includes(54341));
        assert.equal((await profile(a)).gold,54341);
        await a.reload();await ready(a);assert.equal((await profile(a)).gold,54341);
        await settings(a);await a.waitForFunction(()=>!__project.game.cloudSession.working);
        await tap(a,'CloudRestore');
        const remote=a.getByRole('dialog',{name:'从云端恢复'});await remote.getByText('54,329',{exact:true}).waitFor();
        assert.equal(await remote.getByRole('radio').count(),2);await chooseGold(remote,54329);
        await a.screenshot({path:path.join(output,'手动云端恢复-390.png')});
        await a.getByRole('button',{name:'恢复到本机'}).click();
        await a.waitForFunction(()=>window.__demoReady&&__project.game.economy.wallet.gold===54329,null,{timeout:90000});
        await a.screenshot({path:path.join(output,'已恢复角色-390.png')});
        A.state.user='B';await a.reload();await ready(a);assert.equal((await profile(a)).gold,0);
        assert.ok([...accounts.get('B').values()].every(row=>row.raw==='{}'));
        A.state.user='A';await a.reload();await ready(a);assert.equal((await profile(a)).gold,54329);
        const C=await mount(browser,1280),c=C.page;await c.goto(base+'/game/');
        const desktopStartup=await startupPrompt(c,54329);
        await c.screenshot({path:path.join(output,'进游戏前恢复确认-1280.png')});
        await chooseGold(desktopStartup,54329);await desktopStartup.getByRole('button',{name:'恢复到本机'}).click();await ready(c);
        assert.deepEqual(await profile(c),await profile(a));
        await c.reload();await ready(c);assert.equal((await profile(c)).gold,54329);
        assert.equal(await c.getByRole('dialog').count(),0);await settings(c);
        await waitStatus(c,'已备份');await c.screenshot({path:path.join(output,'云存档-1280.png')});
        const D=await mount(browser,390,'files','files-account'),d=D.page;await d.goto(base+'/game/');await ready(d);
        assert.equal(await d.evaluate(()=>__project.game.cloudSession.durable),true);
        await d.evaluate(()=>__project.game.economy.transaction(s=>{s.gold=9123;return true;}));
        await d.reload();await ready(d);assert.equal((await profile(d)).gold,9123);
        await settings(d);await advance(d,65000);await reconnect(d);await waitStatus(d,'已备份');
        assert.ok([...accounts.get('files-account').values()].some(x=>x.raw!=='{}'));
        const E=await mount(browser,320,'memory'),e=E.page;await e.goto(base+'/game/');
        await (await startupPrompt(e,54329)).getByRole('button',{name:'开始新角色'}).click();await ready(e);
        assert.equal(await e.evaluate(()=>__project.game.cloudSession.durable),false);E.state.offline=true;
        await e.evaluate(()=>__project.game.economy.transaction(s=>{s.gold+=11;return true;}));
        await settings(e);assert.match(await e.evaluate(()=>__project.game.cloudSession.warning),/进度可能丢失/);
        await c.evaluate(()=>__project.game.economy.transaction(s=>{s.gold+=37;return true;}));
        await publish(c);
        E.state.offline=false;await reconnect(e);await restore(e,54366);
        await e.waitForFunction(()=>window.__demoReady&&__project.game.economy.wallet.gold===54366,null,{timeout:90000});
        await E.context.close();await C.context.close();
        // A cold start must verify the account even when the device still has a valid role.
        D.state.offline=true;await d.reload();
        await d.getByText('请联网确认当前 TapTap 账号后重试。',{exact:true}).waitFor({timeout:90000});
        assert.equal(await d.evaluate(()=>!!window.__demoReady),false);
        assert.equal(await d.getByRole('button',{name:'导出存档'}).isVisible(),false);
        const expectedOffline=errors.filter(m=>m.includes('Forest initialization failed')&&m.includes('联网确认'));
        assert.equal(expectedOffline.length,1);
        errors.splice(errors.indexOf(expectedOffline[0]),1);
        D.state.offline=false;await d.getByRole('button',{name:'重新加载'}).click();await ready(d);
        assert.equal((await profile(d)).gold,9123);
        await D.context.close();
        let starterBesideLegacy=null;
        if(previousRelease){
            const F=await mount(browser,390,'normal','prior-release'),f=F.page;await f.goto(base+'/previous/');await ready(f);
            await f.evaluate(()=>__project.game.economy.transaction(s=>{s.gold=45678;return true;}));
            const legacy=await f.evaluate(()=>localStorage.getItem('project.economy.v1'));
            await f.goto(base+'/formal/');await ready(f);
            const signed=await profile(f),envelope=await f.evaluate(()=>localStorage.getItem('project.player.progress'));
            assert.equal(signed.level,1);assert.equal(signed.gold,0);
            await f.goto(base+'/game/');await ready(f);
            assert.deepEqual(await profile(f),signed);
            assert.deepEqual(await f.evaluate(()=>[localStorage.getItem('project.player.progress'),localStorage.getItem('project.economy.v1')]),[envelope,legacy]);
            assert.equal(await f.evaluate(()=>__project.game.cloudSession.hasOldRole()),true);
            await settings(f);
            assert.equal(await f.evaluate(()=>__project.game.soundSettings.cloudPage.getChildByName('RecoverOldRole')),null);
            await f.reload();await ready(f);
            assert.deepEqual(await profile(f),signed);
            assert.deepEqual(await f.evaluate(()=>[localStorage.getItem('project.player.progress'),localStorage.getItem('project.economy.v1')]),[envelope,legacy]);
            starterBesideLegacy={atUpgrade:signed,afterReload:await profile(f),recoveryEntryAbsent:true,legacyAndFormalBytesPreserved:true};
            await f.evaluate(()=>__project.game.economy.transaction(s=>{s.gold=120;}));
            await publish(f);
            await f.evaluate(()=>__project.game.economy.transaction(s=>{s.gold=4567;}));
            await settings(f);await restore(f,120);
            await settings(f);
            assert.equal(await f.evaluate(()=>__project.game.soundSettings.cloudPage.getChildByName('RecoverOldRole')),null);
            await tap(f,'UndoCloudRestore');
            const undo=f.getByRole('dialog',{name:'撤销云恢复'});
            await undo.getByText('4,567',{exact:true}).waitFor();
            await undo.getByRole('button',{name:'使用这份进度'}).click();
            await f.waitForFunction(()=>window.__demoReady&&__project.game.economy.wallet.gold===4567);
            starterBesideLegacy.undoRestoreGold=(await profile(f)).gold;
            await F.context.close();
        }
        await t.waitForFunction(()=>__project.game.cloudSession.status==='已备份',null,{timeout:75000});
        const automatic=events.filter(row=>row.user==='timer-only');
        const dataWrite=automatic.find(row=>!row.empty);
        const automaticDelayMs=dataWrite.at-automatic[0].at;assert.ok(automaticDelayMs>=60000);
        const timerSlot=accounts.get('timer-only').get(dataWrite.uuid);
        await T.context.close();
        assert.equal(JSON.parse(JSON.parse(timerSlot.raw).records['project.economy.v1']).gold,31415);
        // Carry two genuine, independent old saves through the once-only cloud cleanup.
        const existing={...stillBackedUp,name:'xdkt_account_v1'};
        const legacy={...timerSlot,name:'xdkt_device_v1_old'};
        accounts.set('legacy-two',new Map([[existing.uuid,existing],[legacy.uuid,legacy]]));
        const L=await mount(browser,390,'normal','legacy-two'),l=L.page;
        await l.goto(base+'/game/');const legacyStartup=await startupPrompt(l,31415);
        assert.equal(await legacyStartup.getByRole('radio').count(),2);
        await legacyStartup.getByRole('button',{name:'开始新角色'}).click();await ready(l);
        await settings(l);await restore(l,31415,true);assert.equal((await profile(l)).gold,0);
        await restore(l,31415);
        assert.equal(accounts.get('legacy-two').get(existing.uuid).raw,existing.raw);
        assert.equal(accounts.get('legacy-two').get(legacy.uuid).raw,legacy.raw);
        await L.context.close();
        for(const width of [390,320,1280]){
            const ordinary=await browser.newContext({viewport:{width,height:width===320?568:844},hasTouch:true});
            if(width===320)await ordinary.addInitScript(()=>{window.tap={};});
            const p=await ordinary.newPage();p.on('pageerror',err=>errors.push(String(err)));
            await p.goto(base+'/game/');await ready(p);
            if(width===1280){
                await p.evaluate(()=>__project.game.economy.transaction(s=>{s.gold=41;return true;}));
                await p.reload();await ready(p);
                assert.equal((await profile(p)).gold,41);
            }
            await tap(p,'SettingsButton');const compact=await checkSettings(p,false);
            const full=settingsLayouts.find(row=>row.supported&&row.width===width);
            assert.ok(compact.cssHeight<full.cssHeight);
            await p.screenshot({path:path.join(output,'无云存档设置-'+width+'.png')});
            assert.equal(await label(p,'MuteState'),undefined);
            assert.equal(await label(p,'MuteLabel'),'声音开启');
            await tap(p,'MuteToggle');
            assert.equal(await label(p,'MuteLabel'),'声音关闭');
            await tap(p,'MuteToggle');
            assert.equal(await label(p,'MuteLabel'),'声音开启');
            await tap(p,'GiftCodeEntry');await p.waitForFunction(()=>__project.game.soundSettings.giftPage.activeInHierarchy);
            await p.keyboard.press('Escape');await checkSettings(p,false);
            await p.keyboard.press('Escape');await tap(p,'SettingsButton');await checkSettings(p,false);
            await ordinary.close();
        }
        await A.context.close();
        assert.deepEqual(errors,[]);
        const G=await mount(browser,390,'normal','files-account'),g=G.page;
        G.state.readFailure=true;await g.goto(base+'/game/');
        await g.getByText('暂时无法读取云备份，请重新加载。',{exact:true}).waitFor({timeout:90000});
        assert.equal(await g.evaluate(()=>!!window.__demoReady),false);
        assert.equal(await g.evaluate(()=>Object.keys(localStorage).some(k=>k.endsWith('.project.player.progress'))),false);
        G.state.readFailure=false;await g.getByRole('button',{name:'重新加载'}).click();
        const mobileStartup=await startupPrompt(g,9123);
        await g.screenshot({path:path.join(output,'进游戏前恢复确认-390.png')});
        await mobileStartup.getByRole('button',{name:'恢复到本机'}).click();await ready(g);
        assert.equal((await profile(g)).gold,9123);
        await g.evaluate(()=>{
            const prefix='project.taptap.v1.'+localStorage.getItem('project.taptap.v1.last-account')+'.project.player.progress';
            localStorage.setItem(prefix,'broken fixture');localStorage.setItem(prefix+'.backup','broken fixture');localStorage.setItem(prefix+'.history','broken fixture');
        });
        await g.reload();await g.getByRole('button',{name:'导出存档'}).waitFor();
        assert.equal(await g.getByRole('button',{name:'找回旧档',exact:true,includeHidden:true}).count(),0);
        assert.equal(await g.locator('.loading-percent').isVisible(),false);
        assert.equal(await g.locator('.cloud-role-panel').count(),0);
        await g.screenshot({path:path.join(output,'存档读取失败-390.png')});
        const pending=g.waitForEvent('download');await g.getByRole('button',{name:'导出存档'}).click();
        assert.equal((await pending).suggestedFilename(),'小刀开天-存档备份.json');
        await g.getByRole('button',{name:'从云端恢复'}).click();await g.getByRole('button',{name:'恢复到本机'}).click();
        await g.waitForFunction(()=>window.__demoReady&&__project.game.economy.wallet.gold===9123,null,{timeout:90000});
        assert.ok(await g.evaluate(()=>Object.keys(localStorage).some(k=>k.includes('.damaged.')&&localStorage.getItem(k).includes('broken fixture'))));
        const expectedSaveDiagnostics=errors.filter(message=>message.includes('Forest initialization failed')&&
            /本机存档无法读取|暂时无法读取云备份/.test(message));
        assert.deepEqual(errors,expectedSaveDiagnostics);
        fs.writeFileSync(path.join(output,'browser-results.json'),JSON.stringify({adapter:'TapTap callback contract simulator',old:previous,migrated,
            startupRestore:true,startupSkipPreservesCloud:true,startupReadFailureRetry:true,localFirstOnReload:true,explicitCloudRestore:true,canceledRestoreKeepsLocal:true,offlineAccountVerification:true,ordinaryLocalOnly:true,independentDeviceBackups:true,oldCloudSlotsPreserved:true,crossDevice:true,conflictGold:54329,accountIsolation:true,platformFileReloadGold:9123,
            settingsLayouts,manualBackupFeedback:true,sameSaveRestoreFeedback:true,restoreFailureReasons:true,automaticOnReconnect:true,automaticDelayMs,automaticGold:31415,memoryConflictRestoreGold:54366,
             starterBesideLegacy,damagedExportAndManualRepair:true,events,expectedSaveDiagnostics,unexpectedErrors:errors.filter(x=>!expectedSaveDiagnostics.includes(x))},null,2));
        console.log('PASS 26→new, Settings taps, backup, multiple Chrome profiles, divergent saves, account isolation, durable platform files, offline/reconnect, memory-only conflict recovery, 320/390/1280');
    }catch(error){
        for(const page of pages)if(!page.isClosed())console.error('Observed page',await page.evaluate(()=>({
            saveError:window.__project?.game?.soundSettings?.cloudError,url:location.pathname,ready:!!window.__demoReady,screen:document.body.innerText.slice(-550),
            keys:Object.keys(localStorage).filter(k=>k.startsWith('project.')),cloud:!!window.tap,
        })).catch(()=>null));
        console.error('Browser errors',errors.slice(-6),'cloud calls',events);
        throw error;
    }finally{await browser.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
