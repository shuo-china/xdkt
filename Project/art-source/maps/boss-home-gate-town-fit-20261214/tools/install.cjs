// Install the revised doorway beside its original. Keep the landmark's placement and all navigation data.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const src=path.resolve(__dirname,'..'),id=path.basename(src),P=path.resolve(__dirname,'../../../..'),out=path.resolve(P,'../outputs',id),R=path.resolve(P,'assets/resources');
const prev=path.join(out,'before/mengzhong.json'),file=path.resolve(R,'data/maps/mengzhong.json'),key='mengzhong-boss-home-gate';
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')),save=(f,v)=>fs.writeFileSync(f,JSON.stringify(v,null,2)+'\n');
const before=read(prev),base=before.scene.assets[key],old=path.join(R,base.texture+'.png'),dir=path.resolve(R,'maps',id),next=path.join(dir,'gate.png');
const icon=path.join(R,'art/mengzhong-approved-service-icons-20261205/boss-home.png'),candidate=path.join(out,'gate.png');
const pack=read(path.join(out,'packing.json')),prompt=read(path.join(src,'originals/prompts.json')),shadow=m=>m.scene.props.find(p=>p.assetId===key+'-shadow');
assert.equal(sha(prev),'e77c1eb724b36f960ca8c012644c909a99987f0b0c0693594fd4bb548a5704ae');
assert.equal(sha(old),base.sha256);assert.equal(sha(icon),read(path.resolve(src,'..',before.revision,'art-register.json')).files.find(f=>f.path.endsWith('/boss-home.png')).sha256);
assert.equal(sha(candidate),pack.sha256);
assert.equal(sha(path.join(src,'originals/gate.png')),pack.sourceSha256);
assert.deepEqual(pack.frame,{width:base.width,height:base.height});
assert.equal(shadow(before).y,5357.424);
const expected=structuredClone(before);
expected.revision=id;
Object.assign(expected.scene.assets[key],{texture:'maps/'+id+'/gate',sha256:pack.sha256});
// Allow a narrow, feathered contact line below the threshold on the existing rear layer.
shadow(expected).y+=6;
const replaceOne=(s,a,b)=>{assert.equal(s.split(a).length,2);return s.replace(a,b)};
let data=fs.readFileSync(prev,'utf8');
data=replaceOne(data,'"revision":"'+before.revision+'"','"revision":"'+id+'"');
data=replaceOne(data,JSON.stringify(base),JSON.stringify(expected.scene.assets[key]));
data=replaceOne(data,JSON.stringify(shadow(before)),JSON.stringify(shadow(expected)));
assert.deepEqual(JSON.parse(data),expected);
function meta(from,to){
 const prev=read(from);
 if(!fs.existsSync(to))fs.writeFileSync(to,JSON.stringify(prev,null,2).replaceAll(prev.uuid,crypto.randomUUID())+'\n',{flag:'wx'});
 const uuid=read(to).uuid;assert.notEqual(uuid,prev.uuid);
 assert.deepEqual(read(to),JSON.parse(JSON.stringify(prev).replaceAll(prev.uuid,uuid)));
}
if(process.argv[2]==='install'&&sha(file)===sha(prev)){
 fs.mkdirSync(dir,{recursive:true});
 meta(path.dirname(old)+'.meta',dir+'.meta');
 if(!fs.existsSync(next))fs.copyFileSync(candidate,next,fs.constants.COPYFILE_EXCL);
 assert.equal(sha(next),pack.sha256);
 meta(old+'.meta',next+'.meta');
 assert.equal(sha(file),sha(prev));
 fs.writeFileSync(file,data);
}
assert.deepEqual(read(file),expected,'Unexpected changes to town data');assert.equal(sha(next),pack.sha256);
const files=[path.join(src,'originals/gate.png'),next,next+'.meta',dir+'.meta',icon,path.join(R,before.scene.assets[key+'-shadow'].texture+'.png')];
const reg={revision:id,sourceRevision:before.revision,sourceMapSha256:sha(prev),mapSha256:sha(file),source:'host_image',route:'image_gen',model:null,estimateUsd:null,originals:'originals/prompts.json',packing:pack,markerArt:'existing',shadowArt:'existing',shadowOffsetSourcePixels:[0,6],replaces:base,active:read(file).scene.assets[key],references:prompt.referenced_image_paths.map(f=>({file:f,sha256:sha(path.resolve(P,'..',f))})),files:files.map(f=>({path:path.relative(P,f).replaceAll('\\','/'),sha256:sha(f)}))};
if(process.argv[2]==='install')save(path.join(src,'art-register.json'),reg);
assert.deepEqual(read(path.join(src,'art-register.json')),reg);
const checks={revision:id,mapSha256:sha(file),textureSha256:sha(next),props:expected.scene.props.length,gate:expected.scene.props.find(p=>p.assetId===key),shadowOffsets:[shadow(before).y,shadow(expected).y],onlyDifferences:['revision','scene.assets.'+key+'.texture','scene.assets.'+key+'.sha256','scene.props['+expected.scene.props.indexOf(shadow(expected))+'].y (shadow)'],sameGrid:true,sameIcon:true,allOtherFieldsEqual:true};
save(path.join(out,'geometry.json'),checks);console.log(checks);
