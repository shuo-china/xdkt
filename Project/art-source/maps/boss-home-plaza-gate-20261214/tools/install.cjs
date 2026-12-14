// Adds one landmark and its shallow threshold. All existing terrain images are reused.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const sharp=require('../../boss-home-four-crypts-20261213/tools/node_modules/sharp');
const src=path.resolve(__dirname,'..'),rev=path.basename(src),P=path.resolve(src,'../../..'),r=path.join(P,'assets/resources'),out=path.resolve(P,'../outputs',rev);
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),save=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const id='mengzhong-boss-home-gate',shadow=id+'-shadow',mapFile=path.join(r,'data/maps/mengzhong.json');
const native=path.join(r,'art/mengzhong-approved-service-icons-20261205');
const marker=path.join(native,'boss-home.png'),root=path.join(r,'maps',rev),gate=path.join(root,'gate.png');
function writeMeta(image,template,w,h){
 const raw=read(template+'.meta'),uuid=fs.existsSync(image+'.meta')?read(image+'.meta').uuid:crypto.randomUUID();
 const meta=JSON.parse(JSON.stringify(raw).replaceAll(raw.uuid,uuid));
 for(const v of Object.values(meta.subMetas))v.displayName=path.parse(image).name;
 const u=meta.subMetas.f9941.userData,v=u.vertices;
 u.width=u.rawWidth=w;u.height=u.rawHeight=h;
 v.rawPosition=[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0];
 v.minPos=[-w/2,-h/2,0];v.maxPos=[w/2,h/2,0];v.uv=[0,h,w,h,0,0,w,0];
 save(image+'.meta',meta);
}
(async()=>{
 const baseline=path.join(out,'before/mengzhong.json'),m=read(baseline),prior=read(mapFile);
 if(prior.revision===rev){
   const known=read(path.join(src,'art-register.json'));
   assert.equal(known.mapSha256,sha(mapFile),'Map changed after installation');
 }else assert.equal(sha(mapFile),sha(baseline),'Please rebase on the latest town data.');
 fs.mkdirSync(root,{recursive:true});
 if(!fs.existsSync(root+'.meta'))save(root+'.meta',{...read(path.join(r,'maps/mengzhong-unified-town-20261205.meta')),uuid:crypto.randomUUID()});
 const original=name=>path.join(src,'originals',name+'.png');
 const a=await sharp(original('gate')).extract({left:40,top:68,width:1174,height:1154}).resize(768).png({compressionLevel:9}).toFile(gate);
 assert(a.channels===4);
 fs.copyFileSync(original('marker'),marker);
 writeMeta(marker,path.join(native,'ranking.png'),160,160);
 writeMeta(gate,path.join(r,'art/mengzhong-rising-dragon-20261210/rising-dragon.png'),a.width,a.height);
 const scene=m.scene,g=m.collisionGrid;
 assert.equal(g.cellWidth,.2496);assert.equal(g.cellHeight,.2496);
 // The jambs and three entrance steps occupy fourteen columns, four rows high.
 // Keep the eaves free to walk behind and the central paving fully passable.
 const cols=[272,286],rows=[331,335],dx=g.cellWidth*64;
 for(let row=rows[0];row<rows[1];row++){
  const line=g.passable[row];
  assert.equal(line.slice(...cols),'1'.repeat(cols[1]-cols[0]));
  g.passable[row]=line.slice(0,cols[0])+'0'.repeat(cols[1]-cols[0])+line.slice(cols[1]);
 }
 const x=(cols[0]+cols[1])/2*dx,y=rows[1]*dx+5,width=240,k=width/a.width;
 m.revision=rev;
 scene.assets[id]={texture:'maps/'+rev+'/gate',width:a.width,height:a.height,sha256:sha(gate)};
 const dark=scene.assets['mengzhong-level-ranking-ground-shadow'];
 scene.assets[shadow]={...dark};
 scene.props.push({assetId:id,x,y,width,height:a.height*k,scale:k,pivot:[.5,1],role:'landmark',rotation:0,flipX:false,layer:'objects',depth:(rows[1]-1.5)*dx,editorId:'boss-home-gate'});
 scene.props.push({assetId:shadow,x:x+24,y:y+1,width:272,height:dark.height*272/dark.width,scale:272/dark.width,pivot:[.5,1],role:'ground-detail',rotation:0,flipX:false,layer:'rear',depth:y-7});
 scene.visibleTownNpcAssetIds.push(id);
 const serialized=JSON.stringify(m).replace('"depth":4784,"editorId":"portal"','"depth":4784.0,"editorId":"portal"');
 fs.writeFileSync(mapFile,serialized);
 const files=[...['gate','marker','warden'].map(original),gate,marker];
 const registration={revision:rev,sourceRevision:prior.revision===rev?read(baseline).revision:prior.revision,mapSha256:sha(mapFile),source:'host_image',route:'image_gen',model:null,estimateUsd:null,originals:'originals/prompts.json',markerSource:'../outputs/boss-home-icon-concepts-20261214/png/01-crimson-160.png',markerArt:'existing',markerPrompt:'originals/icon-prompts.json',shadowArt:'existing',shadowSource:dark.texture,wardenUsage:'alternate offline preview only',cells:{cols,rows,endExclusive:true},files:files.map(f=>({path:path.relative(P,f).replaceAll('\\','/'),sha256:sha(f)}))};
 save(path.join(src,'art-register.json'),registration); save(path.join(out,'art-register.json'),registration);
 console.log(scene.props.slice(-2),registration.mapSha256);
})().catch(e=>{console.error(e);process.exitCode=1});
