"""Export the approved character-panel atlas without changing source RGB/alpha."""
from pathlib import Path
import copy,hashlib,json,shutil,sys,uuid
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
REV='character-panel-installed-20261104'
ART=ROOT/'art-source/ui'/REV
REPORT=ROOT/'reports'/REV
read=lambda p:json.loads(p.read_text(encoding='utf-8'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,data):
    p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def meta(p,template):
    target=Path(str(p)+'.meta')
    if target.exists():return
    d=copy.deepcopy(read(template));old=d['uuid'];ident=str(uuid.uuid5(uuid.NAMESPACE_URL,'project/'+REV+'/'+p.relative_to(ROOT).as_posix()))
    d=json.loads(json.dumps(d).replace(old,ident))
    if p.suffix=='.png':
        w,h=Image.open(p).size
        for s in d['subMetas'].values():
            s['displayName']=p.stem
            u=s['userData']
            if s['importer']=='sprite-frame':
                u.update(width=w,height=h,rawWidth=w,rawHeight=h,offsetX=0,offsetY=0,trimX=0,trimY=0,trimType='none',packable=False)
                u.pop('vertices',None)
    write(target,d)
def install():
    active=ROOT/'art-source/ui/character-panel-active.json'
    if active.exists():assert read(active)['revision']==REV,'A later character-panel revision must not be replaced'
    registration=read(ART/'atlas-registration.json')
    mapping={'title':'title','heart':'maxHealth','attack':'attack','defense':'defense','critical':'criticalChance','critical-damage':'criticalDamage','attack-speed':'attackSpeed','move-speed':'moveSpeed','divider':'divider','experience-track':'experienceTrack','experience-fill':'experienceFill'}
    manifest={'revision':REV,'frames':{k:{'rect':registration['frames'][v]['rect']} for k,v in mapping.items()}}
    manifest['frames']['experience-track']['insets']=[65,65,25,25]
    manifest['frames']['experience-fill']['insets']=[45,45,20,20]
    write(ART/'runtime-manifest.json',manifest)
    pairs=[('atlas-original.png','assets/resources/art/character-panel/atlas.png'),('parts/character.png','assets/resources/art/character-panel/navigation.png'),('runtime-manifest.json','assets/resources/data/character-panel.json')]
    receipts=[]
    for master,runtime in pairs:
        src=ART/master;dst=ROOT/runtime
        if dst.exists():assert sha(dst)==sha(src),'Do not overwrite edited runtime artwork: '+runtime
        else:dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,dst)
        meta(dst,ROOT/('assets/resources/data/popup-skin.json.meta' if dst.suffix=='.json' else 'assets/resources/art/necklace-category-icon.png.meta'))
        receipts.append({'master':src.relative_to(ROOT).as_posix(),'runtime':runtime,'sha256':sha(dst)})
    meta(ROOT/'assets/resources/art/character-panel',ROOT/'assets/resources/art.meta')
    for name in ['CharacterPanel','CharacterStats']:meta(ROOT/'assets/scripts'/f'{name}.ts',ROOT/'assets/scripts/TopHud.ts.meta')
    write(ART/'source.json',{'revision':REV,'approvedReference':'approved-reference.png','generation':registration['generation'],'receipts':receipts,'runtime':'Cocos native nodes, independently animated preview, live labels and experience fill; no flattened screenshot','omitted':['勇者','更换装备','属性来源','基础属性两侧装饰剑','当前生命/生命条','设计示例脚注'],'dataSources':{'level':'battle.data.hero_level[0].level','maxHealth':'battle.hero.maxHp','attack':'battle.attackRange (equipment-synchronized; never the last randomized hit)','defense':'hero.attrs[22]','critical':'hero.attrs[8]/100 percent','criticalDamage':'100+hero.attrs[10]/100 percent','attackSpeed':'1000*(1+attrs[6]/10000)/(skill.delayTime+skill.reloadTime), nominal ordinary attack cycle','moveSpeed':'hero.speed / configured hero_level attr[5] base speed percent','experience':'Existing TopHud.values.experienceProgress; no invented progression/XP awards'},'limitations':['Level and XP progression are still unimplemented; existing configured level and HUD progress only.','Physical phone not tested.']})
    write(active,{'revision':REV,'source':f'art-source/ui/{REV}/source.json','tool':'tools/character-panel.py'})
    verify()
def verify():
    source=read(ART/'source.json');reg=read(ART/'atlas-registration.json');im=Image.open(ART/reg['source']).convert('RGBA')
    assert source['generation']['calls']==1 and source['generation']['separatelyBilledApiCalls']==0
    for r in source['receipts']:assert sha(ROOT/r['runtime'])==sha(ROOT/r['master'])==r['sha256'],r
    for name,d in reg['frames'].items():
        x,y,w,h=d['rect'];part=Image.open(ART/d['path']).convert('RGBA')
        assert part.size==(w,h) and part.tobytes()==im.crop((x,y,x+w,y+h)).tobytes(),name
    print('PASS: approved atlas + all 12 RGBA parts, runtime atlas/navigation/manifest, no separate AI API')
def scope():
    after={p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
    before=read(REPORT/'project-before.json')
    d={'baseline':len(before),'unchanged':sum(after.get(k)==v for k,v in before.items()),'changed':[k for k,v in before.items() if k in after and after[k]!=v],'added':[k for k in after if k not in before],'deleted':[k for k in before if k not in after]}
    assert not d['deleted'];write(REPORT/'scope.json',d)
    demo=ROOT.parent/'Demo';db=read(REPORT/'demo-before.json');da={p.relative_to(demo).as_posix():sha(p) for p in (demo/'assets').rglob('*') if p.is_file()}
    dd={'baseline':len(db),'unchanged':sum(da.get(k)==v for k,v in db.items()),'changed':[k for k,v in db.items() if k in da and da[k]!=v],'added':[k for k in da if k not in db],'deleted':[k for k in db if k not in da]}
    write(REPORT/'demo-scope.json',dd);print(json.dumps(d,ensure_ascii=False));print('Demo scope',json.dumps(dd,ensure_ascii=False))
def compiled():
    for r in read(ART/'source.json')['receipts']:
        runtime=ROOT/r['runtime'];m=read(Path(str(runtime)+'.meta'));uid=m['uuid']
        if runtime.suffix=='.png':
            files=list((ROOT/'build/web-desktop/assets').rglob(uid+'.png'));assert files and all(sha(p)==r['sha256'] for p in files),runtime
    print('PASS: both new PNGs match Creator compiled output byte-for-byte')
if __name__=='__main__':
 command=sys.argv[1] if len(sys.argv)>1 else 'verify'
 active=read(ROOT/'art-source/ui/character-panel-active.json')
 if active['revision'] in ['character-eight-attributes-20261104','warrior-formulas-trial-20261104']:
  assert command in ['verify','compiled','scope'],'Do not overwrite the eight-attribute revision'
  import runpy
  runpy.run_path(str(ROOT/'tools/character-attributes.py'))[command]()
 else:globals()[command]()
