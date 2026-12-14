"""Author side-view Spine meshes from unchanged imagegen cutouts, then pack original RGBA."""
from pathlib import Path
from PIL import Image
import json,math

ROOT=Path('E:/game'); PROJECT=ROOT/'Project'; REV='monster-review-sideview-20261105'
NAMES=['abdomen','head','fang-near','fang-far']+[f'leg-near-{i}' for i in range(4)]+[f'leg-far-{i}' for i in range(4)]
SPECS={
 'steel-fang-spider':dict(id='steelFangSpider',base='SteelFangSpider',area=431*364,
  abdomen=[250,160,390],head=[550,305,280],fangs=[[780,432,66],[819,417,48]],
  roots=[[385,410],[490,440],[595,455],[675,460],[425,365],[535,385],[655,405],[730,415]],
  scales=[.85,.85,.85,.75,.72,.76,.80,.80],
  joints=[[[330,460],[180,527],[86,650]],[[685,470],[565,543],[515,662]],[[1010,468],[940,540],[940,663]],[[1205,420],[1365,493],[1467,613]],
   [[302,805],[177,867],[98,968]],[[655,804],[558,876],[515,973]],[[984,800],[934,870],[945,975]],[[1200,780],[1360,839],[1450,940]]]),
 'evil-centipede':dict(id='evilCentipede',base='EvilCentipede',area=500*528,
  abdomen=[100,80,500],head=[450,225,440],fangs=[[834,449,190],[879,429,142]],
  roots=[[410,380],[525,425],[660,460],[775,480],[420,325],[560,365],[690,400],[810,427]],
  scales=[.90,.88,.82,.72,.90,.85,.82,.85],
  joints=[[[287,430],[159,527],[64,656]],[[594,422],[515,533],[453,663]],[[906,425],[863,531],[943,663]],[[1198,425],[1250,536],[1366,658]],
   [[261,810],[180,899],[111,1009]],[[584,804],[527,900],[482,1015]],[[917,806],[883,913],[935,1023]],[[1251,813],[1251,910],[1340,1020]]]),
 'flower-kiss-spider':dict(id='flowerKissSpider',base='FlowerKissSpider',area=543*454,
  abdomen=[220,180,440],head=[560,315,330],fangs=[[831,480,76],[878,461,54]],
  roots=[[370,420],[510,450],[665,460],[790,460],[425,365],[555,393],[690,415],[790,425]],
  scales=[.85,.85,.65,.65,.80,.82,.72,.68],
  joints=[[[300,450],[119,491],[42,684]],[[640,460],[497,503],[446,695]],[[808,407],[849,517],[850,700]],[[1109,403],[1301,479],[1403,674]],
   [[254,820],[178,876],[84,1015]],[[580,811],[488,881],[444,1014]],[[828,804],[849,884],[819,1045]],[[1140,805],[1293,865],[1377,1030]]])
}

def smooth(x):
 x=max(0,min(1,x));return x*x*(3-2*x)
