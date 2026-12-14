/** CUA CDP stress test for the new independent character showcase; all save changes are restored. */
export async function characterPanelPreviewTest({cdp,fs,report}){
    const bounds=JSON.parse(await fs.readFile('E:/game/Project/reports/backpack-common-popups-20261101/weapon-alpha-bounds.json','utf8'));
    const result=await cdp.send('Runtime.evaluate',{returnByValue:true,awaitPromise:true,expression:`(async()=>{
        const s=window.__project,g=s.game,u=s.ui,store=s.store,saved=localStorage.getItem('project.equipment'),original={weapon:store.get('weapon').id,outfit:store.get('outfit').id};
        const bounds=${JSON.stringify(bounds)},rows=[],frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        await u.open('character');const p=u.character.preview;
        const world=g.actors.get(0).body,parent=world.parent,scale=world.scale.clone();
        try{
            for(const outfit of store.items.filter(i=>i.kind==='outfit'))for(const weapon of store.items.filter(i=>i.kind==='weapon')){
                store.equip('outfit',outfit.id);store.equip('weapon',weapon.id);u.refresh();await frame();
                const skeleton=p.skeleton,slot=skeleton.findSlot('archer24'),a=slot.getAttachment(),q=new Float32Array(8);a.computeWorldVertices(slot,0,8,q,0,2);
                const {bbox,size}=bounds[weapon.equipId],positions=[];
                for(const x of [bbox[0],bbox[2]])for(const y of [bbox[1],bbox[3]]){
                    const tx=x/size[0],ty=y/size[1],px=q[4]*(1-tx)*(1-ty)+q[6]*tx*(1-ty)+q[2]*(1-tx)*ty+q[0]*tx*ty,py=q[5]*(1-tx)*(1-ty)+q[7]*tx*(1-ty)+q[3]*(1-tx)*ty+q[1]*tx*ty;
                    positions.push([p.root.position.x+px*p.scale*p.root.scale.x,p.root.position.y+py*p.scale*p.root.scale.y]);
                }
                let backBounds=null;if(p.back){const b=p.back.getComponent('cc.UITransform').getBoundingBoxToWorld(),o=u.character.root.worldPosition;backBounds=[b.x-o.x,b.x+b.width-o.x,b.y-o.y,b.y+b.height-o.y].map(v=>v/u.character.root.scale.x);}
                rows.push({outfit:outfit.id,weapon:weapon.id,positions,backBounds,independent:skeleton!==g.actors.get(0).skeleton,worldUnchanged:world.parent===parent&&world.scale.equals(scale),worldPaused:g.actors.get(0).skeleton.paused,rigSame:skeleton.skeletonData===g.skeletons.hero,weaponRendered:skeleton._drawList.data.slice(0,skeleton._drawList.length).some(d=>d.texture===g.weaponTextures[g.weaponId]),sourceUV:Array.from(a.regionUVs),rootScale:p.root.scale.x,limit:g.popups.skin.characterDefinition?.referenceSize?391.5:328});
            }
            return rows;
        }finally{store.equip('outfit',original.outfit);store.equip('weapon',original.weapon);if(saved===null)localStorage.removeItem('project.equipment');else localStorage.setItem('project.equipment',saved);u.refresh();}
    })()`},{timeoutMs:25000});
    if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);
    const rows=result.result.value;
    await fs.writeFile(report+'/preview-validation.json',JSON.stringify(rows,null,2));
    for(const row of rows){
        if(!row.independent||!row.worldUnchanged||!row.worldPaused||!row.rigSame||!row.weaponRendered)throw Error('Preview contract '+row.outfit+' '+row.weapon);
        if(row.positions.some(([x])=>x< -row.limit||x>row.limit))throw Error('Weapon leaves showcase '+row.weapon);
        if(row.backBounds&&(row.backBounds[0]< -row.limit||row.backBounds[1]>row.limit))throw Error('Back accessory leaves showcase '+row.outfit);
    }
    return {combinations:rows.length,independent:true,worldUnchanged:true,weaponAndBackWithinWidth:true};
}
