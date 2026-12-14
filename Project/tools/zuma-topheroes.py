# Follow the whole-character Zuma animation correction.
if __name__=='__main__':
 from pathlib import Path as _P
 import json as _J,subprocess as _S,sys as _Y
 _r=_P(__file__).resolve().parents[1]
 _a=_J.loads((_r/'art-source/monsters/zuma-leader-active.json').read_text(encoding='utf-8-sig'))
 if _a.get('revision')=='zuma-leader-unified-actions-20261105':
  _c=_Y.argv[1] if len(_Y.argv)>1 else 'verify'
  if _c in ['verify','compiled','scope']:raise SystemExit(_S.call([_Y.executable,'-X','utf8',str(_r/'tools/zuma-unified.py'),'verify' if _c=='scope' else _c]))
  raise SystemExit('Later whole-body actions installed; obsolete assembly refused.')

# Follow the complete articulated Zuma action revision.
if __name__=='__main__':
 from pathlib import Path as _P
 import json as _J,subprocess as _S,sys as _Y
 _r=_P(__file__).resolve().parents[1]
 _a=_J.loads((_r/'art-source/monsters/zuma-leader-active.json').read_text(encoding='utf-8-sig'))
 if _a.get('revision')=='zuma-leader-actions-20261105':
  _c=_Y.argv[1] if len(_Y.argv)>1 else 'verify'
  if _c in ['verify','compiled','scope']:raise SystemExit(_S.call([_Y.executable,'-X','utf8',str(_r/'tools/zuma-actions.py'),'verify' if _c=='scope' else _c]))
  raise SystemExit('Later complete actions installed; obsolete mutation refused.')

"""Versioned Zuma art replacement; one original RGBA image and continuous Spine skin."""
from pathlib import Path
from PIL import Image
import json, math, hashlib, shutil, sys
R=Path(__file__).resolve().parents[1]
V='zuma-leader-topheroes-20261105'
S=R.parent/'outputs'/V; A=R/'art-source/monsters'/V; P=R/'reports'/V
OWN=['assets/resources/spine/zuma-leader/'+n for n in ['ZumaLeader.png','ZumaLeaderPixels.atlas','ZumaLeaderPixels.json']]+['assets/resources/data/monster-pixels.json']
def read(p): return json.loads(p.read_text(encoding='utf-8-sig'))
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,v):
    p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def copy(a,b):
    b.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(a,b)
def inventory(r): return {p.relative_to(r).as_posix():sha(p) for p in (r/'assets').rglob('*') if p.is_file()}
def prepare():
    assert not (P/'Project-before-assets.json').exists(),'Snapshot already exists'
    for n,r in [('Project',R),('Demo',R.parent/'Demo')]:write(P/(n+'-before-assets.json'),inventory(r))
    for rel in OWN+['art-source/monsters/zuma-leader-active.json','tools/zuma-leader-verify.py']:copy(R/rel,P/'before'/rel)
    for p in S.glob('*'):
        if p.is_file():copy(p,A/'source'/p.name)
    print('Frozen current Project and Demo; saved previous Zuma assets')
def smooth(a,b,x):
    t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)
def lerp_points(rows,t):
    if t<=rows[0][0]:return rows[0][1]
    for (t0,v0),(t1,v1) in zip(rows,rows[1:]):
        if t<=t1:return v0+(v1-v0)*smooth(t0,t1,t)
    return rows[-1][1]
