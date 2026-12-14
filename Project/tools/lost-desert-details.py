# Follow the individually generated 160-world desert; never reinstall old source art.
if __name__=='__main__':
 from pathlib import Path as _Path
 import subprocess as _sub,sys as _sys
 _root=_Path(__file__).resolve().parents[1]
 if (_root/'art-source/maps/lost-desert-individual-installed-20261114/registration.json').exists():
  _cmd=_sys.argv[1] if len(_sys.argv)>1 else 'verify'
  if _cmd in ['verify','compiled','scope']:raise SystemExit(_sub.call([_sys.executable,'-X','utf8',str(_root/'tools/lost-desert-individual.py'),_cmd]))
  raise SystemExit('Current independent compact desert installed; obsolete mutation refused.')

# Respect the later nine-creature roster and reject older mutating installers.
if __name__=='__main__':
 from pathlib import Path as _Path
 import json as _json,subprocess as _sub,sys as _sys
 _root=_Path(__file__).resolve().parents[1]
 _a=_root/'art-source/monsters/nine-map-rosters-active.json'
 if _a.exists():
  _cmd=_sys.argv[1] if len(_sys.argv)>1 else 'verify'
  if _cmd in ['verify','compiled','scope']:raise SystemExit(_sub.call([_sys.executable,'-X','utf8',str(_root/'tools/nine-monster-rosters.py'),_cmd]))
  raise SystemExit('Current nine-creature rosters installed; obsolete mutating entry point refused.')

"""Fill sparse Project desert views using existing native low scenery only."""
from pathlib import Path
import json,sys,hashlib,shutil,math,random,collections,os
os.environ['OPENBLAS_NUM_THREADS']='1'
os.environ['OMP_NUM_THREADS']='1'
import numpy as np
from PIL import Image,ImageDraw

