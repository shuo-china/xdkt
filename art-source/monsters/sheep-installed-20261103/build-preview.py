from pathlib import Path
import json,base64
R=Path(__file__).resolve().parent
body={'trunk':{'x':-95,'y':36,'scale':.30},'head':{'anchor':[166,260],'position':[36,88],'scale':.30},'head-closed':{'anchor':[170,261],'position':[36,88],'scale':.30},'tail':{'anchor':[104,100],'position':[-91,87],'scale':.19}}
legs=[
 {'id':'hind-far','root':[94,45],'knee':[32,157],'toe':[80,281],'anchor':[-47,113],'scale':.25,'side':'far','anatomy':'far hind, backward hock'},
 {'id':'fore-far','root':[70,40],'knee':[42,170],'toe':[78,289],'anchor':[45,113],'scale':.27,'side':'far','anatomy':'far fore, elbow/carpus'},
 {'id':'hind-near','root':[94,53],'knee':[28,193],'toe':[76,345],'anchor':[-74,116],'scale':.25,'side':'near','anatomy':'near hind, backward hock'},
 {'id':'fore-near','root':[75,52],'knee':[61,210],'toe':[98,372],'anchor':[18,120],'scale':.25,'side':'near','anatomy':'near fore, elbow/carpus'}]
for l in legs:l.update({'rotation':0})
actions=[{'id':i,'label':n,'duration':d} for i,n,d in [('idle','待机',1.6),('walk','行走',1.0),('run','奔跑',.66),('attack','顶撞',.8),('hit','受击',.4),('die','倒伏',1.2)]]
rig={'version':'sheep-lgl-20261103','source':'M=1038 LGL frame sprites; reconstructed joints, NOT native skeleton extraction','units':'trainer body height 320 pixels','view':'three-quarter front facing image-right','modelScale':1.03,'body':body,'legs':legs,'bodyPivot':[-10,105],'neckRoot':[24,91],'actions':actions}
(R/'rig.json').write_text(json.dumps(rig,ensure_ascii=False,indent=2),encoding='utf-8')
parts=json.loads((R/'parts-crops.json').read_text('utf-8'))
mapping=[]
for p in parts:
 b=next((x for x in legs if x['id']==p['id']),None) or body[p['id']]
 mapping.append({**p,**b,'parent':'body' if p['id']!='head-closed' else 'neck/head variant','layer':parts.index(p),'note':'actual alpha crop and measured anatomical joint; atlas position is not side identity'})
(R/'part-map.json').write_text(json.dumps(mapping,ensure_ascii=False,indent=2),encoding='utf-8')
for p in parts:p['data']='data:image/png;base64,'+base64.b64encode((R/p['file']).read_bytes()).decode()
refs=[]
for kind in ['Idle','Move','Attack','Hit']:
 for p in sorted((R/'reference').glob(f'1038_{kind}_*.png'),key=lambda p:int(p.name.split('_')[2])):
  refs.append({'action':kind,'frame':int(p.name.split('_')[2]),'data':'data:image/png;base64,'+base64.b64encode(p.read_bytes()).decode()})
d={'rig':rig,'parts':parts,'refs':refs,'master':'data:image/png;base64,'+base64.b64encode((R/'sheep.png').read_bytes()).decode()}
(R/'data.js').write_text('window.DATA='+json.dumps(d,ensure_ascii=False)+';',encoding='utf-8')
print('preview ready, parts',len(parts),'M frames',len(refs))
