
from pathlib import Path
from PIL import Image
from collections import OrderedDict
import json, re, uuid, shutil, hashlib
P=Path(r'E:\game\Project'); D=Path.home()/'zuma24-game'; M=D/'material'; Q=P/'assets/resources'; A=P/'art-source/monsters'; B=A/'zuma-leader-24-installed-20261130'
BASE='ZumaLeader24Frames'; relpath='spine/zuma-leader-24-frames/'+BASE; runtime=Q/relpath
sha=lambda b:hashlib.sha256(b).hexdigest()
def jd(x):return (json.dumps(x,ensure_ascii=False,indent=2)+'\n').encode('utf8')
def rd(p):return json.loads(p.read_text('utf-8-sig'))
u={}
def mutate(p,f):
 raw=u.get(p,p.read_bytes());s=raw.decode('utf8');o=f(s);assert s!=o,p;u[p]=o.encode('utf8')
def exact(s,a,b,n=1):
 assert s.count(a)==n,(a,s.count(a))
 return s.replace(a,b)
def block(s,key):
 pattern='(?ms)^  "'+key+r'": \{\r?\n.*?^  \}(?=,?\r?$)'
 m=re.search(pattern,s);assert m,key;return m.group()
def txt(p,a,b,n=1): mutate(p,lambda s:exact(s,a,b,n))
def script(n):return P/'assets/scripts'/n
assert not runtime.parent.exists() and not B.exists()
manifest=rd(M/'sprite-manifest.json')
target=246
factor=target/(282-Image.open(M/'frames/idle/00.png').getbbox()[1])
tiles={}; attaches={}; anim={}; counts={}
times={
'idle':[i*.12 for i in range(8)]+[.96],
'move':[i*.10 for i in range(10)]+[1],
'attack':[0,.055,.10,.145,.19,.24,.285,.33,.4,.49,.72,.88,1],
'die':[0,.12,.32,.55,1.05],
}
modes={'idle':'idle','walk':'move','attack':'attack','death':'die'}
for old,k in modes.items():
 seq=manifest['actions'][old]['frames']; counts[k]=len(seq); names=[]
 for i,f in enumerate(seq):
  im=Image.open(M/f).convert('RGBA')
  im=im.resize(tuple(round(n*factor) for n in im.size),Image.Resampling.LANCZOS)
  im.putalpha(im.getchannel('A').point(lambda a:0 if a<16 else a))
  l,t,r,b=im.getbbox()
  tile=Image.new('RGBA',(r-l+8,b-t+8));tile.alpha_composite(im.crop((l,t,r,b)),(4,4))
  name=f'{k}_{i:02d}';names.append(name);tiles[name]=tile
  attaches[name]={'type':'region','path':name,'x':round((l+(r-l)/2-manifest['anchor'][0]*factor)*2,4),'y':round((manifest['anchor'][1]*factor-t-(b-t)/2)*2,4),'width':tile.width*2,'height':tile.height*2}
 assert len(times[k])==len(names)+1
 anim[k]={'slots':{'frame':{'attachment':[{'time':round(t,6),'name':name} for t,name in zip(times[k],names+[names[0 if k in ('idle','move') else -1]])]}}}
W=2048;x=y=row=0;pos={}
for name,im in sorted(tiles.items(),key=lambda p:-p[1].height):
 if x+im.width>W:y+=row;x=row=0
 pos[name]=(x,y);x+=im.width;row=max(row,im.height)
H=2**(y+row-1).bit_length()
atlas=Image.new('RGBA',(W,H));lines=[BASE+'.png',f'size: {W},{H}','format: RGBA8888','filter: Linear,Linear','repeat: none']
for n,im in tiles.items():
 x,y=pos[n];atlas.alpha_composite(im,(x,y))
 lines.extend([n,'  rotate: false',f'  xy: {x}, {y}',f'  size: {im.width}, {im.height}',f'  orig: {im.width}, {im.height}','  offset: 0, 0','  index: -1'])
 assert atlas.crop((x,y,x+im.width,y+im.height)).tobytes()==im.tobytes()
