"""Install and verify the generated shared NPC card, preserving unrelated runtime files."""
from pathlib import Path
import hashlib, json, shutil, sys, uuid, urllib.request
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
REV='npc-modal-reference-card-20261115'
ART=ROOT/'art-source/ui'/REV
REPORT=ROOT/'reports'/REV
ASSET=f'assets/resources/art/{REV}/card.png'
CORNER_ASSET=f'assets/resources/art/{REV}/card-corners.png'
SOURCE=Path(r'D:\Codex\Home\generated_images\01a1dd66-3c0f-73a0-a19f-e330e8a35001\exec-72e7c347-7015-46af-946f-58f6b3245f46.png')
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
def save(p,d):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def inventory():
    return {p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
def prepare():
    assert not ART.exists(),'Before snapshot must never be overwritten'
    ART.mkdir(parents=True);REPORT.mkdir(parents=True,exist_ok=True)
    save(ART/'before-assets.json',inventory())
    for rel in ['assets/scripts/ModalTemplate.ts','art-source/ui/modal-template-active.json','resource-manifest.json']:
        dst=ART/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dst)
    shutil.copyfile(SOURCE,ART/'card-generated.png')
    shutil.copyfile(Path(r'C:\Users\ADMINI~1\AppData\Local\Temp\codex-clipboard-85c68cc3-c345-4888-918b-80d60984cd3b.png'),ART/'user-reference.png')
    dest=ROOT/ASSET;dest.parent.mkdir();shutil.copyfile(SOURCE,dest)
    template=ROOT/'assets/resources/art/npc-modal-approved-20261114/approved.png.meta'
    original=read(template);uid=str(uuid.uuid4())
    data=json.loads(template.read_text(encoding='utf-8').replace(original['uuid'],uid))
    w,h=Image.open(dest).size
    for sub in data['subMetas'].values():
        sub['displayName']='card'
        if sub['importer']=='sprite-frame':
            u=sub['userData'];u.update(width=w,height=h,rawWidth=w,rawHeight=h,trimX=0,trimY=0,offsetX=0,offsetY=0,trimType='none',packable=False)
            u['vertices']={'rawPosition':[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],'indexes':[0,1,2,2,1,3],'uv':[0,h,w,h,0,0,w,0],'nuv':[0,0,1,0,0,1,1,1],'minPos':[-w/2,-h/2,0],'maxPos':[w/2,h/2,0]}
    data['userData']['hasAlpha']=True;save(str(dest)+'.meta',data)
    directory=read(ROOT/'assets/resources/art/npc-modal-approved-20261114.meta');directory['uuid']=str(uuid.uuid4());save(str(dest.parent)+'.meta',directory)
    print('Prepared immutable before snapshot and original generated RGBA asset')
def register():
    before=read(ART/'before-assets.json');now=inventory()
    changed={k:now[k] for k in before if k in now and before[k]!=now[k]}
    added={k:v for k,v in now.items() if k not in before}
    own={'assets/scripts/ModalTemplate.ts':now['assets/scripts/ModalTemplate.ts'],**{k:v for k,v in added.items() if k.startswith(f'assets/resources/art/{REV}')}}
    for rel in own:
        p=ART/'runtime'/rel;p.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,p)
    previous=read(ART/'before/art-source/ui/modal-template-active.json')
    save(ART/'registration.json',{'revision':REV,'request':'参考用户截图重做点击NPC弹窗的公共卡片','generationRoute':'built-in image_gen','generationCalls':1,'fallbackCalls':0,'previousSource':previous,'sourceImage':{'file':'card-generated.png','sha256':sha(ROOT/ASSET),'size':Image.open(ROOT/ASSET).size,'runtime':ASSET,'rect':[30,16,1013,1426]},'implementation':'Original RGBA bytes; native SpriteFrame rect and nine-slice retain crest and corners; blank surface, live feature controls and data; existing detached close and panel geometry retained. Supersedes prior flat paper and transparent inner gap appearance per new user reference.','runtime':own,'concurrentChanged':{k:v for k,v in changed.items() if k not in own},'concurrentAdded':{k:v for k,v in added.items() if k not in own},'deleted':[k for k in before if k not in now],'oldPngBytesPreserved':sum(k.endswith('.png') for k in before),'limits':'Membership retains its separately approved reference artwork; no real user profile or physical phone used.'})
    save(ROOT/'art-source/ui/modal-template-active.json',{'revision':REV,'source':f'art-source/ui/{REV}/registration.json','tool':f'tools/{Path(__file__).name}','skinSource':f'art-source/ui/{REV}/registration.json','cardMarginSource':f'art-source/ui/{REV}/registration.json','previousSource':previous})
    manifest=read(ROOT/'resource-manifest.json');entries={r['path']:r for r in manifest['resources']}
    for rel in own:
        if rel.startswith('assets/resources/'):
            entries[rel]={'path':rel,'sha256':sha(ROOT/rel),'source':str(ART/'runtime'/rel),'sourceSha256':sha(ROOT/rel),'artSource':REV}
    manifest['resources']=sorted(entries.values(),key=lambda x:x['path']);manifest['resourceCount']=len(entries);save(ROOT/'resource-manifest.json',manifest)
    verify()
