/** Spine 3.8 clip encoder reused from Demo/tools/hero-basic-sword-build.cjs. */
const assert=require('node:assert/strict');
function varint(v){const a=[];v>>>=0;while(v>127){a.push((v&127)|128);v>>>=7;}a.push(v);return Buffer.from(a);}
function str(s){const b=Buffer.from(s,'utf8');return Buffer.concat([varint(b.length+1),b]);}
function floats(...v){const b=Buffer.alloc(v.length*4);v.forEach((n,i)=>b.writeFloatBE(n,i*4));return b;}
function writeClip(data,name,times,poses){
 const parts=[str(name)],slotTracks=[];
 data.slots.forEach((slot,i)=>{const changes=[];let prev=Symbol();poses.forEach((s,k)=>{const a=s.slots[i].getAttachment()?.name??null;if(a!==prev){changes.push([times[k],a]);prev=a;}});if(changes.length>1||changes[0][1]!==slot.attachmentName)slotTracks.push({i,changes});});
 parts.push(varint(slotTracks.length));
 for(const tr of slotTracks){parts.push(varint(tr.i),varint(1),Buffer.from([0]),varint(tr.changes.length));for(const [time,name]of tr.changes){const ref=name===null?0:data.binaryStrings.indexOf(name)+1;assert.ok(name===null||ref>0);parts.push(floats(time),varint(ref));}}
 const tracks=[];
 for(let bi=0;bi<data.bones.length;bi++){const setup=data.bones[bi],channels=[];
  for(const [type,props]of [[0,['rotation']],[1,['x','y']],[2,['scaleX','scaleY']],[3,['shearX','shearY']]]){
   const frames=poses.map((p,k)=>[times[k],...props.map(prop=>type===2?p.bones[bi][prop]/setup[prop]:p.bones[bi][prop]-setup[prop])]);
   if(!frames.every(f=>f.slice(1).every(v=>Math.abs(v-(type===2?1:0))<1e-7)))channels.push({type,frames});
  }if(channels.length)tracks.push({bone:bi,channels});
 }
 parts.push(varint(tracks.length));for(const tr of tracks){parts.push(varint(tr.bone),varint(tr.channels.length));for(const ch of tr.channels){parts.push(Buffer.from([ch.type]),varint(ch.frames.length));ch.frames.forEach((f,i)=>{parts.push(floats(...f));if(i<ch.frames.length-1)parts.push(Buffer.from([0]));});}}
 parts.push(varint(data.ikConstraints.length));data.ikConstraints.forEach((d,i)=>{parts.push(varint(i),varint(times.length));poses.forEach((p,k)=>{const c=p.ikConstraints[i];parts.push(floats(times[k],c.mix,c.softness),Buffer.from([c.bendDirection&255,c.compress?1:0,c.stretch?1:0]));if(k<times.length-1)parts.push(Buffer.from([0]));});});
 parts.push(varint(data.transformConstraints.length));data.transformConstraints.forEach((d,i)=>{parts.push(varint(i),varint(times.length));poses.forEach((p,k)=>{const c=p.transformConstraints[i];parts.push(floats(times[k],c.rotateMix,c.translateMix,c.scaleMix,c.shearMix));if(k<times.length-1)parts.push(Buffer.from([0]));});});
 parts.push(varint(0));assert.equal(data.pathConstraints.length,0);
 const deformSlots=[];
 data.slots.forEach((slot,i)=>{const names=[...new Set(poses.map(p=>p.slots[i].getAttachment()?.name).filter(Boolean))],attachments=[];
  for(const name of names){const a=data.defaultSkin.getAttachment(i,name);if(!a?.worldVerticesLength)continue;const length=a.bones?a.vertices.length/3*2:a.vertices.length;
   const frames=poses.map(p=>{const s=p.slots[i],d=s.getAttachment()?.name===name?s.deform:[];const v=Array.from({length},(_,j)=>d[j]??(a.bones?0:a.vertices[j]));return a.bones?v:v.map((n,j)=>n-a.vertices[j]);});
   if(frames.some(v=>v.some(x=>Math.abs(x)>1e-6)))attachments.push({name,frames});
  }if(attachments.length)deformSlots.push({i,attachments});
 });
 parts.push(varint(deformSlots.length?1:0));
 if(deformSlots.length){parts.push(varint(data.skins.indexOf(data.defaultSkin)),varint(deformSlots.length));for(const {i,attachments}of deformSlots){parts.push(varint(i),varint(attachments.length));for(const {name,frames}of attachments){const ref=data.binaryStrings.indexOf(name)+1;assert.ok(ref>0);parts.push(varint(ref),varint(times.length));frames.forEach((values,k)=>{let first=values.findIndex(v=>Math.abs(v)>1e-6),last=values.length-1;while(last>=0&&Math.abs(values[last])<=1e-6)last--;parts.push(floats(times[k]));if(first<0)parts.push(varint(0));else parts.push(varint(last-first+1),varint(first),floats(...values.slice(first,last+1)));if(k<times.length-1)parts.push(Buffer.from([0]));});}}}
 const orders=[];let lastOrder='';poses.forEach((p,k)=>{const order=p.drawOrder.map(s=>s.data.index),key=order.join(',');if(key!==lastOrder){orders.push({time:times[k],order});lastOrder=key;}});
 parts.push(varint(orders.length));for(const f of orders){parts.push(floats(f.time),varint(data.slots.length));for(let i=0;i<data.slots.length;i++)parts.push(varint(i),varint(f.order.indexOf(i)-i));}
 parts.push(varint(0));return Buffer.concat(parts);
}

module.exports={writeClip,varint};