bounds=[round(t,4) for t in [min(a['x']-a['width']/2 for a in attaches.values()),min(a['y']-a['height']/2 for a in attaches.values()),max(a['x']+a['width']/2 for a in attaches.values()),max(a['y']+a['height']/2 for a in attaches.values())]]
metrics={'height':target*2,'width':int(attaches['idle_00']['width']-16),'shadowWidth':125,'shadowX':0,'previewBounds':bounds}
skeleton={'skeleton':{'spine':'3.8.99','width':metrics['width'],'height':metrics['height'],'images':'./'},'bones':[{'name':'root'}],'slots':[{'name':'frame','bone':'root','attachment':'idle_00'}],'skins':[{'name':'default','attachments':{'frame':attaches}}],'animations':anim}
from io import BytesIO
io=BytesIO();atlas.save(io,format='PNG')
staged={runtime.with_suffix('.png'):io.getvalue(),Path(str(runtime)+'Pixels.atlas'):('\n'.join(lines)+'\n').encode(),Path(str(runtime)+'Pixels.json'):jd(skeleton)}
ref=Q/'spine/fire-lizard-frames/FireLizardFrames'
exts=('.png','Pixels.atlas','Pixels.json')
uid=lambda n:str(uuid.uuid5(uuid.NAMESPACE_URL,'xdk/20261130/zuma24/'+n))
pairs={rd(Path(str(ref)+e+'.meta'))['uuid']:uid(e) for e in exts}
for e in exts:
 s=Path(str(ref)+e+'.meta').read_text('utf-8-sig').replace('FireLizardFrames',BASE)
 for a,b in pairs.items():s=s.replace(a,b)
 staged[Path(str(runtime)+e+'.meta')]=s.encode()
folder=rd(Path(str(ref.parent)+'.meta'));folder['uuid']=uid('dir');staged[Path(str(runtime.parent)+'.meta')]=jd(folder)
cat=Q/'data/monster-catalog.json'
txt(cat,'"id": "huangquanLeader",\n      "name": "黄泉教主",\n      "skeleton": "spine/huangquan-leader-frames/HuangquanLeaderFrames",\n      "spawnKey": "huangquanLeaderSpawns"',f'"id": "zumaLeader",\n      "name": "祖玛教主",\n      "skeleton": "{relpath}",\n      "spawnKey": "zumaLeaderSpawns"')
# Preserve the shelved template, and its media/metrics files, without advertising it in the active roster.
mutate(cat,lambda s:exact(s,'  "monsters": [','  "monsters": [\n    {"id":"huangquanLeader","name":"黄泉教主","skeleton":"spine/huangquan-leader-frames/HuangquanLeaderFrames","previewOnly":true},'))
px=Q/'data/monster-pixels.json'; pxdata=rd(px);assert 'zumaLeader' not in pxdata['monsters'];pxdata['monsters']['zumaLeader']=metrics;u[px]=jd(pxdata)
spawn=script('MapMonsterSpawns.ts');txt(spawn,'"monsterId": "huangquanLeader"','"monsterId": "zumaLeader"',5)
temp=script('MonsterTemplates.ts')
def template(s):
 h=block(s,'huangquanLeader');z=block(s,'zumaLeader')
 clone=h.replace('huangquanLeader','zumaLeader').replace('黄泉教主','祖玛教主').replace('610148','610150')
 assert '61015001' in clone and '"category": "boss"' in clone
 h_off=h.replace('"enabled": true','"enabled": false').replace('"status": "field"','"status": "disabled"')
 return exact(exact(exact(exact(s,z,clone),h,h_off),'        huangquanLeader: [HUANGQUAN_LEADER_HP','        zumaLeader: [HUANGQUAN_LEADER_HP'),'MONSTER_TEMPLATES.dragonMoth.reward=','MONSTER_TEMPLATES.huangquanLeader.reward=MONSTER_REWARDS.huangquanLeader;\nMONSTER_TEMPLATES.dragonMoth.reward=')
mutate(temp,template)
reward=script('MonsterRewards.ts')
mutate(reward,lambda s:exact(s,'  "niumoKing": {',block(s,'huangquanLeader').replace('"huangquanLeader":','"zumaLeader":',1)+',\n  "niumoKing": {'))
txt(script('MonsterRoster.ts'),"'scorpion','huangquanLeader','womaGuard'","'scorpion','zumaLeader','womaGuard'")
txt(script('MonsterTestViewer.ts'),"['scarecrow','centipede','zumaLeader']","['scarecrow','centipede','huangquanLeader']")
txt(script('DemoGame.ts'),"(u.kind==='bloodZombie'||u.kind==='huangquanLeader'||","(u.kind==='bloodZombie'||u.kind==='zumaLeader'||u.kind==='huangquanLeader'||")
# Raw map fallbacks are also reconciled; the runtime field still takes the authoritative five rows above.
def spremove(s,key,replacement):
 p=re.compile(r'(?ms)^  "'+key+r'": \[\r?\n.*?^  \](?=,|\r?$)')
 x,n=p.subn(replacement,s);assert n==1,(key,n);return x
