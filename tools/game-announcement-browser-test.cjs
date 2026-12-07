const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const config=require('../assets/resources/data/game-announcement.json');
const out='E:/game/outputs/announcement-in-game-20261205';fs.mkdirSync(out,{recursive:true});
const origin=process.env.PROJECT_TEST_ORIGIN||'http://127.0.0.1:9400';
const ready=(p,fn,arg)=>p.waitForFunction(fn,arg,{timeout:22000});
async function tap(p,name){
 const point=await p.evaluate(async name=>{
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const g=__project.game,t=g.hud.getComponentsInChildren('cc.UITransform').find(t=>t.node.name===name&&t.node.activeInHierarchy);
  if(!t)throw Error('Missing '+name);
  const b=t.getBoundingBoxToWorld(),v=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen({x:b.center.x,y:b.center.y,z:0});
  const c=document.querySelector('canvas'),r=c.getBoundingClientRect();return [r.left+v.x*r.width/c.width,r.top+(1-v.y/c.height)*r.height];
 },name);
 if(p.viewportSize().width<600)await p.touchscreen.tap(...point);else await p.mouse.click(...point);
}
async function mount(browser,width,height,cloud){
 const ctx=await browser.newContext({viewport:{width,height},isMobile:width<600,hasTouch:width<600});
 if(cloud)await ctx.addInitScript(()=>{
  const success=o=>o?.success?.({});
  window.tap={env:{USER_DATA_PATH:'tapfile://usr'},getFileSystemManager:()=>({writeFile:success,readFile:success,unlink:success}),getCloudSaveManager:()=>({getArchiveList:o=>o.success({saves:[]}),getArchiveData:success,createArchive:success,updateArchive:success})};
 });
 const p=await ctx.newPage();const errors=[];p.on('pageerror',err=>errors.push(err.message));
 try{
 await p.goto(origin+'/?map=mengzhong');await ready(p,()=>window.__demoReady&&__project.game.economyReady);
 await tap(p,'SettingsButton');
 await ready(p,()=>__project.game.soundSettings?.settingsPage.activeInHierarchy);
 const rows=await p.evaluate(()=>{
  const s=__project.game.soundSettings.settingsPage,lookup=n=>s.getChildByName(n),cloud=lookup('CloudSaveEntry');
  return {hasCloud:!!cloud,arrow:!!cloud?.getChildByName('SaveChevron'),last:s.children.at(-1).name,
    labels:s.getChildByName('GameAnnouncementEntry').getComponentsInChildren('cc.Label').map(l=>l.string)};
 });
 assert.deepEqual(rows,{hasCloud:cloud,arrow:false,last:'GameAnnouncementEntry',labels:['\u6e38\u620f\u516c\u544a']});
 if(cloud&&width===390)await p.screenshot({path:out+'/settings.png'});
 await tap(p,'GameAnnouncementEntry');
 await ready(p,()=>__project.game.soundSettings.announcement.root.activeInHierarchy);
 const ui=await p.evaluate(()=>{
  const s=__project.game.soundSettings,a=s.announcement;
  const chunks=a.content.node.children.filter(n=>n.name.startsWith('AnnouncementPlainText'));
  const partGaps=chunks.slice(1).map((n,i)=>chunks[i].position.y-n.position.y-
    chunks[i].getComponent('cc.Label').string.split('\n').length*60);
  const labels=Object.fromEntries(a.root.getComponentsInChildren('cc.Label').map(l=>[l.node.name,l.string]));
  const bbox=n=>n.getComponent('cc.UITransform').getBoundingBoxToWorld();
  const card=bbox(s.template.panel),v=a.viewport,tr=v.getComponent('cc.UITransform');
  const vh=tr.height*v.worldScale.y,txt={height:vh,yMin:v.worldPosition.y-vh/2};
  const foot=bbox(a.footer.getChildByName('AnnouncementQqNumber'));
  return{labels,partGaps,heading:s.template.heading.string,fit:txt.yMin>foot.yMax&&foot.yMin>card.yMin,view:txt.height,
    card:[card.width,card.height],scrollMax:a.scroller.getMaxScrollOffset().y,
    badge:!!a.root.getChildByName("AnnouncementLatestBadge")?.getComponent("cc.Graphics"),
    divider:a.footer.getChildByName("AnnouncementFooterDivider")?.getComponent("cc.UITransform").height,
    titleOffset:a.content.node.getChildByName("AnnouncementArticleTitle").position.y,headerLift:a.root.position.y,headerGap:a.headerHeight,paperWidth:a.viewport.getComponent("cc.UITransform").width,
    badgeDateDelta:a.root.getChildByName("AnnouncementLatestBadge").worldPosition.y-a.root.getChildByName("AnnouncementDate").worldPosition.y,
    qqPixels:a.footer.getChildByName("AnnouncementQqIcon").getComponent("cc.Sprite")?.spriteFrame?.originalSize.width};
 });
 assert.equal(ui.heading,'\u6e38\u620f\u516c\u544a');
 assert.equal(ui.labels.AnnouncementArticleTitle.replace(/\n/g,''),config.title);
 assert.equal(ui.labels.AnnouncementDate,config.date);
 assert.equal(Object.entries(ui.labels).filter(([name])=>name.startsWith('AnnouncementPlainText')).map(([,value])=>value).join('\n').replace(/\n/g,''),config.body.replace(/\n/g,''));
 assert.equal(ui.labels.AnnouncementQqNumber,config.qqGroup||'\u5f85\u516c\u5e03');
 const parts=Object.entries(ui.labels).filter(([name])=>name.startsWith('AnnouncementPlainText')).map(([,value])=>value).join('\n');
 assert.equal(parts.includes('\n\n'),config.body.includes('\n\n'));
 assert.deepEqual(parts.split('\n').filter(line=>/^[123]\./.test(line)).map(line=>line.slice(0,2)),['1.','2.','3.']);assert.deepEqual(ui.partGaps,[18,18]);
 assert(!ui.labels.AnnouncementPlainText.split("\n").some(line=>/^[，。！？、；：）】》」』]/.test(line)));assert(ui.fit,JSON.stringify(ui));assert(ui.badge&&Math.abs(ui.divider-2.8)<.01&&ui.headerLift===12&&ui.paperWidth===798&&ui.headerGap>=80&&ui.titleOffset===-9&&Math.abs(ui.badgeDateDelta)<.01&&ui.qqPixels===279,JSON.stringify(ui));
 if(cloud&&width===390)await p.screenshot({path:out+'/announcement.png'});
 if(cloud&&width===390){
  await p.evaluate(()=>{
    const g=__project.game;
    g.soundSettings.close();g.soundSettings.destroy();g.soundSettings=null;
    const load=g.load.bind(g);
    g.load=(name,type)=>name==='data/game-announcement'
     ?Promise.resolve({json:{date:'12 月 6 日',title:'自定义公告 '+ '长标题'.repeat(35),body:'  保留  空格\r\n\r\n第二段 <b>不解析</b>\n\n'+'很长的公告正文 '.repeat(110),qqGroup:'123456789'}})
     :load(name,type);
  });
  await tap(p,'SettingsButton');await ready(p,()=>__project.game.soundSettings?.settingsPage.activeInHierarchy);
  await tap(p,'GameAnnouncementEntry');
  const custom=await p.evaluate(()=>{
    const a=__project.game.soundSettings.announcement;
    const label=name=>a.root.getComponentsInChildren('cc.Label').find(l=>l.node.name===name).string;
    const before=a.scroller.getScrollOffset().y,footer=a.footer.worldPosition.y,max=a.scroller.getMaxScrollOffset().y;
    const g=__project.game,canvas=document.querySelector("canvas"),r=canvas.getBoundingClientRect();
    const w=a.viewport.worldPosition,v=g.canvas.getComponent("cc.Canvas").cameraComponent.worldToScreen(w);
    const point={x:r.left+v.x*r.width/canvas.width,y:r.top+(1-v.y/canvas.height)*r.height};
    return {before,max,footer,point,
      title:label('AnnouncementArticleTitle'),text:label('AnnouncementPlainText'),group:label('AnnouncementQqNumber')};
  });
  assert(custom.title.startsWith('自定义公告 ')&&custom.title.includes('\n'));
  assert(custom.text.startsWith('  保留  空格\n\n第二段 <b>不解析</b>'));
  assert.equal(custom.group,'123456789');assert(custom.max>0);
  const cdp=await ctx.newCDPSession(p),{x,y}=custom.point;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:y+46}]});
  for(let d=0;d<=112;d+=14){
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+46-d}]});
   await p.waitForTimeout(18);
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await p.waitForFunction(before=>__project.game.soundSettings.announcement.scroller.getScrollOffset().y>before+12,custom.before);
  assert.equal(await p.evaluate(()=>__project.game.soundSettings.announcement.footer.worldPosition.y),custom.footer);
  await p.screenshot({path:out+'/announcement-scrolling.png'});
 }
 await tap(p,'ModalClose');
 await ready(p,()=>__project.game.soundSettings.settingsPage.activeInHierarchy);
 await tap(p,'ModalClose');
 await ready(p,()=>!__project.game.soundSettings.root.activeInHierarchy);
 assert.deepEqual(errors,[],JSON.stringify(errors));
 console.log('PASS',width,height,{cloud,...ui});
 }finally{await ctx.close();}
}
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});try{
 for(const v of [[390,844,true],[320,568,true],[390,844,false],[1280,900,false]])await mount(b,...v);
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
