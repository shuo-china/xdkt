from pathlib import Path
import base64,json
R=Path(__file__).resolve().parent
rig=json.loads((R/'rig.json').read_text('utf-8'))
parts=json.loads((R/'parts-crops.json').read_text('utf-8'))
for p in parts:
 p['data']='data:image/png;base64,'+base64.b64encode((R/p['file']).read_bytes()).decode()
refs=[]
for kind in ['Idle','Move','Attack','Hit']:
 for p in sorted((R/'reference').glob(f'1014_{kind}_*.png'),key=lambda x:int(x.name.split('_')[2])):
  refs.append({'action':kind,'frame':int(p.name.split('_')[2]),'data':'data:image/png;base64,'+base64.b64encode(p.read_bytes()).decode()})
master='data:image/png;base64,'+base64.b64encode((R/'evil-centipede.png').read_bytes()).decode()
(R/'data.js').write_text('window.DATA='+json.dumps({'rig':rig,'parts':parts,'refs':refs,'master':master},ensure_ascii=False)+';',encoding='utf-8')
print('Preview data built; no runtime game assets modified.')