def corners():
    source=Path(r'D:\Codex\Home\generated_images\01a1dd66-3c0f-73a0-a19f-e330e8a35001\exec-73f63200-e6a5-4fdf-a098-80a8849a520c.png')
    dest=ROOT/CORNER_ASSET;assert not dest.exists()
    shutil.copyfile(source,dest);shutil.copyfile(source,ART/'card-corners-generated.png')
    data=read(str(ROOT/ASSET)+'.meta');uid=str(uuid.uuid4());data=json.loads(json.dumps(data).replace(data['uuid'],uid));w,h=Image.open(dest).size
    for sub in data['subMetas'].values():
        sub['displayName']='card-corners'
        if sub['importer']=='sprite-frame':
            u=sub['userData'];u.update(width=w,height=h,rawWidth=w,rawHeight=h)
            u['vertices']={'rawPosition':[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],'indexes':[0,1,2,2,1,3],'uv':[0,h,w,h,0,0,w,0],'nuv':[0,0,1,0,0,1,1,1],'minPos':[-w/2,-h/2,0],'maxPos':[w/2,h/2,0]}
    save(str(dest)+'.meta',data);print('Imported original edited corner PNG without altering either generated master')
def verify():
    reg=read(ART/'registration.json');before=read(ART/'before-assets.json');now=inventory()
    assert read(ROOT/'art-source/ui/modal-template-active.json')['revision']==REV
    for rel,digest in reg['runtime'].items():assert sha(ROOT/rel)==digest,rel
    for rel,digest in before.items():
        if rel.endswith('.png'):assert now.get(rel)==digest,'Existing PNG changed: '+rel
    assert sha(ART/'card-generated.png')==sha(ROOT/ASSET)
    if (ROOT/CORNER_ASSET).exists():assert sha(ART/'card-corners-generated.png')==sha(ROOT/CORNER_ASSET)
    assert Image.open(ROOT/ASSET).getchannel('A').getextrema()==(0,255)
    save(REPORT/'scope.json',{'ownChanged':[k for k in before if k in reg['runtime'] and before[k]!=now[k]],'ownAdded':[k for k in reg['runtime'] if k not in before],'deleted':[k for k in before if k not in now],'oldPngsPreserved':sum(k.endswith('.png') for k in before),'concurrentChanged':{k:now[k] for k in before if k in now and before[k]!=now[k] and k not in reg['runtime']},'concurrentAdded':[k for k in now if k not in before and k not in reg['runtime']]})
    print('PASS registered runtime and generated alpha; all existing PNG bytes preserved')
