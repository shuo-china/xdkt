const fs=require('fs'),path=require('path'),vm=require('vm');
const R=__dirname,ctx={console};vm.runInNewContext(fs.readFileSync(path.join(R,'runtime/spine-canvas.js'),'utf8'),ctx);const s=ctx.spine;
const j=JSON.parse(fs.readFileSync(path.join(R,'reference/srbb-template.json'))),parts=JSON.parse(fs.readFileSync(path.join(R,'parts-crops.json')));
const atlasText=fs.readFileSync(path.join(R,'DemonDragonBladesman.atlas'),'utf8'),size=atlasText.match(/size: (\d+),(\d+)/),atlas=new s.TextureAtlas(atlasText,()=>({setFilters(){},setWraps(){},getImage(){return {width:+size[1],height:+size[2]};}}));
const copy=x=>JSON.parse(JSON.stringify(x));
function load(){return new s.SkeletonJson(new s.AtlasAttachmentLoader(atlas)).readSkeletonData(j);}
function pose(d,n='idle',t=0){const sk=new s.Skeleton(d);sk.setToSetupPose();d.findAnimation(n).apply(sk,0,t,false,[],1,s.MixBlend.replace,s.MixDirection.mixIn);sk.updateWorldTransform();return sk;}
const world=([x,y])=>[(x-560)*.24,(975-y)*.24];
function inverse(b,[x,y]){x-=b.worldX;y-=b.worldY;const det=b.a*b.d-b.b*b.c;return [(b.d*x-b.b*y)/det,(-b.c*x+b.a*y)/det];}
function similarity(a,b,A,B){const dx=b[0]-a[0],dy=b[1]-a[1],DX=B[0]-A[0],DY=B[1]-A[1],den=dx*dx+dy*dy,c=(DX*dx+DY*dy)/den,sn=(DY*dx-DX*dy)/den;return {a:c,b:-sn,c:sn,d:c,tx:A[0]-c*a[0]+sn*a[1],ty:A[1]-sn*a[0]-c*a[1]};}
const simple=(x,y,k)=>({a:k,b:0,c:0,d:k,tx:x,ty:y});
const transform=(m,[x,y])=>[m.a*x+m.b*y+m.tx,m.c*x+m.d*y+m.ty];
const config={
 head:{matrix:simple(420,230,.97),bone:'archer13',slot:7},
 torso:{matrix:simple(325,470,570/parts.torso.width),profile:[['archer12',.10],['archer11',.42],['archer2',.70]],slot:4},
 near_arm:{matrix:similarity([135,55],[143,322],[345,565],[270,810]),profile:[['archer16',.20],['archer17',.56],['archer18',.84]],slots:[12,14],split:.51},
 far_arm:{matrix:similarity([75,45],[120,310],[825,570],[895,790]),profile:[['archer19',.18],['archer20',.57],['archer21',.85]],slot:0},
 near_leg:{matrix:similarity([136,145],[136,285],[410,850],[385,960]),profile:[['archer2',.08],['archer5',.48],['archer6',.68],['archer14',.87]],slot:3},
 far_leg:{matrix:similarity([108,115],[140,233],[750,850],[780,930]),profile:[['archer2',.08],['archer8',.45],['archer9',.66],['archer84',.85]],slot:2},
 // Broad rigid pauldrons belong to the shoulder girdle, not the rotating humerus.
 // Keep their silhouette on the chest while the continuous arm bends beneath.
 near_shoulder:{matrix:simple(175,275,.96),bone:'archer12',slot:13},
 far_shoulder:{matrix:simple(735,325,.90),bone:'archer12',slot:1},
 weapon:{matrix:similarity([80,247],[439,25],[270,810],[1100,990]),bone:'archer22',slot:11}
};
const targets={archer2:[560,790],archer11:[590,750],archer12:[610,650],archer13:[640,530],archer5:[410,850],archer7:[385,960],archer8:[750,850],archer10:[780,930],archer16:[345,565],archer17:transform(config.near_arm.matrix,[95,180]),archer18:transform(config.near_arm.matrix,[132,280]),archer19:[825,570],archer20:transform(config.far_arm.matrix,[135,160]),archer21:transform(config.far_arm.matrix,[138,259]),archer22:[270,810]};
// SRBB offsets its original weapon during running. The replacement blade has its
// origin at the generated fist's grip, so keep this translation at zero.
for(const key of j.animations.run.bones.archer22.translate){key.x=0;key.y=0;}
const adjustments=[];
for(const bone of j.bones){if(!targets[bone.name])continue;const sk=pose(load()),live=sk.findBone(bone.name),want=world(targets[bone.name]),cur=[live.worldX,live.worldY],delta=live.parent?inverse(live.parent,want).map((v,i)=>v-inverse(live.parent,cur)[i]):want.map((v,i)=>v-cur[i]);bone.x+=delta[0];bone.y+=delta[1];adjustments.push({bone:bone.name,offset:delta,desiredMasterPoint:targets[bone.name]});}
const adapted=load(),idle=pose(adapted),index=Object.fromEntries(j.bones.map((b,i)=>[b.name,i]));
function weights(profile,v){if(v<=profile[0][1])return [[profile[0][0],1]];if(v>=profile.at(-1)[1])return [[profile.at(-1)[0],1]];for(let i=1;i<profile.length;i++)if(v<=profile[i][1]){let u=(v-profile[i-1][1])/(profile[i][1]-profile[i-1][1]);u=u*u*(3-2*u);return [[profile[i-1][0],1-u],[profile[i][0],u]];}throw Error('weight');}
const skins={};
function mesh(name,c,triFilter=()=>true){const p=parts[name],nx=c.bone?2:18,ny=c.bone?2:28,uvs=[],vertices=[],triangles=[];
 for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){const u=x/nx,v=y/ny;uvs.push(u,v);const w=world(transform(c.matrix,[u*p.width,v*p.height])),ws=c.bone?[[c.bone,1]]:weights(c.profile,v);vertices.push(ws.length);for(const[n,k]of ws){const local=inverse(idle.findBone(n),w);vertices.push(index[n],local[0],local[1],k);}}
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const a=y*(nx+1)+x,b=a+1,cc=a+nx+1,d=cc+1;if(triFilter((y+.5)/ny))triangles.push(a,cc,b,b,cc,d);}
 return {type:'mesh',path:name,uvs,triangles,vertices,hull:0,width:p.width,height:p.height};}
