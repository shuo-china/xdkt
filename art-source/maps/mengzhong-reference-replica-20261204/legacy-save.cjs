const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {chromium}=require('playwright');
const out=path.resolve(__dirname,'../../../../outputs',path.basename(__dirname));
const source=path.resolve(__dirname,'../../..');
const old='898651fd21794292',base='http://127.0.0.1:9400/';
const ready=p=>p.waitForFunction(()=>window.__demoReady&&window.__project?.game?.npcDialogue?.targets.length===7&&
    __project.ui.phase==='ready'&&document.querySelector('#game-loading')?.hidden!==false,null,{timeout:90000});
const snapshot=p=>p.evaluate(()=>({
    records:Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage[k]])),
    wallet:__project.game.economy.wallet,scrolls:__project.game.economy.randomScrolls
}));
(async()=>{
    const b=await chromium.launch({channel:'chrome',headless:true});
    try{
        const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true});
        const errors=[];
        p.on('pageerror',e=>errors.push(e.message));
        const legacy=base+'v/'+old+'/?map=mengzhong';
        // Only the retired entry redirects to the newest branch. Serve that entry's original bytes
        // in this isolated context so the old and new player have the very same storage origin.
        await p.route(legacy,r=>r.fulfill({path:path.join(source,'build/mobile-web',old,'index.html'),contentType:'text/html'}));
        await p.goto(legacy);await ready(p);
        await p.evaluate(()=>{
            const g=__project.game;
            if(g.map.referenceReplicaRevision||!g.map.scene.props.some(p=>p.assetId==='mengzhong-center-teleport-stone'))
                throw Error('Prior build did not load');
            g.economy.transaction(s=>{s.gold=321000;s.yuanbao=517;});
            g.economy.buyRandomScrolls(2);
        });
        const prior=await snapshot(p);
        assert.equal(prior.scrolls,2);
        await p.unroute(legacy);
        await p.goto(base+'?map=mengzhong');await ready(p);
        const now=await p.evaluate(()=>({revision:__project.game.map.referenceReplicaRevision,
            layout:__project.game.map.approvedLayout.sha256,spawn:__project.game.map.heroSpawn}));
        assert.equal(now.revision,path.basename(__dirname));
        assert.equal(now.layout,require('./installed-map.json').approvedLayout.sha256);
        assert.deepEqual(await snapshot(p),prior);
        assert.deepEqual(errors,[]);
        const hashes=Object.fromEntries(Object.entries(prior.records).map(([k,v])=>[k,crypto.createHash('sha256').update(v).digest('hex')]));
        fs.writeFileSync(path.join(out,'review/legacy-save.json'),JSON.stringify({old,current:new URL(p.url()).pathname,now,
            wallet:prior.wallet,scrolls:prior.scrolls,unchangedStorageSha256:hashes,errors},null,2));
        console.log('PASS',Object.keys(hashes).length,'unchanged save records and two owned scrolls across versions');
    }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