def compiled(strict=True):
    build=Path(sys.argv[2]) if len(sys.argv)>2 else ROOT/'build/web-desktop'
    scripts={p.name:p for p in (ROOT/'assets/scripts').rglob('*.ts')};checked=set();bad=[]
    for p in build.rglob('*.js.map'):
        d=read(p)
        for n,c in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            name=Path(n).name
            if c is not None and name in scripts:
                checked.add(name)
                if c.replace('\r\n','\n')!=scripts[name].read_text(encoding='utf-8-sig').replace('\r\n','\n'):bad.append(name)
    def contains(v,e):
        if v==e:return True
        if isinstance(v,list):return any(contains(x,e) for x in v)
        if isinstance(v,dict):return any(contains(x,e) for x in v.values())
        return False
    imports={p.name:p for p in (build/'assets/resources/import').rglob('*.json')};json_ok=[];json_bad=[]
    for p in (ROOT/'assets/resources/data').rglob('*.json'):
        uid=read(str(p)+'.meta')['uuid'];f=imports.get(uid+'.json')
        (json_ok if f and contains(read(f),read(p)) else json_bad).append(p.name)
    uid=read(str(ROOT/ASSET)+'.meta')['uuid'];native=next((build/'assets/resources/native').rglob(uid+'.png'))
    assert sha(native)==sha(ROOT/ASSET)
    if (ROOT/CORNER_ASSET).exists():
        corner_uid=read(str(ROOT/CORNER_ASSET)+'.meta')['uuid'];corner_native=next((build/'assets/resources/native').rglob(corner_uid+'.png'))
        assert sha(corner_native)==sha(ROOT/CORNER_ASSET)
    result={'build':str(build),'currentTS':len(checked),'tsMismatches':bad,'currentJSON':len(json_ok),'jsonMismatches':json_bad,'cardNative':native.relative_to(build).as_posix(),'cardSha256':sha(native)}
    result['scope']='all-current' if strict else 'own-card; unrelated source differences listed'
    save(REPORT/('compiled.json' if strict else 'compiled-own.json'),result)
    assert 'ModalTemplate.ts' in checked and 'ModalTemplate.ts' not in bad,result
    if strict:assert len(checked)==len(scripts) and not bad and not json_bad,result
    print('PASS compiled',result['scope'],len(checked),len(json_ok))
def http_verify():
    origin=sys.argv[2].rstrip('/') if len(sys.argv)>2 else 'http://127.0.0.1:9400'
    build=Path(sys.argv[3]) if len(sys.argv)>3 else ROOT/'build/web-desktop'
    files={'index.html','index.js','src/settings.json','assets/resources/config.json'}
    for p in build.rglob('*.js.map'):
        d=read(p)
        if any(Path(n).name=='ModalTemplate.ts' for n in d.get('sources',[])):
            files.add(p.relative_to(build).as_posix());files.add(Path(str(p)[:-4]).relative_to(build).as_posix())
    for rel in [ASSET,CORNER_ASSET,'assets/resources/art/npc-modal-approved-20261114/approved.png']:
        uid=read(str(ROOT/rel)+'.meta')['uuid']
        native=next((build/'assets/resources/native').rglob(uid+'.png'))
        assert sha(native)==sha(ROOT/rel),rel
        files.add(native.relative_to(build).as_posix())
    rows=[]
    for rel in sorted(files):
        with urllib.request.urlopen(origin+'/'+rel,timeout=30) as response:data=response.read()
        actual=hashlib.sha256(data).hexdigest();assert actual==sha(build/rel),rel
        rows.append({'path':rel,'sha256':actual})
    save(REPORT/('http-'+origin.rsplit(':',1)[-1]+'.json'),{'status':'pass','origin':origin,'build':str(build),'files':rows})
    print('PASS HTTP identity',origin,len(rows),'files: HTML/JS/full source map/config/card/close texture')