for(const [name,c]of Object.entries(config)){
 const p=parts[name];p.registration={...c,units:'master-image pixels; converted to native coordinates at 0.24',scale:Math.hypot(c.matrix.a,c.matrix.c),rotation:Math.atan2(c.matrix.c,c.matrix.a)*180/Math.PI};
 const add=(slot,a)=>{const sn=j.slots[slot].name;skins[sn]={art:a};j.slots[slot].attachment='art';};
 if(c.slots){add(c.slots[0],mesh(name,c,v=>v<c.split));add(c.slots[1],mesh(name,c,v=>v>=c.split));}else add(c.slot,mesh(name,c));
}
j.skins=[{name:'default',attachments:skins}];
// The new art uses full heads and continuous limbs. Native face switches/deforms are not applicable.
// Preserve native draw-order changes for moving limbs and all bone / IK / transform curves.
const density=+(process.env.MONSTER_DENSITY||2.4010174636);j.bones[0].scaleX=j.bones[0].scaleY=density;
j.skeleton={spine:'3.8.99',hash:'demon-dragon-bladesman-srbb-20261105',images:'./',width:478,height:437};
fs.writeFileSync(path.join(R,'DemonDragonBladesman.json'),JSON.stringify(j));
fs.writeFileSync(path.join(R,'part-map.json'),JSON.stringify({master:'master.png',parts,nativeTemplate:'SRBB / 60175',jointAdjustments:adjustments,density,sourceImageEdits:'Only transparent crops and lossless atlas placement; no bitmap deformation.',revision:'body-fit-v3',bodyFit:'Head moved 15px left and down; torso moved up 30px, enlarged uniformly from 540 to 570 master-pixel width, centered 15px left; near pauldron 30px inward / 25px down, far pauldron 15px inward / 25px down. Hidden overlap increased without changing source RGBA or arm/weapon animation.',shoulderFix:'Both rigid pauldrons bind to archer12 (chest), independent of the large upper-arm swing. Original shoulder art, setup pose and continuous arm skinning retained.',rigAdaptation:'Original 32-bone hierarchy, 15 slots, 2 leg IK and 2 transform constraints. New weighted meshes measured from generated parts. Native bone curves and timing retained except run/archer22 translation: set to zero to lock the new blade to the generated fist. Original art deformation and expression swaps removed.'},null,2));
const dat={json:j,atlas:atlasText,image:'data:image/png;base64,'+fs.readFileSync(path.join(R,'DemonDragonBladesman.png')).toString('base64')};
const cameraPath=path.join(R,'qa/camera.json');if(fs.existsSync(cameraPath)){const v=JSON.parse(fs.readFileSync(cameraPath));if(Math.abs(v.density-density)<1e-8)dat.view=v;}
fs.writeFileSync(path.join(R,'data.js'),'window.MONSTER_DATA='+JSON.stringify(dat)+';');
console.log(JSON.stringify({parts:Object.keys(parts).length,bones:j.bones.length,slots:j.slots.length,density}));
