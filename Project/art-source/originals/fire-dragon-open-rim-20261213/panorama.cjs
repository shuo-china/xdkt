// Paired captures from two sealed H5 releases. No writes to game resources or saves.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {spawn}=require('node:child_process');
const {chromium}=require('playwright');
const project=path.resolve(__dirname,'../../..');
const dest=path.resolve(project,'../outputs',path.basename(__dirname),'panorama');
fs.mkdirSync(dest,{recursive:true});
const releases={before:'d8b6fdc577b04643',after:'905a84995f13434b'};
async function launchServer(release) {
 const proc=spawn(process.execPath,['tools/serve.cjs'],{cwd:project,env:{...process.env,PORT:'0',HOST:'127.0.0.1',DEMO_BUILD_ROOT:'',DEMO_RELEASE:release},windowsHide:true,stdio:['ignore','pipe','inherit']});
 const base=await new Promise((resolve,reject)=>{
  proc.stdout.on('data',b=>{const url=b.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];if(url)resolve(url);});
  proc.once('exit',()=>reject(new Error('server exit')));
 });
 return {base,proc};
}

const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
async function panorama(browser,phase) {
  const ref=require(phase==='before'?'./before.json':'./candidate.json'),s=ref.scene;
  const library=new Map();
  for(const t of [...s.floorChunks,...Object.values(s.assets)]){
    if(library.has(t.texture))continue;
    const file=path.join(project,'assets/resources',t.texture+'.png');
    assert.equal(digest(fs.readFileSync(file)),t.sha256,t.texture);
    library.set(t.texture,file);
  }
  const {base,proc}=await launchServer(releases[phase]);
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
  try{
    const pg=await ctx.newPage(),errors=[];
    pg.on('pageerror',e=>errors.push(String(e)));
    pg.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.text().startsWith('Panorama'))console.log(phase,m.text())});
    await pg.goto(base+'/?map=scorchingCanyon&test=1');
    await pg.waitForFunction(()=>window.__demoReady&&__project.game.minimap?.root.activeInHierarchy&&__project.game.economyReady&&document.querySelector('#game-loading')?.hidden!==false,null,{timeout:60000});
    const data=await pg.evaluate(()=>{
      const g=__project.game;g.enabled=false;
      const sc=g.sharedMapScene,col=g.canvas.getComponent('cc.Canvas').cameraComponent.clearColor;
      return {release:location.pathname.split('/')[2],revision:g.map.revision,registry:sc.data.registrySha256,
        dims:[g.map.width,g.map.height],source:[sc.data.sourceWidth,sc.data.sourceHeight],
        bg:[col.r,col.g,col.b],floor:sc.data.floorChunks.length,props:sc.data.props.length,count:sc.placements.length};
    });
    console.log(phase,data);
    assert.equal(data.release,releases[phase]);assert.equal(data.revision,ref.revision);
    assert.equal(data.registry,s.registrySha256);assert.equal(data.count,s.floorChunks.length+s.props.length);
    assert.deepEqual(data.dims,[360,216]);assert.deepEqual(data.source,[23040,13824]);
    await pg.route(base+'/__panorama/**',async route=>{
      const name=decodeURIComponent(new URL(route.request().url()).pathname.slice('/__panorama/'.length));
      if(!library.has(name))return route.abort();
      await route.fulfill({contentType:'image/png',path:library.get(name)});
    });
    const files={};
    await pg.exposeFunction('takeOutput',async(suffix,chunk,first)=>{
      assert(['-hd','-zoom',''].includes(suffix));
      const n=phase+suffix+'.jpg',bytes=Buffer.from(chunk,'base64');
      if(first)fs.writeFileSync(path.join(dest,n),bytes);else fs.appendFileSync(path.join(dest,n),bytes);
      files[n]=true;
    });
    const render=await pg.evaluate(async bg=>{
      const sc=__project.game.sharedMapScene;
      const canvas=document.createElement('canvas');
      const W=canvas.width=11520,H=canvas.height=6912;
      const g=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
      g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
      g.fillStyle='rgb('+bg.join(',')+')';g.fillRect(0,0,W,H);
      const ratio=W/(sc.data.sourceWidth*sc.data.displayScale);
      const list=sc.placements.map((p,order)=>({...p,order})).sort((a,b)=>
        Number(b.ground)-Number(a.ground)||(a.ground?0:b.depth-a.depth)||a.order-b.order);
      const all=new Map();
      let floorCount=0,objectCount=0,behind=0,cropped=0;
      const fetchArt=async key=>{
        if(!all.has(key))all.set(key,fetch('/__panorama/'+key).then(r=>r.blob()).then(b=>createImageBitmap(b)));
        return all.get(key);
      };
      const ordered=[];
      for(const p of list){
        if(p.animation||p.visualBleed||p.angle||p.flip)throw Error(p.texture);
        const ww=p.w*ratio,hh=p.h*ratio;
        const dx=W/2+p.x*ratio-p.ax*ww,dy=H/2-p.y*ratio-(1-p.ay)*hh;
        if(dx>=W||dy>=H||dx+ww<=0||dy+hh<=0){cropped++;continue}
        if(!p.id)floorCount++;else if(p.ground)behind++;else objectCount++;
        ordered.push({key:p.texture,x:Math.round(dx),y:Math.round(dy),w:Math.round(dx+ww)-Math.round(dx),h:Math.round(dy+hh)-Math.round(dy)});
      }
      const keys=[...new Set(ordered.map(p=>p.key))];
      for(let i=0;i<keys.length;i+=16)await Promise.all(keys.slice(i,i+16).map(fetchArt));
      for(const {key,x,y,w,h} of ordered)g.drawImage(await all.get(key),x,y,w,h);
      for(const k of keys)(await all.get(k)).close();
      console.log('Panorama drawn',ordered.length,keys.length,objectCount,behind);
      const save=async(c,n,quality)=>{
         const b=await new Promise(done=>c.toBlob(done,'image/jpeg',quality));
         if(!b)throw Error('Image encoder failed');
         for(let i=0;i<b.size;i+=786432){
           const content=await new Promise(done=>{const fr=new FileReader();fr.onload=()=>done(fr.result.split(',')[1]);fr.readAsDataURL(b.slice(i,i+786432))});
           await window.takeOutput(n,content,i===0);
         }
         console.log('Panorama file',n,c.width,c.height,b.size);
      };
      for(const [w,name]of [[2160,''],[4320,'-zoom']]){
        const target=document.createElement('canvas');target.width=w;target.height=w*.6;
        const c=target.getContext('2d',{alpha:false,willReadFrequently:true});c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
        c.drawImage(canvas,0,0,target.width,target.height);
        await save(target,name,.975);target.width=target.height=1;
      }
      await save(canvas,'-hd',.97);
      return {floorCount,objectCount,behind,cropped,keys:keys.length};
    },data.bg);
    assert.equal(render.objectCount+render.behind,s.props.length);
    assert.equal(render.cropped+render.floorCount,s.floorChunks.length);
    assert.deepEqual(errors,[]);
    for(const n in files){const bytes=fs.readFileSync(path.join(dest,n));files[n]={sha256:digest(bytes),size:bytes.length}}
    return {data,render,files,errors};
  }finally{await ctx.close();proc.kill()}
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
  const report={projection:'Orthographic static layers, H5 placements & clear color, source PNGs, 32 pixels per world unit. Excludes HUD and actors.'};
  for(const phase of ['before','after']){
    report[phase]=await panorama(browser,phase);fs.writeFileSync(path.join(dest,'export.json'),JSON.stringify(report,null,2));
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