def publish():
    source=ROOT/'build/npc-card-review';target=ROOT/'build/web-desktop'
    assert source.resolve().is_relative_to(ROOT.resolve()) and target.resolve().is_relative_to(ROOT.resolve())
    sys.argv=[sys.argv[0],'compiled',str(source)];compiled()
    before=inventory()
    natives={p.name:p for p in (source/'assets/resources/native').rglob('*.png')};checked=0
    for p in (ROOT/'assets/resources').rglob('*.png'):
        uid=read(str(p)+'.meta')['uuid'];native=natives.get(uid+'.png')
        assert native and sha(native)==sha(p),'Independent build PNG differs: '+str(p)
        checked+=1
    files={p.relative_to(source).as_posix():sha(p) for p in source.rglob('*') if p.is_file()}
    save(REPORT/'frozen-final-build.json',{'root':str(source),'fileCount':len(files),'pngsChecked':checked,'files':files})
    assert inventory()==before,'Source changed before publication; do not copy'
    copied=skipped=0
    # Merge the independently verified build, skipping identical locked native files.
    # There is no deletion or directory replacement, and the current source is never restored.
    for rel,digest in files.items():
        dest=target/rel
        if dest.exists() and sha(dest)==digest:skipped+=1;continue
        dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(source/rel,dest);copied+=1
    assert inventory()==before,'Source changed during publication; reject certification'
    for rel,digest in files.items():assert sha(target/rel)==digest,'Copied file differs: '+rel
    save(REPORT/'publication.json',{'status':'pass','source':str(source),'target':str(target),'sourceStableBeforeAndAfter':True,'files':len(files),'pngsChecked':checked,'copied':copied,'identicalSkipped':skipped,'deletions':0})
    print('PASS guarded current build publication',len(files),'files;',checked,'PNG identities;',copied,'copied;',skipped,'identical skipped')
