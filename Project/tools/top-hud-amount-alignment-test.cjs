const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
  for(const [width,height] of [[320,568],[390,844],[1280,900]]){
   const p=await b.newPage({viewport:{width,height},deviceScaleFactor:2,isMobile:width<700});
   try{
    await p.goto('http://127.0.0.1:9400/?map=mengzhong&test=1');
    await p.waitForFunction(()=>window.__demoReady&&__project.game.economyReady,null,{timeout:75000});
    const data=await p.evaluate(()=>{
     for(const id of ['project-debug','project-map-selection']){const n=document.getElementById(id);if(n)n.style.display='none';}
     const h=__project.game.topHud;
     const w=n=>n.getComponent('cc.UITransform').width;
     const geometry=(l,key)=>{
      const plate=l.node.parent,icon=plate.getChildByName(key),width=w(l.node),x=l.node.position.x;
      return {x,y:l.node.position.y,width,inner:x-width/2-icon.position.x-w(icon)/2,outer:w(plate)/2-x-width/2};
     };
     return [[1,7800],[9999,10000],[24999,25000],[12345,1500000],[Number.MAX_SAFE_INTEGER,1]].map(([gold,yuanbao])=>{
      h.setValues({gold,yuanbao});
      return {labels:[h.goldLabel.string,h.yuanbaoLabel.string],geometry:[geometry(h.goldLabel,'GoldCounterIcon'),geometry(h.yuanbaoLabel,'DiamondCounterIcon')]};
     });
    });
    const tol=1e-6;
    for(const r of data){
     assert.deepEqual(r.geometry,data[0].geometry);
     for(const g of r.geometry)assert.ok(Math.abs(g.inner-12)<tol && Math.abs(g.outer-12)<tol && !g.y && g.width>60);
    }
    assert.deepEqual(data.slice(0,4).map(r=>r.labels),[['1','7800'],['9999','1W'],['2.4W','2.5W'],['1.2W','150W']]);
    if(width===390&&process.argv[2]){
     await p.evaluate(()=>{__project.game.topHud.setValues({gold:1,yuanbao:7800});});
     await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     await p.screenshot({path:path.join(process.argv[2],'top-currency-aligned.png'),clip:{x:0,y:0,width,height:74}});
    }
    console.log('PASS',width,'stable centered positions and W threshold');
   }finally{await p.close();}
  }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