def rot(p,a):return [p[0]*math.cos(a)-p[1]*math.sin(a),p[0]*math.sin(a)+p[1]*math.cos(a)]
def wrap(a):return math.atan2(math.sin(a),math.cos(a))
def save(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')

def build(slug,output_root=None,attack_gain=1):
 s=SPECS[slug];r=ROOT/'outputs'/(slug+'-sideview-20261105');out=Path(output_root)/slug if output_root else r/'native-spine';out.mkdir(parents=True,exist_ok=True)
 crops={x['id']:x for x in json.loads((r/'parts-crops.json').read_text())}
 source=Image.open(r/'parts-generated.png').convert('RGBA');(r/'parts').mkdir(exist_ok=True)
 for name,crop in crops.items():source.crop(crop['crop']).save(r/'parts'/f'{name}.png')
 parts={n:Image.open(r/'parts'/f'{n}.png').convert('RGBA')for n in NAMES}
 # Static registration uses only uniform scales; pixels are never warped or recolored.
 placement={}
 for name,rect in [('abdomen',s['abdomen']),('head',s['head'])]+list(zip(['fang-near','fang-far'],s['fangs'])):
  x,y,w=rect;im=parts[name];placement[name]={'origin':[x,y],'scale':w/im.width}
 for j,name in enumerate(NAMES[4:]):
  crop=crops[name]['crop'];root=s['joints'][j][0];scale=s['scales'][j]
  placement[name]={'origin':[s['roots'][j][0]-(root[0]-crop[0])*scale,s['roots'][j][1]-(root[1]-crop[1])*scale],'scale':scale}
 bounds=[1e9,1e9,-1e9,-1e9]
 for name,p in placement.items():
  x,y=p['origin'];w,h=parts[name].size;k=p['scale'];bounds=[min(bounds[0],x),min(bounds[1],y),max(bounds[2],x+w*k),max(bounds[3],y+h*k)]
 factor=math.sqrt(s['area']/((bounds[2]-bounds[0])*(bounds[3]-bounds[1])));center=(bounds[0]+bounds[2])/2;floor=bounds[3]
 world=lambda p:[(p[0]-center)*factor,(floor-p[1])*factor]
 bones=[{'name':'root'},{'name':'body','parent':'root'}];bind={'root':([0,0],0),'body':([0,0],0)}
 def addbone(name,parent,point,angle=0):
  pp,pa=bind[parent];pos=rot([point[0]-pp[0],point[1]-pp[1]],-pa)
  bones.append({'name':name,'parent':parent,'x':pos[0],'y':pos[1],'rotation':math.degrees(angle-pa)});bind[name]=(point,angle)
 head=s['head'];addbone('head','body',world([head[0]+head[2]*.25,head[1]+head[2]*parts['head'].height/parts['head'].width*.65]))
 for name in ['fang-near','fang-far']:
  p=placement[name];im=parts[name];addbone(name,'head',world([p['origin'][0]+im.width*p['scale']*.3,p['origin'][1]+im.height*p['scale']*.18]))
 legs=[]
 for j,name in enumerate(NAMES[4:]):
  crop=crops[name]['crop'];p=placement[name];points=[world([p['origin'][0]+(x-crop[0])*p['scale'],p['origin'][1]+(y-crop[1])*p['scale']])for x,y in s['joints'][j]]
  root,knee,toe=points;a=math.dist(root,knee);b=math.dist(knee,toe);ra=math.atan2(knee[1]-root[1],knee[0]-root[0]);rb=math.atan2(toe[1]-knee[1],toe[0]-knee[0]);bend=1 if wrap(rb-ra)>=0 else -1
  addbone(name+'-upper','body',root,ra);addbone(name+'-lower',name+'-upper',knee,rb)
  legs.append(dict(name=name,root=root,knee=knee,toe=toe,a=a,b=b,ra=ra,rb=rb,bend=bend,phase=(j%2)*.5+(0.5 if j>=4 else 0)))
 order=[f'leg-far-{j}'for j in range(4)]+['abdomen','head','fang-far','fang-near']+[f'leg-near-{j}'for j in range(4)]
 # Let the forehead cover the mouth roots and the carapace cover proximal leg overlaps.
 order=[f'leg-far-{j}'for j in range(4)]+['abdomen']+[f'leg-near-{j}'for j in range(4)]+['fang-far','fang-near','head']
 atlas=Image.new('RGBA',(2048,2048));regions={};x=y=4;row=0
 for name in order:
  im=parts[name];w,h=im.size
  if x+w+4>2048:x=4;y+=row+8;row=0
  assert y+h+4<=2048
  atlas.paste(im,(x,y));regions[name]=[x,y,w,h];x+=w+8;row=max(row,h)
 atlas.save(out/(s['base']+'.png'))
 lines=[s['base']+'.png','size: 2048,2048','format: RGBA8888','filter: Linear,Linear','repeat: none']
 for n,(x,y,w,h)in regions.items():lines += [n,'  rotate: false',f'  xy: {x}, {y}',f'  size: {w}, {h}',f'  orig: {w}, {h}','  offset: 0, 0','  index: -1']
 (out/(s['base']+'Pixels.atlas')).write_text('\n'.join(lines)+'\n')
 indices={b['name']:i for i,b in enumerate(bones)};attachments={};legmap={l['name']:l for l in legs}
 for name in order:
  im=parts[name];w,h=im.size;p=placement[name];leg=legmap.get(name);nx,ny=(10,16)if leg else(1,1);uv=[];vertices=[];triangles=[]
  for iy in range(ny+1):
   for ix in range(nx+1):
    u,v=ix/nx,iy/ny;uv += [u,v];q=world([p['origin'][0]+u*w*p['scale'],p['origin'][1]+v*h*p['scale']])
    if leg:
     knee=leg['knee'];direction=[math.cos(leg['rb']),math.sin(leg['rb'])];distance=(q[0]-knee[0])*direction[0]+(q[1]-knee[1])*direction[1]
     weight=smooth((distance+10*factor)/(24*factor));influences=[(name+'-upper',1-weight),(name+'-lower',weight)]
    else:influences=[('body'if name=='abdomen'else name,1)]
    influences=[(b,z)for b,z in influences if z>1e-7];vertices.append(len(influences))
    for bone,weight in influences:
     bp,angle=bind[bone];local=rot([q[0]-bp[0],q[1]-bp[1]],-angle);vertices += [indices[bone],round(local[0],5),round(local[1],5),round(weight,7)]
  for iy in range(ny):
   for ix in range(nx):
    a=iy*(nx+1)+ix;b=a+1;c=a+nx+2;d=a+nx+1;triangles += [a,c,b,a,d,c]
  attachments[name]={name:{'type':'mesh','path':name,'uvs':uv,'triangles':triangles,'vertices':vertices,'width':w,'height':h}}
 animations={};durations={'idle':2,'move':1.1,'attack':1.2,'hurt':.3,'die':1.4}
 for action,duration in durations.items():
  tracks={b['name']:{'rotate':[]} for b in bones if b['name']!='root'};tracks['body']['translate']=[];tracks['head']['translate']=[]
  count=round(duration*30)
  for frame in range(count+1):
   t=duration*frame/count;phase=frame/count;dx=dy=headx=heady=0;collapse=0;fang=0;headangle=0
   if action=='idle':dy=math.sin(phase*math.tau)*1.6*factor
   if action=='move':dy=math.sin(phase*math.tau*2)*1.8*factor
   if action=='attack':
    wind=smooth(t/.28)*(1-smooth((t-.28)/.12));strike=smooth((t-.30)/.10)*(1-smooth((t-.55)/.4));dx=(-9*wind+22*strike)*factor;headx=(-2*wind+8*strike)*factor;fang=12*wind-10*strike
    dx*=attack_gain;headx*=attack_gain;fang*=attack_gain
   if action=='hurt':dx=-10*math.sin(phase*math.pi)*factor;headangle=4*math.sin(phase*math.pi)
   if action=='die':collapse=smooth(phase/.85);dy=-45*collapse*factor;dx=12*collapse*factor;headangle=-12*collapse;fang=-10*collapse
   tracks['body']['translate'].append({'time':round(t,6),'x':dx,'y':dy});tracks['head']['translate'].append({'time':round(t,6),'x':headx,'y':heady})
   tracks['body']['rotate'].append({'time':round(t,6),'angle':0});tracks['head']['rotate'].append({'time':round(t,6),'angle':headangle})
   for name,sign in [('fang-near',1),('fang-far',-1)]:tracks[name]['rotate'].append({'time':round(t,6),'angle':fang*sign})
   for leg in legs:
    root=[leg['root'][0]+dx,leg['root'][1]+dy];toe=leg['toe'].copy()
    if action=='move':
     q=(phase+leg['phase'])%1
     if q<.6:toe[0]+=(1-q/.6*2)*12*factor
     else:z=(q-.6)/.4;toe[0]+=(-1+2*z)*12*factor;toe[1]+=math.sin(z*math.pi)*14*factor
    if action=='die':toe[0]+=(leg['root'][0]-toe[0])*.28*collapse;toe[1]+=25*factor*collapse
    vx,vy=toe[0]-root[0],toe[1]-root[1];a,b=leg['a'],leg['b'];d=max(abs(a-b)+.001,min(a+b-.001,math.hypot(vx,vy)));beta=leg['bend']*math.acos(max(-1,min(1,(d*d-a*a-b*b)/(2*a*b))));alpha=math.atan2(vy,vx)-math.atan2(b*math.sin(beta),a+b*math.cos(beta))
    tracks[leg['name']+'-upper']['rotate'].append({'time':round(t,6),'angle':math.degrees(wrap(alpha-leg['ra']))})
    tracks[leg['name']+'-lower']['rotate'].append({'time':round(t,6),'angle':math.degrees(wrap(beta-wrap(leg['rb']-leg['ra'])))})
  animations[action]={'bones':tracks}
 doc={'skeleton':{'spine':'3.8.99','width':round((bounds[2]-bounds[0])*factor),'height':round((bounds[3]-bounds[1])*factor),'images':'./'},'bones':bones,'slots':[{'name':n,'bone':'root','attachment':n}for n in order],'skins':[{'name':'default','attachments':attachments}],'animations':animations}
 (out/(s['base']+'Pixels.json')).write_text(json.dumps(doc,separators=(',',':')),encoding='utf8')
 if output_root:r=out  # Keep the previous revision's registration intact.
 save(r/'part-map.json',{'revision':REV,'view':'elevated three-quarter side; anatomical forward screen right; whole actor mirror only','parts':[{**crops[n],**placement[n],'anatomy':n,'jointLandmarksInSource':s['joints'][NAMES[4:].index(n)]if n in NAMES[4:]else None}for n in NAMES],'uniformFinalScale':factor,'sourceBounds':bounds,'legs':legs,'displayBody':[doc['skeleton']['width'],doc['skeleton']['height']],'animation':'new weighted two-bone continuous legs; toe-target locomotion and bite at 400 ms; no sprint action'})
 print(slug,doc['skeleton']['width'],doc['skeleton']['height'],len(bones),'weighted bones')

if __name__=='__main__':
 for slug in SPECS:build(slug)
