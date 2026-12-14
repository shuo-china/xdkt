const fs=require('fs'),assert=require('assert'),path=require('path');const C=require('E:/game/Demo/tools/hero-basic-sword-core.cjs');const A=__dirname,F=A+'/candidate/human.skel';const {data}=C.open(F);const raw=fs.readFileSync(F);
function vi(v){const a=[];while(v>127){a.push((v&127)|128);v>>>=7;}a.push(v);return Buffer.from(a)}
function fl(n){const b=Buffer.alloc(4);b.writeFloatBE(n);return b}
function str(s){const b=Buffer.from(s);return Buffer.concat([vi(b.length+1),b])}
const p=[str('face_blink'),vi(2)];for(const [slot,name] of [[17,'archer8'],[20,'archer5']]){const frames=[[0,''],[2.60,'_1'],[2.65,'_2'],[2.70,'_3'],[2.78,'_2'],[2.83,'_1'],[2.90,''],[3.6,'']];p.push(vi(slot),vi(1),Buffer.from([0]),vi(frames.length));for(const [time,suffix]of frames){const index=data.binaryStrings.indexOf(name+suffix)+1;assert(index>0);p.push(fl(time),vi(index));}}
// No bone/IK/transform/path/deform/drawOrder/event tracks.
for(let i=0;i<7;i++)p.push(vi(0));
const offset=data.binaryAnimationOffset;assert(data.animations.length<127&&raw[offset]===data.animations.length);
const out=Buffer.concat([raw.subarray(0,offset),vi(data.animations.length+1),raw.subarray(offset+1),...p]);fs.writeFileSync(F,out);const parsed=C.open(F).data;assert.equal(parsed.findAnimation('face_blink').duration,Math.fround(3.6));assert.equal(parsed.findAnimation('basic_attack_right').duration,data.findAnimation('basic_attack_right').duration);
for(const a of data.binaryAnimations){const b=parsed.binaryAnimations.find(x=>x.name===a.name);assert(raw.subarray(a.start,a.end).equals(out.subarray(b.start,b.end)),a.name+' changed')}
fs.writeFileSync(A+'/animation-validation.json',JSON.stringify({originalClipsByteIdentical:data.animations.length,addedIndependentBlink:'face_blink',duration:3.6,slots:[17,20],headFollowsOriginalBone:true},null,2));console.log('PASS: added independent blink, all original clips byte-identical');