points=[(31.125,1.875),(44.875,16.125),(-19.375,82.625),(-86.125,6.875),(-67.375,-70.875)]
def fieldraw(s):
 assert 'zumaLeaderSpawns' not in s
 value=json.dumps([{'x':x,'y':y} for x,y in points],indent=2).replace('\n','\n  ')
 return spremove(s,'huangquanLeaderSpawns','  "zumaLeaderSpawns": '+value)
mutate(Q/'data/maps/woma-temple.json',fieldraw)
txt(Q/'data/maps/monster-showcase.json','"huangquanLeaderSpawns"','"zumaLeaderSpawns"')
mutate(Q/'data/maps/plague-land.json',lambda s:spremove(s,'zumaLeaderSpawns','  "zumaLeaderSpawns": []'))
txt(Q/'data/map-catalog.json','五只黄泉教主','五只祖玛教主')
txt(Q/'data/map-catalog.json','黄泉、牛魔王','祖玛教主、牛魔王')
txt(Q/'data/mengzhong-world-map.json','五只黄泉教主','五只祖玛教主',2)
def support(f):return P/'tools'/f
for f in ('boss-defeat-time-test.cjs','equipment-drop-tables-20261116-browser.cjs','equipment-drop-tables-20261116-test.cjs','monster-balance-20261116-test.cjs','monster-rewards-20261116-test.cjs','monster-map-allocation-20261116-browser.cjs','monster-map-allocation-20261116-test.cjs'):
 p=support(f);mutate(p,lambda s:s.replace('huangquanLeader','zumaLeader'))
p=support('field-boss-spawns-test.cjs')
txt(p,"womaTemple:{kind:'huangquanLeader'","womaTemple:{kind:'zumaLeader'")
# Document fixed old key compatibility and check every old slot in the regression.
p=script('MapMonsterSpawns.ts')
txt(p,'  "womaTemple": [','  // Preserve these IDs from existing saves: old Huangquan slots now spawn Zuma Leader.\n  "womaTemple": [')
B.mkdir(parents=True)
active=A/'frame-animation-active.json'; resource=P/'resource-manifest.json'
for p in [*u,active,resource]:
 out=B/'before'/p.relative_to(P);out.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,out)
for p,data in u.items(): p.write_bytes(data)
def refhash(p):
 h=sha(p.read_bytes());dst=A/'frame-runtime-masters'/h/p.name
 dst.parent.mkdir(parents=True,exist_ok=True)
 if not dst.exists():shutil.copy2(p,dst)
 assert sha(dst.read_bytes())==h
 return h,dst.relative_to(P).as_posix()
files={};masters={}
for p,data in staged.items():
 p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(data)
 key=p.relative_to(P).as_posix();files[key],masters[key]=refhash(p)
av=rd(active)
receipt={'d2SourceSlot':1360,'d2BodyHeightWithoutShadow':123,'targetTextureHeight':target,'spineGeometryPerPixel':2,'attackContactSeconds':.4,'clipSeconds':1,'fixedAnchor':manifest['anchor'],'art':'24','originalAttack':'zuma24-d2-attack.mp4','frames':counts}
av['monsters']['zumaLeader']={'skeleton':relpath,'files':files,'masters':masters,'metrics':metrics,'currentCalibration':receipt,'currentFrameCounts':counts}
for p in (px,cat):
 key=p.relative_to(P).as_posix();h,m=refhash(p)
 av['dataReceipts']=[r for r in av.get('dataReceipts',[]) if r.get('runtime')!=key]+[{'runtime':key,'master':m,'sha256':h}]
active.write_bytes(jd(av))
reg=rd(resource);table={r['path'].replace('\\','/'):r for r in reg['resources']}
for p in [*u,*staged]:
 if not p.is_relative_to(Q):continue
 key=p.relative_to(P).as_posix()
 if key not in table:
  table[key]={'path':key};reg['resources'].append(table[key])
 h=sha(p.read_bytes());table[key].update(sha256=h,source=p.as_posix(),sourceSha256=h)
reg['resourceCount']=len(reg['resources']);resource.write_bytes(jd(reg))
(B/'source').mkdir()
for f in ['zuma24-d2-attack.mp4','zuma24-d2-walk.mp4','zuma24-d2-idle.mp4','death-sheet.png','sprite-manifest.json','frame-preview.png']:shutil.copy2(M/f,B/'source'/f)
shutil.copytree(M/'frames',B/'source/frames')
shutil.copy2(__file__,B/'source/install.py')
(B/'receipt.json').write_bytes(jd(receipt))
print(receipt, metrics, atlas.size)
