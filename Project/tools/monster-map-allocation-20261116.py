from pathlib import Path
import json, math, shutil
import numpy as np
from scipy import ndimage
R=Path(__file__).resolve().parents[1]; D=R/'assets/resources/data'; V='monster-map-allocation-20261116'; B=R/'reports'/V/'before'
spec={
'square-forest':(['deer','sheep','orc'],None),
'lost-desert':(['redBoar','whiteBoar','scorpionSnake'],'corpseKing'),
'centipede-cave':(['steelFangSpiderNew','blackJawSpider','scorpion'],'evilCentipede'),
'woma-forest-temple':(['womaGuard','womaWarlord'],'womaLeader'),
'woma-temple':(['zumaStatue','zumaGuardian','bloodZombie'],'huangquanLeader'),
'demon-dragon-wasteland':(['demonDragonBladesman','demonDragonBruiser'],'magicDragonLord'),
'scorching-canyon':([],'niumoKing')}
files=[D/'maps'/f'{s}.json' for s in spec]+[D/'map-catalog.json',D/'economy-config.json']
assert not B.exists(), 'Backup already exists; refuse repeated install'
for p in files:
 target=B/p.relative_to(R);target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,target)
for name,(normal,boss) in spec.items():
 p=D/'maps'/f'{name}.json';m=json.loads(p.read_text(encoding='utf-8-sig'));g=m['collisionGrid']
 grid=np.array([np.frombuffer(s.encode('ascii'),dtype=np.uint8)==49 for s in g['passable']]);clear=ndimage.distance_transform_edt(grid,sampling=(g['cellHeight'],g['cellWidth']))>=1.3
 labels,_=ndimage.label(clear);h=m['heroSpawn'];hr=math.floor((g['originY']-h['y'])/g['cellHeight']);hc=math.floor((h['x']-g['originX'])/g['cellWidth'])
 # Find the connected body-clear component closest to the actual spawn.
 if not labels[hr,hc]:
  rr,cc=np.nonzero(clear);idx=np.argmin((rr-hr)**2+(cc-hc)**2);hr,hc=int(rr[idx]),int(cc[idx])
 component=labels[hr,hc];rr,cc=np.nonzero(labels==component)
 stride=max(1,round(1.5/min(g['cellWidth'],g['cellHeight'])));mask=(rr%stride==0)&(cc%stride==0);rr,cc=rr[mask],cc[mask]
 xs=g['originX']+(cc+.5)*g['cellWidth'];ys=g['originY']-(rr+.5)*g['cellHeight'];dh=np.hypot(xs-h['x'],ys-h['y'])
 limit=65 if name!='square-forest' else 29;eligible=(dh>=9)&(dh<=limit);xs,ys,dh=xs[eligible],ys[eligible],dh[eligible];assert len(xs)>20,(name,len(xs))
 occupied=[];assign={}
 # A single boss is placed away from the entry; ordinary creatures occupy distinct clear areas.
 if boss:
  i=int(np.argmax(dh));assign[boss+'Spawns']=[{'x':round(float(xs[i]),6),'y':round(float(ys[i]),6)}];occupied.append((xs[i],ys[i]))
 kinds=normal*3
 for n,kind in enumerate(kinds):
  angle=2*math.pi*n/max(1,len(kinds))+0.37;radius=(18+(n%3)*11) if name!='square-forest' else (13+(n%3)*4)
  tx=h['x']+math.cos(angle)*radius;ty=h['y']+math.sin(angle)*radius
  penalty=(xs-tx)**2+(ys-ty)**2
  for x,y in occupied:penalty+=np.where((xs-x)**2+(ys-y)**2<36,1e8,0)
  i=int(np.argmin(penalty));assert penalty[i]<1e8,(name,kind);pt={'x':round(float(xs[i]),6),'y':round(float(ys[i]),6)};assign.setdefault(kind+'Spawns',[]).append(pt);occupied.append((xs[i],ys[i]))
 for k in list(m):
  if k.endswith('Spawns') and k!='previewSpawns':m[k]=[]
 for k,v in assign.items():m[k]=v
 if name=='square-forest':m['safeZone']=False
 p.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');print(name,{k:len(v) for k,v in assign.items()})
p=D/'map-catalog.json';c=json.loads(p.read_text(encoding='utf-8-sig'))
desc={'squareForest':'林间草地栖息着鹿、羊与半兽人。','lostDesert':'沙地与遗迹间有红野猪、白野猪和蝎蛇，尸王盘踞深处。','centipedeCave':'洞中栖息着蝎子和蜘蛛，邪恶钳虫守在深处。','womaForestTemple':'沃玛卫士与战将守卫古寺，沃玛教主坐镇深处。','womaTemple':'祖玛雕像、祖玛卫士与血僵尸游荡，黄泉教主盘踞遗迹。','demonDragonWasteland':'魔龙刀兵与力士巡守荒原，魔龙教主坐镇深处。','scorchingCanyon':'险峻峡谷深处盘踞着牛魔王。'}
for m in c['maps']:
 if m['id'] in desc:m['description']=desc[m['id']]
 if m['id']=='squareForest':m['mode']='field'
p.write_text(json.dumps(c,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
p=D/'economy-config.json';e=json.loads(p.read_text(encoding='utf-8-sig'))
# Use the existing forest and Woma normal-reward tables for their actual map IDs.
for source,target,name in [('noviceCamp','squareForest','森林'),('womaTemple','womaForestTemple','沃玛寺庙')]:
 if not any(x['mapId']==target for x in e['normalMonsterRewards']):
  row=next(x for x in e['normalMonsterRewards'] if x['mapId']==source).copy();row['id']+='-actual';row['mapId']=target;row['name']=name;e['normalMonsterRewards'].append(row)
next(x for x in e['bosses'] if x['id']=='B2')['currentDeployedMapId']='womaForestTemple'
p.write_text(json.dumps(e,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Saved backups:',B)