ROOT=Path(__file__).resolve().parents[1];DEMO=ROOT.parent/'Demo'
REV='lost-desert-ground-details-20261104';BASE_REV='lost-desert-empty-installed-20261104'
ART=ROOT/'art-source/maps'/REV;REPORT=ROOT/'reports'/REV
MAP=ROOT/'assets/resources/data/maps/lost-desert.json'
ACTIVE=ROOT/'art-source/maps/lost-desert-active.json';BASE=ROOT/'art-source/maps'/BASE_REV
PPU=64;HALF=128
def read(p):return json.loads(Path(p).read_text('utf8'))
def write(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def inventory(root):return {p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()}
def prepare():
    assert not (ART/'base-map.json').exists(),'First-run only'
    assert read(ACTIVE)['revision']==BASE_REV,'Review the currently active desert first'
    for label,root in [('Project',ROOT),('Demo',DEMO)]:write(REPORT/f'before/{label}-runtime-sha256.json',inventory(root))
    write(ART/'base-map.json',read(MAP));write(ART/'previous-active.json',read(ACTIVE))
    write(ART/'original-assets.json',read(BASE/'demo-registration.json')['originalAssets'])
    shutil.copy2(r'C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-6e2a10ab-b677-4fda-a8b9-c2709233f699.png',ART/'user-empty-ground-reference.png')
    shutil.copy2(BASE/'demo-map-overview.jpg',ART/'before-map-overview.jpg')
    write(ART/'brief.json',{'request':'部分区域地面太平，没有装饰；参照截图补足空白沙地。','retain':'Project 迷失沙漠无怪物；原布局、地表、水岸、碰撞、出生、原1872物件和公共人物密度。','method':'Native sand ripples, small stones, dry grass, low cactus patches and small bones in irregular sparse clusters; no new art or AI API.'})
    print('Prepared sparse-ground refinement, preserving all existing runtime geometry')

def safe_grid(d):
    g=d['collisionGrid'];grid=np.array([[int(c) for c in row] for row in g['passable']],dtype='uint8');safe=grid.copy();N=g['columns']
    for dr in range(-2,3):
        for dc in range(-2,3):
            if (max(0,abs(dc)-.5)*.5)**2+(max(0,abs(dr)-.5)*.5)**2>=.65**2:continue
            shift=np.zeros_like(grid);ra=max(0,-dr);rb=min(N,N-dr);ca=max(0,-dc);cb=min(N,N-dc)
            shift[ra:rb,ca:cb]=grid[ra+dr:rb+dr,ca+dc:cb+dc];safe&=shift
    return grid,safe

def assemble():
    active=read(ACTIVE);assert active['revision'] in [BASE_REV,REV],'Preserve a later desert revision'
    expected=ART/'map-recipe.json' if active['revision']==REV else ART/'base-map.json'
    assert read(MAP)==read(expected),'Preserve later map edits'
    d=read(ART/'base-map.json');original=read(ART/'original-assets.json');scene=d['scene']
    byname={a['name']:k for k,a in original.items()};grid,safe=safe_grid(d);rng=random.Random(1041126)
    images={};metrics={};names={}
    for key,a in original.items():
        aid='desert-'+key.replace('-','n');im=Image.open(ROOT/'assets/resources'/(scene['assets'][aid]['texture']+'.png')).convert('RGBA')
        box=im.getchannel('A').point(lambda v:255 if v>=96 else 0).getbbox()
        metrics[aid]={'foot':[(box[0]+box[2])/2,box[3]],'size':[im.width,im.height],'ppu':a['ppu'],'name':a['name']};names[aid]=a['name']
    old=[]
    for p in scene['props']:
        a=scene['assets'][p['assetId']];m=metrics[p['assetId']]
        fx=(p['x']+(m['foot'][0]-a['width']*p['pivot'][0])*p['scale'])/PPU-HALF
        fy=HALF-(p['y']+(m['foot'][1]-a['height']*p['pivot'][1])*p['scale'])/PPU
        if p.get('role')!='square-perimeter':old.append([fx,fy,1])
    old=np.array(old);new=[];added=[]
    contrast_names=['tukuai_1','ni_1','ni_2','grass_1','grass_2','grass_3','grass_5','bone_2','bone_3']
    pool=['sha_1','sha_2','sha_3','tukuai_1','ni_1','ni_2','grass_1','grass_2','grass_3','grass_5','bone_2','bone_3']
    weights=[15,13,13,16,12,4,14,5,2,1,3,2]
    def allowed(x,y,name):
        # Low scenery remains nonblocking. Keep its footprint on the existing dry
        # walkable ground and away from native buildings/rock feet.
        if max(abs(x),abs(y))>115:return False
        a=original[byname[name]];r=min(1.55,max(.65,a['width']/a['ppu']*.42))
        for dx,dy in [(0,0),(-r,0),(r,0),(0,-r*.5),(0,r*.5)]:
            row=int((HALF-y-dy)*2);col=int((x+dx+HALF)*2)
            if not 0<=row<512 or not 0<=col<512 or not safe[row,col]:return False
        if len(old) and np.min(np.sum((old[:,:2]-[x,y])**2,axis=1))<.85**2:return False
        if new and min((x-a)**2+(y-b)**2 for a,b,_ in new)<1.25**2:return False
        return True
    def visible(x,y,points):
        if len(points)==0:return 0,0
        a=np.asarray(points);m=(abs(a[:,0]-x)<7.0)&(abs(a[:,1]-y)<10.0)
        return int(m.sum()),int(a[m,2].sum())
    def counts(x,y):
        a,b=visible(x,y,old);c,e=visible(x,y,new);return a+c,b+e
    def add(x,y,name,cluster):
        if not allowed(x,y,name):return False
        key=byname[name];aid='desert-'+key.replace('-','n');m=metrics[aid];a=original[key]
        scale=PPU/a['ppu'];ground=name.startswith(('sha_','ni_','tukuai_','bone_'))
        p={'assetId':aid,'x':(x+HALF)*PPU,'y':(HALF-y)*PPU,'scale':scale,'pivot':[m['foot'][0]/m['size'][0],m['foot'][1]/m['size'][1]],'rotation':rng.uniform(-9,9) if ground else 0,'layer':'rear' if ground else 'objects','depth':(HALF-y)*PPU,'role':'sparse-ground-detail','cluster':cluster}
        scene['props'].append(p);added.append({'index':len(scene['props'])-1,'assetId':aid,'sourceName':name,'worldFoot':[x,y],'cluster':cluster,'layer':p['layer']})
        new.append([x,y,1 if name in contrast_names else 0]);return True
    # Continuous random centres and variable satellite offsets avoid lattice rows.
    clusters=0
    for i in range(5000):
        x,y=rng.uniform(-113,113),rng.uniform(-113,113)
        count,_=counts(x,y)
        if count>=18:continue
        if rng.random()>.7:continue
        clusters+=1
        for j in range(rng.randint(2,4)):
            name=rng.choices(pool,weights)[0];dx,dy=(0,0) if j==0 else (rng.gauss(0,1.9),rng.gauss(0,1.65))
            add(x+dx,y+dy,name,clusters)
    # Cover sparse camera-sized samples while retaining breathing room. The
    # second criterion requires small readable grass/stone accents, not only sand.
    samples=[]
    for y in np.arange(-111.3,112,4):
        for x in np.arange(-111.1,112,4):
            if safe[int((HALF-y)*2),int((x+HALF)*2)]:samples.append([float(x),float(y)])
    before=[{'world':[x,y],'before':visible(x,y,old)[0]} for x,y in samples]
    rng.shuffle(samples)
    for x,y in samples:
        for attempt in range(60):
            count,contrast=counts(x,y)
            if count>=10 and contrast>=3:break
            name=rng.choices(pool,weights)[0] if contrast>=3 else rng.choice(contrast_names)
            add(x+rng.uniform(-6.2,6.2),y+rng.uniform(-8.7,8.7),name,clusters+1)
    after=[]
    for sample in before:
        x,y=sample['world'];count,contrast=counts(x,y);after.append({**sample,'after':count,'contrast':contrast})
    worst=sorted(after,key=lambda p:(p['before'],p['after']))
    # Select distinct formerly sparse views across the whole map.
    selected=[]
    for sample in worst:
        x,y=sample['world']
        if all(math.dist([x,y],s['world'])>24 for s in selected):selected.append(sample)
        if len(selected)==12:break
    native=read(BASE/'demo-registration.json')
    def nearest(q):
        ids=np.flatnonzero(safe);coords=np.column_stack([-HALF+(ids%512+.5)*.5,HALF-(ids//512+.5)*.5])
        p=coords[np.argmin(((coords-q)**2).sum(axis=1))];return {'x':float(p[0]),'y':float(p[1])}
    extra=[{'name':f'formerly-empty-{i+1:02}','label':'原空沙地补景','world':nearest(np.array(s['world'])),'coverage':s} for i,s in enumerate(selected)]
    reg={'revision':REV,'baseRevision':BASE_REV,'originalProps':1872,'addedProps':len(added),'props':len(scene['props']),'rearCount':sum(p['layer']=='rear' for p in scene['props']),'objectCount':sum(p['layer']!='rear' for p in scene['props']),'groundChunks':256,'worldSize':[256,256],'landmarks':native['landmarks']+extra,'largestRadiusComponentCells':int(safe.sum()),'allBodySafeCells':int(safe.sum()),'addedPlacements':added,'counts':dict(collections.Counter(p['sourceName'] for p in added)),'coverage':{'samples':len(after),'emptyViewsBefore':sum(p['before']==0 for p in after),'emptyViewsAfter':sum(p['after']==0 for p in after),'underTenBefore':sum(p['before']<10 for p in after),'underTenAfter':sum(p['after']<10 for p in after),'minimumAfter':min(p['after'] for p in after),'medianBefore':float(np.median([p['before'] for p in after])),'medianAfter':float(np.median([p['after'] for p in after]))},'viewSamples':selected,'generationCalls':0,'separatelyBilledAiApiCalls':0,'collisionUnchanged':True,'monsters':0,'note':'Existing 1872 props retained exactly. New low native decorations reuse the existing nonblocking grass/stone/sand convention. Broad route and full collision grid unchanged.'}
    write(ART/'registration.json',reg);write(ART/'coverage-samples.json',after)
    d['revision']=REV;scene['registrySha256']=sha(ART/'registration.json')
    write(MAP,d);write(ART/'map-recipe.json',d)
    write(ACTIVE,{'revision':REV,'source':f'art-source/maps/{REV}/registration.json','recipe':f'art-source/maps/{REV}/map-recipe.json','catalog':'assets/resources/data/map-catalog.json','tool':'tools/lost-desert-details.py','supersedes':BASE_REV})
    preview(d);print(json.dumps({k:reg[k] for k in ['props','addedProps','rearCount','objectCount','counts','coverage']},ensure_ascii=False))

def preview(d):
    s=d['scene'];ratio=2400/s['sourceWidth'];out=Image.new('RGBA',(2400,2400))
    for c in s['floorChunks']:
        im=Image.open(ROOT/'assets/resources'/(c['texture']+'.png')).convert('RGBA')
        x,y=round(c['x']*ratio),round(c['y']*ratio);wh=(round((c['x']+c['width'])*ratio)-x,round((c['y']+c['height'])*ratio)-y)
        out.alpha_composite(im.resize(wh,Image.Resampling.LANCZOS),(x,y))
    cache={}
    for p in sorted(s['props'],key=lambda p:(p['layer']!='rear',p['depth'])):
        aid=p['assetId'];a=s['assets'][aid];wh=(max(1,round(a['width']*p['scale']*ratio)),max(1,round(a['height']*p['scale']*ratio)))
        if (aid,wh) not in cache:cache[aid,wh]=Image.open(ROOT/'assets/resources'/(a['texture']+'.png')).convert('RGBA').resize(wh,Image.Resampling.LANCZOS)
        im=cache[aid,wh];out.alpha_composite(im,(round(p['x']*ratio-wh[0]*p['pivot'][0]),round(p['y']*ratio-wh[1]*p['pivot'][1])))
    out.convert('RGB').save(ART/'map-overview.jpg',quality=95)

def verify():
    d=read(MAP);base=read(ART/'base-map.json');reg=read(ART/'registration.json')
    assert d==read(ART/'map-recipe.json')
    for key in base:
        if key not in ['revision','scene']:assert d[key]==base[key],key
    for key in base['scene']:
        if key not in ['props','registrySha256']:assert d['scene'][key]==base['scene'][key],key
    assert d['scene']['props'][:1872]==base['scene']['props'] and len(d['scene']['props'])==reg['props']
    for texture,h in read(BASE/'source-assets.json').items():assert sha(ROOT/'assets/resources'/(texture+'.png'))==h
    assert reg['coverage']['emptyViewsAfter']==0 and reg['coverage']['underTenAfter']==0
    result={'passed':True,'originalPropsUnchanged':1872,'addedProps':reg['addedProps'],'props':reg['props'],'nativePngsUnchanged':330,'collisionSpawnLayoutUnchanged':True,'monsters':0,'coverage':reg['coverage']}
    write(REPORT/'verification.json',result);print(json.dumps(result))

def scope():
    result={}
    for label,root in [('Project',ROOT),('Demo',DEMO)]:
        before=read(REPORT/f'before/{label}-runtime-sha256.json');now=inventory(root)
        changed=[p for p,h in before.items() if p in now and now[p]!=h];added=sorted(now.keys()-before.keys())
        own=lambda p:label=='Project' and p=='assets/resources/data/maps/lost-desert.json'
        result[label]={'baseline':len(before),'unchanged':sum(now.get(p)==h for p,h in before.items()),'ownChanged':[p for p in changed if own(p)],'ownAdded':[p for p in added if own(p)],'otherChangedPreserved':[p for p in changed if not own(p)],'otherAddedPreserved':[p for p in added if not own(p)],'deleted':sorted(before.keys()-now.keys())}
        assert not result[label]['deleted']
    assert result['Project']['ownChanged']==['assets/resources/data/maps/lost-desert.json']
    write(REPORT/'scope.json',result);print(json.dumps({k:{n:len(v[n]) if isinstance(v[n],list) else v[n] for n in v} for k,v in result.items()}))

def compiled():
    d=read(MAP);uid=read(Path(str(MAP)+'.meta'))['uuid'];roots=[ROOT/'build/web-desktop']
    if (REPORT/'build-snapshot').exists():roots.append(REPORT/'build-snapshot')
    def find(o):
        if isinstance(o,dict):
            if o.get('id')=='lostDesert' and 'scene' in o:return o
            for v in o.values():
                q=find(v)
                if q is not None:return q
        if isinstance(o,list):
            for v in o:
                q=find(v)
                if q is not None:return q
    for build in roots:
        assert find(read(next((build/'assets/resources/import').rglob(uid+'.json'))))==d
        files={p.name:p for p in (build/'assets/resources/native').rglob('*.png')}
        for texture,h in read(BASE/'source-assets.json').items():
            m=read(ROOT/'assets/resources'/(texture+'.png.meta'));ids=[m['uuid']]+[v['uuid'] for v in m['subMetas'].values()]
            assert any(i+'.png' in files and sha(files[i+'.png'])==h for i in ids),texture
    write(REPORT/'compiled.json',{'passed':True,'pngs':330,'mapJsonAssetIdentical':True,'builds':[str(b) for b in roots]});print('PASS compiled scenery and native textures')

def rebuildcheck():
    before=inventory(ROOT);assemble();after=inventory(ROOT)
    result={'passed':before==after,'runtimeFiles':len(before),'differences':[p for p in before.keys()|after.keys() if before.get(p)!=after.get(p)]}
    write(REPORT/'rebuild-check.json',result);assert result['passed'],result;print(json.dumps(result))

if __name__=='__main__':
    if read(ACTIVE).get('rosterRevision')=='lost-desert-four-monsters-20261105' and sys.argv[1] in ['verify','compiled','scope']:
        import runpy
        runpy.run_path(str(ROOT/'tools/desert-four-monsters.py'),run_name='__main__')
    else:globals()[sys.argv[1]]()
