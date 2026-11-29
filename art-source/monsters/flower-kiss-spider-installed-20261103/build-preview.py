from pathlib import Path
from PIL import Image
import json,base64,math
R=Path(__file__).resolve().parent
def save(name,d):(R/name).write_text(json.dumps(d,ensure_ascii=False,indent=2),encoding='utf-8')
src=Image.open(R/'parts-generated.png').convert('RGBA');print('atlas',src.size)
names=['abdomen','head','fang-L','fang-R']+[f'leg-L{i}' for i in range(4)]+[f'leg-R{i}' for i in range(4)]
rows=[(0,365,[0,440,820,1130,1448]),(365,705,[0,440,800,1120,1448]),(705,1086,[0,440,800,1125,1448])]
(R/'parts').mkdir(exist_ok=True);parts=[]
for i,name in enumerate(names):
 y0,y1,xs=rows[i//4];x0,x1=xs[i%4:i%4+2];tile=src.crop((x0,y0,x1,y1));bb=tile.getchannel('A').point(lambda a:255 if a>20 else 0).getbbox();assert bb
 b=[x0+max(0,bb[0]-2),y0+max(0,bb[1]-2),x0+min(tile.width,bb[2]+2),y0+min(tile.height,bb[3]+2)];im=src.crop(b);im.save(R/'parts'/f'{name}.png')
 parts.append({'id':name,'file':f'parts/{name}.png','crop':b,'size':list(im.size)});print(name,b)
source=[[[400,510],[294,409],[44,684]],[[755,500],[638,430],[450,684]],[[1066,500],[965,442],[817,685]],[[1350,483],[1262,436],[1157,684]],[[76,845],[184,746],[430,1029]],[[480,832],[585,765],[788,1032]],[[839,828],[952,771],[1107,1030]],[[1178,815],[1270,772],[1380,1030]]]
target=[[[-65,194],[-137,74],[-262,219]],[[-58,216],[-154,143],[-269,327]],[[-53,233],[-153,217],[-234,420]],[[-48,247],[-84,267],[-127,449]]]
legs=[]
for i in range(8):
 p=parts[4+i];b=p['crop'];joints=[[x-b[0],y-b[1]] for x,y in source[i]];side=-1 if i<4 else 1;world=[[x*(-side),y] for x,y in target[i%4]]
 legs.append({'id':p['id'],'sourceJoints':joints,'bindJoints':world,'widthScale':.64,'phase':(i%4%2)*.5+(0 if i<4 else .5),'jointBlendPixels':14})
body={'abdomen':{'x':-93,'y':0,'width':186},'head':{'x':-61,'y':203,'width':122},'fang-L':{'x':-38,'y':267,'width':34},'fang-R':{'x':4,'y':267,'width':34}}
for name,b in body.items():
 p=next(p for p in parts if p['id']==name);b['scale']=b['width']/p['size'][0]
actions=[{'id':a,'label':label,'duration':duration} for a,label,duration in [('idle','待机',1.6),('walk','爬行',.8),('attack','攻击',.8),('hit','受击',.55),('die','死亡',1.4)]]
rig={'name':'花吻蜘蛛','catalogId':'appr-117','trainerHeight':320,'targetSize':[550,451],'origin':[330,42],'canvas':[660,550],'body':body,'legs':legs,'actions':actions,'jointSource':'Measured on the newly generated component pixels; bind pose fitted to the approved full character. Continuous mesh blend at each knee. M 1014 has sprites, no original skeleton.','deathSource':'Authored collapse/foreshortening; M has no death animation.'}
save('rig.json',rig);save('parts-crops.json',parts)
b64=lambda p:'data:image/png;base64,'+base64.b64encode(p.read_bytes()).decode()
refs=[]
for kind in ['Idle','Move','Attack','Hit']:
 for p in sorted((R/'reference').glob(f'1014_{kind}_*.png'),key=lambda p:int(p.name.split('_')[2])):refs.append({'action':kind,'frame':int(p.name.split('_')[2]),'data':b64(p)})
(R/'data.js').write_text('window.DATA='+json.dumps({'rig':rig,'parts':parts,'refs':refs,'atlas':b64(R/'parts-generated.png'),'master':b64(R/'flower-kiss-spider.png')},ensure_ascii=False)+';',encoding='utf-8')
template=(R.parent/'steel-fang-spider-20261102/index.html').read_text(encoding='utf-8').replace('钢牙蜘蛛','花吻蜘蛛').replace('棕铜硬甲 · 背部尖刺 · 双钢牙','紫色甲壳 · 条纹长腿 · 红色双牙').replace('433 × 361','550 × 451').replace('宽 96、高 80','宽 122、高 100').replace('80 / 71','100 / 71').replace('96 / 71','122 / 71').replace('steel-fang-spider.png','flower-kiss-spider.png')
(R/'index.html').write_text(template,encoding='utf-8')
