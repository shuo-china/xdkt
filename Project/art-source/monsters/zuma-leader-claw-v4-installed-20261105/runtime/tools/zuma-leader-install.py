"""Install the approved v4 rendered poses as lossless Spine region attachments."""
from pathlib import Path
from PIL import Image
import hashlib,json,shutil,uuid
R=Path(__file__).resolve().parents[1]; V='zuma-leader-claw-v4-installed-20261105'
S=R.parent/'outputs/zuma-bear-structure-20261105/claw-feet-shoulders-v4'
A=R/'art-source/monsters'/V; P=R/'reports'/V; D=R/'assets/resources/spine/zuma-leader'
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,v):
 p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def freeze(p,d):
 d.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,d)
def edit(rel,old,new):
 p=R/rel;s=p.read_bytes().decode('utf-8');assert old in s,rel+': missing anchor'
 b=P/'before'/rel
 if not b.exists():freeze(p,b)
 p.write_bytes(s.replace(old,new).encode('utf-8'))
def meta(dst,template,atlas=None):
 v=read(template);ident=str(uuid.uuid5(uuid.NAMESPACE_URL,V+'/'+dst.relative_to(R).as_posix()))
 v=json.loads(json.dumps(v).replace(v['uuid'],ident))
 if atlas:v['userData']['atlasUuid']=read(Path(str(atlas)+'.meta'))['uuid']
 write(Path(str(dst)+'.meta'),v)
assert not (A/'registration.json').exists(),'One-time installer; use zuma-leader-verify.py afterwards'
A.mkdir(parents=True,exist_ok=True);P.mkdir(parents=True,exist_ok=True)
for name in ['Project','Demo']:
 root=R if name=='Project' else R.parent/'Demo'
 write(P/(name+'-before-assets.json'),{p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()})
for rel in ['assets/resources/data/monster-catalog.json','assets/resources/data/monster-pixels.json']:
 freeze(R/rel,P/'before'/rel)
frames=read(S/'frame-index.json'); regions=[];bounds=[800,800,0,0]
for f in frames:
 p=S/f['file'];im=Image.open(p).convert('RGBA');box=im.getchannel('A').getbbox();assert box
 freeze(p,A/'approved-frames'/Path(f['file']).name)
 crop=im.crop(box);name=Path(f['file']).stem
 regions.append(dict(f,name=name,box=list(box),image=crop,sourceSha256=sha(p)))
 bounds=[min(bounds[0],box[0]),min(bounds[1],box[1]),max(bounds[2],box[2]),max(bounds[3],box[3])]
# No scaling, filtering, recoloring or new painting. Preserve every nonzero-alpha pixel.
x=y=4;row=0
for q in sorted(regions,key=lambda q:-q['image'].height):
 w,h=q['image'].size
 if x+w+4>4096:x=4;y+=row+8;row=0
 q['atlas']=[x,y,w,h];x+=w+8;row=max(row,h)
height=2**(y+row+4-1).bit_length();assert height<=4096
atlas=Image.new('RGBA',(4096,height))
for q in regions:atlas.paste(q['image'],q['atlas'][:2])
D.mkdir(parents=True,exist_ok=True);atlas.save(D/'ZumaLeader.png')
text=['ZumaLeader.png',f'size: 4096, {height}','format: RGBA8888','filter: Linear, Linear','repeat: none']
attachments={}
for q in regions:
 x,y,w,h=q['atlas'];l,t,r,b=q['box'];name=q['name']
 text.extend([name,'  rotate: false',f'  xy: {x}, {y}',f'  size: {w}, {h}',f'  orig: {w}, {h}','  offset: 0, 0','  index: -1'])
 attachments[name]={'type':'region','path':name,'x':(l+r)/2-400,'y':694-(t+b)/2,'width':w,'height':h}
(D/'ZumaLeaderPixels.atlas').write_text('\n'.join(text)+'\n',encoding='utf-8')
animations={};mapping={'Idle':('idle',.8),'Move':('walk',.6),'Attack':('attack',.8),'Hit':('hurt',.22)}
for action,(name,duration) in mapping.items():
 qs=[q for q in regions if q['action']==action]
 keys=[{'time':round(i*duration/len(qs),7),'name':q['name']} for i,q in enumerate(qs)]
 keys.append({'time':duration,'name':qs[-1]['name']})
 animations[name]={'slots':{'body':{'attachment':keys}}}
# The approved source has no death clip. Hold its existing hit pose; the game fades it.
animations['die']={'slots':{'body':{'attachment':[{'time':0,'name':'Hit-000'},{'time':1.1,'name':'Hit-000'}]}}}
doc={'skeleton':{'spine':'3.8.99','width':464,'height':500,'images':'./'},'bones':[{'name':'root'}],
 'slots':[{'name':'body','bone':'root','attachment':'Idle-000'}],
 'skins':[{'name':'default','attachments':{'body':attachments}}],'animations':animations}
write(D/'ZumaLeaderPixels.json',doc)
template=R/'assets/resources/spine/giant-worm';meta(D,Path(str(template)+'.meta'))
receipts=[]
for name in ['ZumaLeader.png','ZumaLeaderPixels.atlas','ZumaLeaderPixels.json']:
 p=D/name;old=name.replace('ZumaLeader','GiantWorm')
 meta(p,template/(old+'.meta'),D/'ZumaLeaderPixels.atlas' if p.suffix=='.json' else None)
 master=A/'masters'/name;freeze(p,master)
 receipts.append({'runtime':p.relative_to(R).as_posix(),'master':master.relative_to(R).as_posix(),'sha256':sha(p)})
