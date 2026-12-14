from pathlib import Path
from PIL import Image
import json
R=Path(__file__).resolve().parent
def dump(n,v):(R/n).write_text(json.dumps(v,ensure_ascii=False,indent=2),'utf-8')
im=Image.open(R/'parts-generated.png').convert('RGBA');(R/'parts').mkdir(exist_ok=True)
# Actual image inspected: torso is CENTER, not the first requested cell.
cells=[('fang-L',(0,0,440,530)),('abdomen',(440,0,870,530)),('fang-R',(870,0,1312,530))]
for row,side in [(1,'L'),(2,'R')]:
 for i,(x0,x1) in enumerate([(0,440),(440,870),(870,1312)]):cells.append((f'leg-{side}{i}',(x0,530 if row==1 else 850,x1,850 if row==1 else 1199)))
parts=[]
for name,box in cells:
 tile=im.crop(box);b=tile.getchannel('A').point(lambda a:255 if a>20 else 0).getbbox();b=[max(0,b[0]-2),max(0,b[1]-2),min(tile.width,b[2]+2),min(tile.height,b[3]+2)];crop=[box[0]+b[0],box[1]+b[1],box[0]+b[2],box[1]+b[3]]
 out=im.crop(crop);out.save(R/'parts'/f'{name}.png');parts.append({'id':name,'file':f'parts/{name}.png','crop':crop,'size':out.size,'source':'parts-generated.png'});print(name,crop,out.size)
dump('parts-crops.json',parts)
# Landmarks measured in the atlas coordinates, converted to crop coordinates.
landmarks={'leg-L0':[(369,668),(258,578),(92,817)],'leg-L1':[(799,682),(666,630),(515,822)],'leg-L2':[(1206,672),(1083,665),(936,819)],'leg-R0':[(100,994),(208,912),(385,1145)],'leg-R1':[(524,1016),(641,961),(804,1146)],'leg-R2':[(975,1006),(1106,1002),(1243,1147)]}
body={}
sizes={p['id']:p['size'] for p in parts}
sw,sh=sizes['abdomen'];body['abdomen']={'x':-sw*.94/2,'y':0,'scale':.94,'pivot':[sw/2,sh*.7]}
for name,root,anchor in [('fang-L',(285,271),(-43,437)),('fang-R',(1029,271),(43,437))]:
 p=next(p for p in parts if p['id']==name);pv=[root[0]-p['crop'][0],root[1]-p['crop'][1]];s=.44;body[name]={'x':anchor[0]-pv[0]*s,'y':anchor[1]-pv[1]*s,'scale':s,'pivot':pv}
legs=[]
for p in parts:
 if p['id'] not in landmarks:continue
 name=p['id'];sign=-1 if '-L' in name else 1;i=int(name[-1]);points=[[x-p['crop'][0],y-p['crop'][1]] for x,y in landmarks[name]]
 legs.append({'id':name,'root':points[0],'knee':points[1],'toe':points[2],'anchor':[sign*[58,65,63][i],[297,367,430][i]],'scale':[.65,.65,.65][i],'rotation':0,'phase':(i%2)*.5+(0 if sign<0 else .5)})
actions=[{'id':i,'label':l,'duration':d,'basis':b} for i,l,d,b in [('idle','待机',1.6,'M Idle, planted feet'),('walk','行走',.8,'M Move, adapted alternating tripod support'),('attack','攻击',.8,'M Attack anticipation and front thrust, adapted mandible pinch'),('hit','受击',.55,'M Hit pose with authored recoil and recovery'),('die','死亡',1.4,'Authored collapse; M DeathMotion false')]]
dump('rig.json',{'units':'pixels at trainer body height 320','source':'Original 1014 frame animation; reconstructed rig, not extracted bones','view':'elevated front; L/R are IMAGE sides, whole rig mirrored only','body':body,'legs':legs,'actions':actions,'jointCoverage':'continuous whole-limb mesh with two-bone blending, roots hidden beneath torso','hierarchy':{'root':['thorax'],'thorax':['mandibles','six hips'],'hip':'knee','knee':'toe'}})
