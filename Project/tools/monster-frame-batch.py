"""Fail-closed stage readiness, timing alignment, incremental install and active guard.

Commands: status | retime ID [--contact-frame N] | install ID | guard
Stages default to reports/monster-frame-migration-20261110/staged/ID.
No rendering, build, gameplay changes, or incomplete-art fallbacks.
"""
from pathlib import Path
import argparse, hashlib, json, math, re, shutil
from PIL import Image

R = Path(__file__).resolve().parents[1]
P = R / 'reports/monster-frame-migration-20261110'
ACTIVE = R / 'art-source/monsters/frame-animation-active.json'
ACTS = ('idle', 'move', 'attack', 'hurt', 'die')
RIGHT_NATIVE = {'steelFangSpider','evilCentipede','flowerKissSpider','fireDragonGod','zumaStatue','demonDragonBladesman','womaLeader','magicDragonLord','scarecrow','sheep','redSnake'}

def read(p): return json.loads(Path(p).read_text(encoding='utf-8-sig'))
def sha(p): return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p, j):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(j, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
def check(v, msg):
    if not v: raise ValueError(msg)
def base(mid): return next(m for m in read(P/'batch-baseline.json')['monsters'] if m['id']==mid)
def stage(mid): return P/'staged'/mid
def catalog(): return read(R/'assets/resources/data/monster-catalog.json')
def resource(mid): return next(m for m in catalog()['monsters'] if m['id']==mid)['skeleton']
def snapshot(mid):
    path=resource(mid); directory=R/'assets/resources'/Path(path).parent
    files={};masters={}
    for f in directory.iterdir():
        if not f.is_file():continue
        rel=str(f.relative_to(R)).replace('\\','/');h=sha(f);master=R/'art-source/monsters/frame-runtime-masters'/h/f.name
        if not master.exists():master.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(f,master)
        check(sha(master)==h,'Immutable frame master differs: '+str(master));files[rel]=h;masters[rel]=str(master.relative_to(R)).replace('\\','/')
    return {'skeleton':path,'files':files,'masters':masters,'metrics':read(R/'assets/resources/data/monster-pixels.json')['monsters'][mid]}
def init_guard():
    if not ACTIVE.exists(): save(ACTIVE, {'monsters':{mid:snapshot(mid) for mid in ('deer','orc')}})
def guard():
    init_guard()
    for mid, record in read(ACTIVE)['monsters'].items():
        check(resource(mid)==record['skeleton'],mid+': legacy catalog rollback detected')
        check(read(R/'assets/resources/data/monster-pixels.json')['monsters'][mid]==record['metrics'],mid+': active metrics changed')
        for f,h in record['files'].items():
            check((R/f).exists() and sha(R/f)==h,mid+': active raster resource changed: '+f)
            if f in record.get('masters',{}):check((R/record['masters'][f]).exists() and sha(R/record['masters'][f])==h,mid+': immutable master changed: '+f)
    return list(read(ACTIVE)['monsters'])

def validate(mid, require_timing=True):
    check(mid != 'deer','Existing approved deer must remain unchanged')
    b=base(mid);s=stage(mid);reg=read(s/'registration.json');cfg=read(s/'config-used.json')
    check(reg['passed'] and reg['id']==mid and cfg['id']==mid,'Stage identity mismatch')
    name=cfg.get('name',mid[0].upper()+mid[1:]+'Frames'); sk=read(s/(name+'Pixels.json'))
    check(sk['bones']==[{'name':'root'}] and sk['slots']==[{'name':'frame','bone':'root','attachment':'idle_00'}],'Not fixed single-root/slot raster animation')
    check(set(sk['animations'])==set(ACTS),'Incorrect actions')
    check(abs(reg['firstIdleHeight']-b['metrics']['height'])<1e-7,'Native height changed')
    hashes=set();count=0
    for action in ACTS:
        timeline=sk['animations'][action]['slots']['frame']['attachment']; n=int(reg['counts'][action]);check(n>=2 and len(timeline)==n+1,'Incomplete '+action)
        check(all(timeline[i]['time']<timeline[i+1]['time'] for i in range(n)),'Non-increasing timing')
        for i in range(n):
            check(timeline[i]['name']==f'{action}_{i:02d}','Frame sequence mismatch')
            with Image.open(s/'frames'/f'{action}_{i:02d}.png') as im:
                rgba=im.convert('RGBA');check(rgba.getbbox() is not None,'Empty frame');h=hashlib.sha256(rgba.tobytes()).hexdigest()
            check(h not in hashes,'Repeated raster frame');hashes.add(h);count+=1
        if require_timing and action!='attack':check(abs(timeline[-1]['time']-(1 if action=='move' and (s/'move-cadence.json').exists() else b['timings'][action]))<2e-6,action+': stage needs retime')
    for suffix in ('.png','.png.meta','Pixels.atlas','Pixels.atlas.meta','Pixels.json','Pixels.json.meta'):check((s/(name+suffix)).exists(),'Missing '+suffix)
    check((s/'folder-meta.json').exists(),'Missing folder identity')
    if require_timing:
        check(reg.get('orientation',{}).get('runtimeFacing')==('right' if mid in RIGHT_NATIVE else 'left'),'Stage needs explicit runtime orientation')
        receipt=read(s/'timing-alignment.json');check(receipt['id']==mid and receipt['skeletonSha256']==sha(s/(name+'Pixels.json')),'Timing receipt mismatch')
        k=receipt['contactFrameIndex'];actual=sk['animations']['attack']['slots']['frame']['attachment'][k]['time']/b['attackTimeScale'];check(abs(actual-b['hitSeconds'])<2e-6,'Contact frame misses existing combat event')
    return {'id':mid,'name':name,'frames':count,'stage':str(s),'runtime':f'spine/{re.sub(r"([A-Z])",lambda m:"-"+m.group(1).lower(),mid)}-frames/{name}'}

def retime(mid, contact):
    guard();v=validate(mid,False);s=stage(mid);b=base(mid);cfg=read(s/'config-used.json');f=s/(v['name']+'Pixels.json');sk=read(f)
    if contact is None:contact=cfg['actions']['attack'].get('contactFrameIndex',cfg.get('referenceEvidence',{}).get('attackContactIndex'))
    check(isinstance(contact,int),'Missing visually reviewed contactFrameIndex; do not guess')
    timeline=sk['animations']['attack']['slots']['frame']['attachment'];n=len(timeline)-1
    check(0<contact<n,'Contact frame must follow windup and precede closure')
    original=s/'timing-original.json'
    if not original.exists():save(original,sk)
    hit=b['hitSeconds']*b['attackTimeScale']; duration=max(b['timings']['attack'],hit+.12*b['attackTimeScale'])
    for action in ACTS:
        keys=sk['animations'][action]['slots']['frame']['attachment'];num=len(keys)-1
        for i,key in enumerate(keys):
            key['time']=round((hit*i/contact if i<=contact else hit+(duration-hit)*(i-contact)/(num-contact)) if action=='attack' else (1 if action=='move' and (s/'move-cadence.json').exists() else b['timings'][action])*i/num,6)
    save(f,sk)
    save(s/'timing-alignment.json',{'id':mid,'contactFrameIndex':contact,'hitSeconds':b['hitSeconds'],'existingAttackTimeScale':b['attackTimeScale'],'sourceContactTime':hit,'attackDuration':duration,'otherDurations':b['timings'],'skeletonSha256':sha(f),'method':'Reviewed contact frame maps to unchanged combat event; other clip durations preserved; no gameplay changes'})
    active=read(ACTIVE)
    if mid in active['monsters']:
        target=R/'assets/resources'/Path(active['monsters'][mid]['skeleton']).parent/f.name;shutil.copy2(f,target)
        active['monsters'][mid]=dict(snapshot(mid),stage=str(s));save(ACTIVE,active);guard()
    return validate(mid)

def orient(mid):
    guard();v=validate(mid,False);s=stage(mid);cfg=read(s/'config-used.json');reg=read(s/'registration.json')
    authored=cfg.get('authoredFacing','left');desired='right' if mid in RIGHT_NATIVE else 'left'
    current=reg.get('orientation',{}).get('runtimeFacing',authored)
    if current==desired:
        cfg.update(authoredFacing=authored,runtimeFacing=desired);save(s/'config-used.json',cfg)
        reg['orientation']={'authoredFacing':authored,'runtimeFacing':desired,'wholeCanvasMirrored':authored!=desired};save(s/'registration.json',reg);return {'id':mid,'facing':desired,'changed':False}
    before=P/'orientation-before'/mid;check(not before.exists(),'Prior orientation correction exists; reconcile first');shutil.copytree(s,before)
    atlas=Image.open(s/(v['name']+'.png')).convert('RGBA')
    for e in reg['entries']:
        f=s/'frames'/(e['name']+'.png');im=Image.open(f).convert('RGBA').transpose(Image.Transpose.FLIP_LEFT_RIGHT);im.save(f)
        x,y,w,h=e['packed'];check(im.size==(w,h),'Frame packing size mismatch');atlas.paste(im,(x,y));e['alphaBounds']=list(im.getbbox());e['rgbaSha256']=hashlib.sha256(im.tobytes()).hexdigest()
    atlas.save(s/(v['name']+'.png'));bounds=reg['suggestedPreviewBounds'];reg['suggestedPreviewBounds']=[-bounds[2],bounds[1],-bounds[0],bounds[3]]
    cfg.update(authoredFacing=authored,runtimeFacing=desired);reg['orientation']={'authoredFacing':authored,'runtimeFacing':desired,'wholeCanvasMirrored':authored!=desired}
    save(s/'config-used.json',cfg);save(s/'registration.json',reg)
    a=read(ACTIVE)
    if mid in a['monsters']:
        target=R/'assets/resources'/Path(a['monsters'][mid]['skeleton']).parent/(v['name']+'.png');shutil.copy2(s/(v['name']+'.png'),target)
        f=R/'assets/resources/data/monster-pixels.json';j=read(f);j['monsters'][mid]['previewBounds']=reg['suggestedPreviewBounds'];save(f,j)
        a['monsters'][mid]=dict(snapshot(mid),stage=str(s));save(ACTIVE,a);guard()
    return {'id':mid,'facing':desired,'changed':True,'installed':mid in a['monsters']}

def ground(mid):
    guard();v=validate(mid,False);s=stage(mid);cfg=read(s/'config-used.json');reg=read(s/'registration.json')
    first=next(e for e in reg['entries'] if e['name']=='idle_00');new_ground=first['alphaBounds'][3];old_ground=cfg.get('groundY',cfg.get('cellSize',256)-16)
    offset=(new_ground-old_ground)*reg['nativeScale'];f=s/(v['name']+'Pixels.json');sk=read(f)
    report={'id':mid,'oldGroundY':old_ground,'newGroundY':new_ground,'uniformNativeYOffset':offset,'method':'One constant attachment Y offset for all whole-image frames; idle alpha bottom is floor; no per-frame realignment','actionBottomOffsets':{a:[round((new_ground-e['alphaBounds'][3])*reg['nativeScale'],6) for e in reg['entries'] if e['action']==a] for a in ACTS}}
    if abs(offset)>1e-9:
        before=P/'grounding-before'/mid;check(not before.exists(),'Prior grounding correction exists; reconcile first');shutil.copytree(s,before)
        for attachment in sk['skins'][0]['attachments']['frame'].values():attachment['y']+=offset
        reg['suggestedPreviewBounds'][1]+=offset;reg['suggestedPreviewBounds'][3]+=offset;cfg['groundY']=new_ground
        save(f,sk);save(s/'config-used.json',cfg);save(s/'registration.json',reg)
        timing=s/'timing-alignment.json'
        if timing.exists():receipt=read(timing);receipt['skeletonSha256']=sha(f);save(timing,receipt)
        a=read(ACTIVE)
        if mid in a['monsters']:
            target=R/'assets/resources'/Path(a['monsters'][mid]['skeleton']).parent;shutil.copy2(f,target/f.name)
            p=R/'assets/resources/data/monster-pixels.json';j=read(p);j['monsters'][mid]['previewBounds']=reg['suggestedPreviewBounds'];save(p,j)
            a['monsters'][mid]=dict(snapshot(mid),stage=str(s));save(ACTIVE,a);guard()
    save(s/'grounding-alignment.json',report)
    return report

def install(mid):
    guard();v=validate(mid);check(mid not in read(ACTIVE)['monsters'],'Already installed; no overwrite')
    s=stage(mid);out=R/'assets/resources'/Path(v['runtime']).parent;check(not out.exists(),'Target directory already exists')
    before=P/'batch-install-before'/mid;check(not before.exists(),'Prior installation record exists; reconcile before retry')
    before.mkdir(parents=True)
    for name in ('monster-catalog.json','monster-pixels.json'):shutil.copy2(R/'assets/resources/data'/name,before/name)
    save(before/'previous-runtime.json',snapshot(mid))
    out.mkdir();name=v['name']
    for suffix in ('.png','.png.meta','Pixels.atlas','Pixels.atlas.meta','Pixels.json','Pixels.json.meta'):shutil.copy2(s/(name+suffix),out/(name+suffix))
    shutil.copy2(s/'folder-meta.json',Path(str(out)+'.meta'))
    c=catalog();next(m for m in c['monsters'] if m['id']==mid)['skeleton']=v['runtime'];save(R/'assets/resources/data/monster-catalog.json',c)
    f=R/'assets/resources/data/monster-pixels.json';j=read(f);j['monsters'][mid]['previewBounds']=read(s/'registration.json')['suggestedPreviewBounds'];save(f,j)
    a=read(ACTIVE);a['monsters'][mid]=snapshot(mid);a['monsters'][mid]['stage']=str(s);save(ACTIVE,a)
    save(P/'batch-install-receipts'/f'{mid}.json',dict(v,status='installed; build/native/browser verification pending',timing=read(s/'timing-alignment.json')))
    guard();return v

def status():
    protected=guard();rows=[]
    for m in read(P/'batch-baseline.json')['monsters']:
        mid=m['id']
        if mid in protected:
            browser=P/'batch-runtime'/mid/'browser-validation.json';compiled=P/'batch-runtime'/mid/'compiled-validation.json'
            verified=False
            if browser.exists() and compiled.exists():
                report=read(compiled)
                br=read(browser);resource_base=R/'assets/resources'/resource(mid)
                verified=br.get('passed',False) and br.get('sourceHashes',{}).get('skeleton')==sha(Path(str(resource_base)+'Pixels.json')) and br.get('sourceHashes',{}).get('atlas')==sha(Path(str(resource_base)+'.png')) and report.get('passed',False) and all((R/c['source']).exists() and sha(R/c['source'])==c['sha256'] for c in report['checks'])
            rows.append({'id':mid,'state':'installed-protected','batchRuntimeVerified':verified,'legacyApproved':mid in ('deer','orc')});continue
        try:v=validate(mid);rows.append(dict(v,state='ready'))
        except (ValueError,KeyError,OSError,StopIteration) as e:rows.append({'id':mid,'state':'pending','reason':str(e)})
    result={'total':len(rows),'installed':len(protected),'batchRuntimeVerified':sum(x.get('batchRuntimeVerified',False) for x in rows),'legacyApproved':2,'ready':sum(x['state']=='ready' for x in rows),'pending':sum(x['state']=='pending' for x in rows),'monsters':rows};save(P/'batch-readiness.json',result);return result

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('command',choices=['status','retime','install','guard','orient','ground']);p.add_argument('id',nargs='?');p.add_argument('--contact-frame',type=int);a=p.parse_args()
    try:
        if a.id=='scorpionSnake' and a.command in ('retime','orient','ground') and read(ACTIVE)['monsters'].get(a.id,{}).get('fourActionsImagegenSource'):
            check(False,'Scorpion-snake has a later approved four-action imagegen revision; legacy stage mutation is refused. Use tools/scorpion-snake-four-actions-imagegen.py verify/compiled.')
        result={'status':status,'guard':guard,'retime':lambda:retime(a.id,a.contact_frame),'install':lambda:install(a.id),'orient':lambda:orient(a.id),'ground':lambda:ground(a.id)}[a.command]();print(json.dumps(result,ensure_ascii=False,indent=2))
    except (ValueError,KeyError,OSError,StopIteration) as e:p.exit(2,'REJECTED: '+str(e)+'\n')