for n in ['frame-index.json','rig.json','generation-record.json','measurement.json','说明.txt','requested-details.jpg','attack-eight-poses.jpg','prompt-shoulders.txt','prompt-feet.txt','prompt-attack-corrections.txt']:
 if (S/n).exists():freeze(S/n,A/'source'/n)
write(A/'regions.json',[{k:v for k,v in q.items() if k!='image'} for q in regions])
catalog=read(R/'assets/resources/data/monster-catalog.json');assert not any(x['id']=='zumaLeader' for x in catalog['monsters'])
catalog['monsters'].append({'id':'zumaLeader','name':'祖玛教主','skeleton':'spine/zuma-leader/ZumaLeader','spawnKey':'zumaLeaderSpawns'})
write(R/'assets/resources/data/monster-catalog.json',catalog)
pixels=read(R/'assets/resources/data/monster-pixels.json');pixels['monsters']['zumaLeader']={'height':500,'width':464,'shadowX':0,'shadowWidth':260,'previewBounds':[bounds[0]-400,694-bounds[3],bounds[2]-400,694-bounds[1]]}
write(R/'assets/resources/data/monster-pixels.json',pixels)
edit('assets/scripts/MonsterConfig.ts','export const MONSTERS={',"/** Integration baseline only; boss balance and world placement remain unconfigured. */\nexport const ZUMA_LEADER = { unitId:610150, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,\n    skill:{id:610150,range:110,delayTime:400,reloadTime:800,bullets:[61015001]},\n    bullet:{id:61015001,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;\nexport const MONSTERS={zumaLeader:ZUMA_LEADER,")
edit('assets/scripts/MonsterConfig.ts','export const MONSTER_MOVE={',"export const MONSTER_MOVE={zumaLeader:'walk',")
edit('assets/scripts/Battle.ts','export interface MapConfig { blackMaggotSpawns?', 'export interface MapConfig { zumaLeaderSpawns?: Point[]; blackMaggotSpawns?')
edit('assets/scripts/Battle.ts','export type UnitKind = ',"export type UnitKind = 'zumaLeader' | ")
edit('assets/scripts/Battle.ts',"for(const kind of ['redBoar'","for(const kind of ['zumaLeader','redBoar'")
for old,new in [
 ("const generated=u.kind===","const generated=u.kind==='zumaLeader'||u.kind==="),
 ("root,u.kind==='blackMaggot'?'黑色恶蛆'","root,u.kind==='zumaLeader'?'祖玛教主':u.kind==='blackMaggot'?'黑色恶蛆'"),
 ("if(u.kind==='blackMaggot'||","if(u.kind==='zumaLeader'||u.kind==='blackMaggot'||"),
 ("if((u.kind==='blackMaggot'||","if((u.kind==='zumaLeader'||u.kind==='blackMaggot'||"),
 ("if((target.kind==='blackMaggot'||","if((target.kind==='zumaLeader'||target.kind==='blackMaggot'||"),
 ("tv.hitAge=target.kind==='sheep'?.4:","tv.hitAge=target.kind==='zumaLeader'?.22:target.kind==='sheep'?.4:"),
 ("(u.kind==='blackMaggot'?100:","(u.kind==='zumaLeader'?500:u.kind==='blackMaggot'?100:"),
 ("(u.kind==='blackMaggot'?45:","(u.kind==='zumaLeader'?240:u.kind==='blackMaggot'?45:")]:edit('assets/scripts/DemoGame.ts',old,new)
edit('tools/monster-actions-preview.cjs','const monsters=[...specs,',"const monsters=[...specs,{id:'zumaLeader',label:'祖玛教主',dir:'zuma-leader',base:'ZumaLeader'},")
edit('tools/verify-resources.py','owned_assets={**owned_ui,**owned_weapons,**owned_drop}',"owned_assets={**owned_ui,**owned_weapons,**owned_drop}\nzuma_active=R/'art-source/monsters/zuma-leader-active.json'\nif zuma_active.exists():\n for item in read(R/read(zuma_active)['source'])['receipts']:\n  owned_assets[item['runtime']]=(R/item['master'],item['sha256'])")
reg={'revision':V,'target':'祖玛教主','approvedSource':str(S),'receipts':receipts,'sourceFrames':44,'rgbaPreserved':True,'body':[464,500],'referenceTrainerHeight':320,'origin':[400,694],'animations':{k:{'clip':v[0],'duration':v[1],'frames':sum(q['action']==k for q in regions)} for k,v in mapping.items()},'death':'Hold approved Hit-000 pose; existing runtime opacity fade, not an authored death animation.','scope':'Catalog and runtime debug/preview integration; no map spawn edits.','combat':'Existing creature integration baseline, not approved boss balance: HP150/attack8/speed1.55/contact400ms/respawn5s.','conversion':'Lossless 44 full-pose region attachments in Spine3.8; reconstructed source motions baked to frames, not native M1009 bones.','imageGenerationCalls':0}
write(A/'registration.json',reg);write(R/'art-source/monsters/zuma-leader-active.json',{'revision':V,'source':f'art-source/monsters/{V}/registration.json'})
print('Installed approved 44 poses and runtime registration; maps untouched. Atlas:',atlas.size)