def finalize():
    verify()
    browser=read(REPORT/'browser.json');primary=read(REPORT/'primary/browser.json');publication=read(REPORT/'publication.json')
    assert browser['status']==primary['status']==publication['status']=='pass'
    assert len(browser['results'])==4 and len(primary['results'])==2
    for report in [browser,primary]:
        for row in report['results']:assert row['allStoragePreserved'] and not row['errors'] and not row['warnings']
    reg=read(ART/'registration.json');reg.update(generationCalls=2,generationRoute='built-in image_gen',fallbackCalls=0)
    reg['request']='参考会员截图重做NPC公共卡片；随后将底部两个大卷纹改为与上方相同的小单卷纹。'
    reg['firstGeneratedSource']=reg['sourceImage']
    reg['sourceImage']={'file':'card-corners-generated.png','runtime':CORNER_ASSET,'sha256':sha(ROOT/CORNER_ASSET),'size':[1047,1503],'rect':[28,14,991,1469]}
    reg['implementation']='One continuous edited original RGBA master displayed through native nine-slice. Matching small single curls above and below, live dark-brown title and feature controls. Existing detached close remains 52 CSSpx; PopupLayer reserves visible navigation height to keep its close 14 CSSpx above the rail. Active common card synchronizes renderer size on viewport change. No bitmap pixel processing.'
    reg['limits']='Generated revision preserves the upper composition visually; no pixel-identity claim between the first and edited masters. Membership retains its separately approved page artwork and return-to-shop behavior. Bare-scene resize while all cards are closed was observed outside this scope and is not certified. No real user profile/save or physical phone accessed.'
    reg['validation']={'typecheck':'pass','npmTest':'pass','creator':'independent exit36 + finish-build; final primary rebuilt by guarded merge after Creator EBUSY34','publication':'reports/'+REV+'/publication.json','frozenFiles':publication['files'],'currentPngsChecked':publication['pngsChecked'],'currentTS':78,'currentJSON':31,'independentBrowser':'reports/'+REV+'/browser.json','primaryBrowser':'reports/'+REV+'/primary/browser.json','http':['reports/'+REV+'/http-9648.json','reports/'+REV+'/http-9400.json'],'errors':0,'warnings':0,'qaHistory':'reports/'+REV+'/qa-history-notices.json'}
    reg['receipts']=[{'runtime':rel,'master':f'art-source/ui/{REV}/'+name,'sha256':sha(ROOT/rel)} for rel,name in [(ASSET,'card-generated.png'),(CORNER_ASSET,'card-corners-generated.png')]]
    save(ART/'registration.json',reg)
    save(ART/'generation-receipts.json',{'route':'built-in image_gen','successfulCalls':2,'failedCalls':0,'fallbackAPIOrCLI':0,'calls':[{'prompt':'prompt.txt','output':'card-generated.png','size':[1070,1470],'sha256':sha(ART/'card-generated.png'),'references':['user-reference.png']},{'prompt':'prompt-corners.txt','output':'card-corners-generated.png','size':[1047,1503],'sha256':sha(ART/'card-corners-generated.png'),'references':['card-generated.png','user-corner-reference.png']}],'pixelsEditedByCode':False})
    for source,name in [(REPORT/'primary/390x844-west.png','preview-390.png'),(REPORT/'primary/1280x900-weapons.png','preview-desktop-shop.png')]:shutil.copyfile(source,REPORT/name)
    summary={'status':'pass','revision':REV,'ownRuntimeChanged':1,'ownRuntimeAdded':len(reg['runtime'])-1,'ownRuntimeDeleted':0,'generationCalls':2,'existingPNGsPreserved':reg['oldPngBytesPreserved'],'validation':reg['validation'],'limits':reg['limits']}
    save(REPORT/'final-summary.json',summary)
    text='NPC公共卡片 '+REV+'\n\n已按用户会员截图重做公共卡片，底部两角改为上方同款的小单卷纹。原始生成PNG直接作为原生SpriteFrame九切片；动态标题、功能内容、真实经济规则及存档保持。会员独立页面继续使用其已批准美术。\n\n内置image_gen共2次，0备用API/CLI。初稿1070x1470，角纹编辑稿1047x1503；原图、实际提示词与两份用户参考全部留档。最终使用连续编辑稿，未将局部拼接失败稿作为运行成品；不宣称编辑稿在角纹外逐像素不变。\n\n类型检查、完整npm、独立Creator36+finish、78当前TS/31当前JSON及发布前4432 PNG身份核对通过。13557文件独立构建经源文件复制前后守卫合并到主预览，0删除、跳过相同锁定原生纹理；此前主Creator EBUSY34与失败过程见qa-history-notices。\n\n隔离Chrome四尺寸390x844/DPR2、320x568/DPR3、390x1000/DPR1、1280x900/DPR1，七NPC真实气泡点击、关闭/Escape/遮罩、会员返回商店再真实关闭、开窗双向变尺寸、重开和全存储刷新通过；主9400另390/1280复核。主与独立各9 HTTP SHA身份通过。最终page/console error及warn均0。\n\n自身仅ModalTemplate.ts一既有运行文件改，新增两张原PNG/两meta及目录meta共5。4324基线PNG字节保持；同期地图、魔血石、拾取和祖玛素材保留，不认证其完整功能。未操作真实浏览器、真实存档或实体手机；关闭所有卡片后的裸场景变窗未纳入本卡片验收。\n\n核验：python -X utf8 tools/npc-modal-reference-card.py verify / compiled / http_verify。三个旧公共模板工具只读核验转当前，旧写入拒绝。\n'
    doc=ROOT/'docs'/f'{REV}.txt';doc.write_text(text,encoding='utf-8');(REPORT/'README.txt').write_text(text,encoding='utf-8')
    output=ROOT.parent/'outputs'/REV;output.mkdir(parents=True,exist_ok=True)
    shutil.copytree(ART,output,dirs_exist_ok=True)
    for p in REPORT.iterdir():
        if p.is_file():shutil.copyfile(p,output/p.name)
    shutil.copytree(REPORT/'primary',output/'primary',dirs_exist_ok=True)
    shutil.copyfile(doc,output/'README.txt')
    print('PASS final records, original images/prompts, previews, docs and workspace output export')
def remember():
    entry=(ART/'handoff.txt').read_text(encoding='utf-8')
    with (ROOT.parent/'AGENTS.md').open('a',encoding='utf-8') as stream:stream.write(entry)
    shutil.copyfile(ART/'handoff.txt',ROOT.parent/'outputs'/REV/'handoff.txt')
    print('Appended latest card instructions without replacing concurrent history')
if __name__=='__main__':{'prepare':prepare,'corners':corners,'register':register,'verify':verify,'compiled':compiled,'compiled_own':lambda:compiled(False),'http_verify':http_verify,'publish':publish,'finalize':finalize,'remember':remember}[sys.argv[1]]()