def build():
    im=Image.open(S/'master.png').convert('RGBA');w,h=im.size;alpha=im.getchannel('A');box=alpha.point(lambda a:255 if a>16 else 0).getbbox()
    scale=500/(box[3]-box[1]);origin=(615,box[3]); to_world=lambda p:((p[0]-origin[0])*scale,(origin[1]-p[1])*scale)
    # Measured against the new full-body source, not inherited atlas coordinates.
    definitions=[('root',None,(615,origin[1])),('torso','root',(620,690)),('head','torso',(665,440)),
      ('near_upper_arm','torso',(400,485)),('near_forearm','near_upper_arm',(285,655)),
      ('far_upper_arm','torso',(850,485)),('far_forearm','far_upper_arm',(935,650)),
      ('near_hip','torso',(490,790)),('near_knee','root',(445,950)),('near_foot','root',(420,1080)),
      ('far_hip','torso',(745,790)),('far_knee','root',(780,950)),('far_foot','root',(800,1045))]
    bones=[];pos={n:to_world(pt) for n,par,pt in definitions};idx={n:i for i,(n,_,_) in enumerate(definitions)}
    for name,par,pt in definitions:
        q=pos[name];p=pos[par] if par else (0,0)
        bones.append({'name':name,**({'parent':par} if par else {}),'x':round(q[0]-p[0],6),'y':round(q[1]-p[1],6)})
    def weights(x,y):
        left=lerp_points([(0,400),(450,470),(570,430),(700,390),(800,385),(900,365),(960,330),(1200,330)],y)
        right=lerp_points([(0,850),(450,825),(570,835),(700,875),(1050,890)],y)
        feather=22-14*smooth(650,780,y)
        nl=(1-smooth(left-feather,left+feather,x))*smooth(330,490,y)*(1-smooth(950,977,y))
        fr=smooth(right-feather,right+feather,x)*smooth(330,490,y)*(1-smooth(936,967,y))
        head=smooth(475,520,x)*(1-smooth(790,820,x))*(1-smooth(430,490,y))
        nl*=1-head;fr*=1-head
        legs=smooth(710,825,y)
        # The loincloth stays with the pelvis; exposed thighs blend under its edges.
        near=legs*(1-smooth(540,570,x))
        far=legs*smooth(705,740,x)
        if y>965:
            near=legs*(1-smooth(560,610,x));far=legs*smooth(660,710,x)
        near*=1-nl-fr;far*=1-nl-fr
        total=head+nl+fr+near+far
        result={'torso':max(0,1-total),'head':head}
        for pref,amount in [('near',nl),('far',fr)]:
            bend=smooth(600,730,y);result[pref+'_upper_arm']=amount*(1-bend);result[pref+'_forearm']=amount*bend
        for pref,amount in [('near',near),('far',far)]:
            k=smooth(800,950,y);f=smooth(960,1040,y)
            result[pref+'_hip']=amount*(1-k);result[pref+'_knee']=amount*k*(1-f);result[pref+'_foot']=amount*f
        result={n:v for n,v in result.items() if v>.00001};s=sum(result.values());return {n:v/s for n,v in result.items()}
    nx,ny=60,66;uv=[];verts=[];tri=[];points=[];weight_records=[]
    for j in range(ny+1):
        for i in range(nx+1):
            x,y=i*w/nx,j*h/ny;uv.extend([i/nx,j/ny]);v=to_world((x,y));points.append(v);weights_here=weights(x,y);weight_records.append(weights_here);verts.append(len(weights_here))
            for n,amount in weights_here.items():verts.extend([idx[n],round(v[0]-pos[n][0],6),round(v[1]-pos[n][1],6),round(amount,8)])
    for j in range(ny):
        for i in range(nx):
            if not alpha.crop((max(0,int(i*w/nx)-2),max(0,int(j*h/ny)-2),min(w,int((i+1)*w/nx)+3),min(h,int((j+1)*h/ny)+3))).getbbox():continue
            a=j*(nx+1)+i;b=a+1;c=a+nx+1;d=c+1;tri.extend([a,c,b,b,c,d])
    def motion(clip,t,duration):
        values={n:[0,0,0] for n in pos}
        if clip=='idle':
            z=math.sin(t/duration*2*math.pi);values['torso']=[0,1.7*z,0.3*z];values['head']=[0,0,-.4*z]
            values['near_upper_arm'][2]=-.7*z;values['far_upper_arm'][2]=.6*z
        elif clip=='walk':
            z=math.sin(t/duration*2*math.pi);bob=math.sin(t/duration*4*math.pi)
            values['torso']=[.9*z,1.7*bob,.7*z];values['head'][2]=-.7*z
            for pref,sgn in [('near',1),('far',-1)]:
                q=sgn*z;lift=max(0,q)*6.5;stride=q*8.5
                values[pref+'_foot']=[stride,lift,1.5*q]
                values[pref+'_knee']=[stride*.6,lift*.5,0]
                values[pref+'_upper_arm'][2]=sgn*z*4.5;values[pref+'_forearm'][2]=-sgn*z*2
        else:
            if clip=='attack':
                a=lerp_points([(0,0),(.22,-.45),(.4,1),(.53,.72),(.8,0)],t)
                values['torso']=[a*4,-abs(a)*2,-a*2]
                values['head'][2]=a*2.5
                values['near_upper_arm'][2]=-a*12;values['near_forearm'][2]=a*4
                values['far_upper_arm'][2]=a*11;values['far_forearm'][2]=-a*4
            else:
                a=1 if clip=='die' else lerp_points([(0,0),(.06,1),(.12,.8),(.22,0)],t)
                values['torso']=[-a*3,-a*3,a*3];values['head'][2]=-a*6
                values['near_upper_arm'][2]=-a*5;values['far_upper_arm'][2]=a*4
        return values
    animations={}
    for clip,duration in [('idle',.8),('walk',.6),('attack',.8),('hurt',.22),('die',1.8)]:
        tracks={n:{'translate':[],'rotate':[]} for n in pos if n!='root'};count=math.ceil(duration*30) if clip!='die' else 1
        for k in range(count+1):
            t=duration*k/count;values=motion(clip,t,duration)
            for n,tr in tracks.items():
                x,y,a=values[n];tr['translate'].append({'time':round(t,7),'x':round(x,6),'y':round(y,6)});tr['rotate'].append({'time':round(t,7),'angle':round(a,6)})
        animations[clip]={'bones':tracks}
    doc={'skeleton':{'spine':'3.8.99','width':round((box[2]-box[0])*scale,4),'height':500,'images':'./'},'bones':bones,'slots':[{'name':'body','bone':'root','attachment':'body'}],
      'skins':[{'name':'default','attachments':{'body':{'body':{'type':'mesh','path':'body','uvs':uv,'triangles':tri,'vertices':verts,'width':w,'height':h}}}}],'animations':animations}
    out=S/'runtime';out.mkdir(exist_ok=True);copy(S/'master.png',out/'ZumaLeader.png')
    (out/'ZumaLeaderPixels.atlas').write_text(f'ZumaLeader.png\nsize: {w},{h}\nformat: RGBA8888\nfilter: Linear,Linear\nrepeat: none\nbody\n  rotate: false\n  xy: 0, 0\n  size: {w}, {h}\n  orig: {w}, {h}\n  offset: 0, 0\n  index: -1\n',encoding='utf8')
    (out/'ZumaLeaderPixels.json').write_text(json.dumps(doc,separators=(',',':')),encoding='utf8')
    write(S/'rig-registration.json',{'source':'master.png','sourceSha256':sha(S/'master.png'),'alphaBounds':box,'uniformScale':scale,'bodyHeight':500,'bodyWidth':doc['skeleton']['width'],'origin':origin,'bones':definitions,'vertices':len(points),'triangles':len(tri)//3,'method':'Continuous weighted mesh over original unmodified RGBA. New measured landmarks; no image stretching or separately composited cutouts.','timings':{n:a for n,a in [('idle',.8),('walk',.6),('attack',.8),('hurt',.22),('die',1.8)]},'death':'Retained prior contract: static hurt pose followed by existing runtime fade; no authored fall/death.'})
    print('Built',len(bones),'bones,',len(points),'vertices,',len(tri)//3,'triangles; source image unchanged')
def install():
    before=read(P/'Project-before-assets.json')
    for rel in OWN:assert sha(R/rel)==before[rel], 'Concurrent change: '+rel
    receipt=[]
    for n in ['ZumaLeader.png','ZumaLeaderPixels.atlas','ZumaLeaderPixels.json']:
        dst=R/'assets/resources/spine/zuma-leader'/n;copy(S/'runtime'/n,dst);copy(dst,A/'masters'/n);receipt.append({'runtime':dst.relative_to(R).as_posix(),'master':(A/'masters'/n).relative_to(R).as_posix(),'sha256':sha(dst)})
    rig=read(S/'rig-registration.json');pixels=read(R/OWN[-1]);pixels['monsters']['zumaLeader'].update(width=rig['bodyWidth'],previewBounds=[-280,-30,290,530]);write(R/OWN[-1],pixels)
    for n in ['master.png','rig-registration.json','prompt-master.txt','general-rules.txt']:copy(S/n,A/'source'/n)
    write(A/'registration.json',{'revision':V,'previousRevision':read(P/'before/art-source/monsters/zuma-leader-active.json')['revision'],'receipts':receipt,'rig':rig,'imageGenerationCalls':1,'totalSessionImageGenerationCalls':4,'separatelyBilledApiCalls':0,'rejectedDesign':'outputs/zuma-leader-proportions-20261105 (three earlier generations, user rejected realism, not installed)','referenceStyle':'Original Top Heroes Troll and Ogre, not prior AI Zuma','mapAndEconomy':'Unchanged: plagueLand (47.25,-24.25), B3 economy and 45 minute respawn.','scope':OWN})
    active=read(R/'art-source/monsters/zuma-leader-active.json');active.update(revision=V,source=f'art-source/monsters/{V}/registration.json');write(R/'art-source/monsters/zuma-leader-active.json',active)
    print('Installed new art; retained placement amendment and all combat data')
def verify():
    reg=read(A/'registration.json')
    for q in reg['receipts']:assert sha(R/q['runtime'])==sha(R/q['master'])==q['sha256']
    assert sha(R/'assets/resources/spine/zuma-leader/ZumaLeader.png')==sha(S/'master.png')
    before=read(P/'Project-before-assets.json');after=inventory(R);changed=[k for k in before if after.get(k)!=before[k]]
    protected=[k for k in before if k.startswith('assets/resources/data/maps/') or k in ['assets/resources/data/economy-config.json','assets/resources/data/map-catalog.json','assets/scripts/MonsterConfig.ts','assets/scripts/Battle.ts','assets/scripts/DemoGame.ts']]
    for k in protected:assert after[k]==before[k],k
    old=read(P/'before/assets/resources/data/monster-pixels.json');new=read(R/'assets/resources/data/monster-pixels.json');old['monsters'].pop('zumaLeader');new['monsters'].pop('zumaLeader');assert old==new
    active=read(R/'art-source/monsters/zuma-leader-active.json');previous=read(P/'before/art-source/monsters/zuma-leader-active.json');assert active['placementRevision']==previous['placementRevision'] and active['placementSource']==previous['placementSource']
    write(P/'scope.json',{'changed':changed,'added':sorted(after.keys()-before.keys()),'removed':sorted(before.keys()-after.keys()),'protectedMapsRulesAndTS':len(protected),'demoChanges':[k for k,v in read(P/'Demo-before-assets.json').items() if not (R.parent/'Demo'/k).exists() or sha(R.parent/'Demo'/k)!=v]})
    print('PASS source RGBA, three resources, other monster sizes, maps/economy/runtime logic, latest placement')
def compiled():
    files={p.name:p for p in (R/'build/web-desktop/assets/resources').rglob('*') if p.is_file()}
    def nested(x):
        yield x
        if isinstance(x,dict):
            for v in x.values():yield from nested(v)
        elif isinstance(x,list):
            for v in x:yield from nested(v)
    for rel in OWN:
        p=R/rel;uid=read(Path(str(p)+'.meta'))['uuid'];f=files[uid+p.suffix]
        if p.suffix=='.json':assert read(p) in nested(read(f)),p
        else:assert sha(p)==sha(f),p
    for name in ['Battle.ts','DemoGame.ts','MonsterConfig.ts']:
        expected=(R/'assets/scripts'/name).read_text(encoding='utf8');matches=[]
        for p in (R/'build/web-desktop').rglob('*.js.map'):
            m=read(p)
            matches += [s for n,s in zip(m.get('sources',[]),m.get('sourcesContent',[])) if n.replace('\\','/').endswith('/'+name)]
        assert matches and all(s.replace('\r\n','\n')==expected for s in matches),name
    write(P/'compiled.json',{'passed':True,'resources':OWN,'exactSources':['Battle.ts','DemoGame.ts','MonsterConfig.ts']});print('PASS four compiled resources and three complete runtime sources')
if __name__=='__main__':globals()[sys.argv[1]]()
