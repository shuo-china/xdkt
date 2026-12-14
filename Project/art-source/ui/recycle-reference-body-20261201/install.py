"""Install the reference crops and their Cocos texture metadata."""
import json, shutil, uuid, hashlib
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parent
PROJECT=ROOT.parents[2]
ART=PROJECT/'assets/resources/art'
DATA=PROJECT/'assets/resources/data'
FORMAT='recycle-reference-body-20261201'
def dump(path,obj):
    path.write_text(json.dumps(obj,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

receipts=[]
for source,target in [(ROOT/'paper.png',ART/'recycle-body-paper.png'),(ROOT/'controls.png',ART/'recycle-body-controls.png'),
                      (ROOT/'frames.json',DATA/'recycle-body-frames.json')]:
    shutil.copyfile(source,target)
    meta=target.with_suffix(target.suffix+'.meta')
    if source.suffix=='.png':
        template=(ART/'nav-recycle-furnace-20261201.png.meta').read_text(encoding='utf-8')
        previous=json.loads(template)['uuid']
        uid=str(uuid.uuid5(uuid.NAMESPACE_URL,FORMAT+'/'+target.name))
        data=json.loads(template.replace(previous,uid).replace('nav-recycle-furnace-20261201',target.stem))
        with Image.open(source) as im:w,h=im.size
        user=data['subMetas']['f9941']['userData']
        user.update(width=w,height=h,rawWidth=w,rawHeight=h)
        x,y=w/2,h/2
        user['vertices'].update(rawPosition=[-x,-y,0,x,-y,0,-x,y,0,x,y,0],uv=[0,h,w,h,0,0,w,0],minPos=[-x,-y,0],maxPos=[x,y,0])
    else:
        data=json.loads((DATA/'recovery-stones.json.meta').read_text(encoding='utf-8'))
        data['uuid']=str(uuid.uuid5(uuid.NAMESPACE_URL,FORMAT+'/'+target.name))
    dump(meta,data)
    meta_source=ROOT/meta.name
    shutil.copyfile(meta,meta_source)
    for master, runtime in ((source,target),(meta_source,meta)):
        receipts.append({'master':master.relative_to(PROJECT).as_posix(),'runtime':runtime.relative_to(PROJECT).as_posix(),'sha256':digest(runtime)})
dump(ROOT/'source.json',{'revision':FORMAT,'references':['manual-reference.png','settings-reference.png'],
    'selectionRect':[48,681,145,145],'artSource':'user supplied design crops','receipts':receipts})

