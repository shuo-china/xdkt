"""Package the existing town art for the editor. Never writes game assets."""
from pathlib import Path
from PIL import Image,ImageOps,ImageDraw,ImageFont
import json,hashlib,shutil,math
R=Path(__file__).resolve().parent;GAME=R.parents[1];BASE=GAME.parent/'outputs/town-road-aligned-units-20261112';PUB=R/'public'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,v):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def main():
    assert not (PUB/'scene.json').exists(),'Scene snapshot already exists; do not replace user work'
    PUB.mkdir(parents=True,exist_ok=True);(PUB/'assets').mkdir(exist_ok=True);(R/'qa').mkdir(exist_ok=True)
    scene=read(BASE/'scene.json');game=read(GAME/'assets/resources/data/maps/mengzhong.json');active=read(GAME/'art-source/maps/mengzhong-active.json')
    terrain=GAME/'art-source/maps'/active['revision']/'generated/layers/ground.png'
    shutil.copyfile(terrain,PUB/'assets/ground.png')
    all_files={s['src'] for e in scene['entities'] for s in e['sprites']}
    for rel in all_files:shutil.copyfile(BASE/rel,PUB/rel)
    approved={e['id']:e for e in game['approvedLayout']['entities']};calibration=[]
    for e in scene['entities']:
        e.update({k:approved[e['id']][k] for k in ['x','y','scale','flip','hidden']})
        # Ground contact comes from the visible bottom of the ground/base sprite,
        # never the full building image's transparent rectangle or roof.
        part=next((p for p in e['sprites'] if p['src'].endswith('altar-base.png')),None) or next(p for p in e['sprites'] if not p['shadow'])
        im=Image.open(PUB/part['src']).convert('RGBA').resize((part['width'],part['height']),Image.Resampling.LANCZOS)
        if part['flip']:im=ImageOps.mirror(im)
        a=im.getchannel('A');box=a.point(lambda v:255 if v>=128 else 0).getbbox();l,t,r,b=box
        # Use both feet for people; for a base use the frontmost visible vertex.
        band=max(3,round((b-t)*(.07 if e['kind']=='npc' else .015)));xs=[]
        for y in range(max(t,b-band),b):xs.extend(x for x in range(l,r) if a.getpixel((x,y))>=128)
        xs.sort();contact_x=xs[len(xs)//2]+.5
        dx=part['dx']-part['width']*part['anchor'][0]+contact_x;dy=part['dy']-part['height']*part['anchor'][1]+b-.5
        e['placement']={'mode':'cell-center' if e['kind']=='npc' else 'front-corner','width':1 if e['kind']=='npc' else 2,'depth':1 if e['kind']=='npc' else 2,'groundAnchor':[dx,dy]}
        calibration.append({'id':e['id'],'source':part['src'],'alphaBox':box,'groundAnchor':[dx,dy],'mode':e['placement']['mode']})
    step=.0425;p=scene['projection'];u=[v*step for v in p['uAxis']];v=[q*step for q in p['vAxis']];origin=[p['top'][i]+.5*(p['uAxis'][i]+p['vAxis'][i]) for i in range(2)];det=u[0]*v[1]-v[0]*u[1]
    def tile(x,y):
        dx=x-origin[0];dy=y-origin[1];return ((dx*v[1]-dy*v[0])/det,(dy*u[0]-dx*u[1])/det)
    blocked={}
    for b in game['landscape']['blockers']:
        if b['kind'] not in ['tree','boulder']:continue
        x,y=tile(b['x'],b['y']);blocked[(math.floor(x),math.floor(y))]='树干' if b['kind']=='tree' else '岩石'
    water=Image.open(GAME.parent/'outputs/town-native-terrain-edges-20261112/layers/water.png').convert('RGBA')
    for row in range(-11,11):
        for col in range(-11,11):
            count=0
            for a in [.2,.5,.8]:
                for b in [.2,.5,.8]:
                    x=round(origin[0]+u[0]*(col+a)+v[0]*(row+b));y=round(origin[1]+u[1]*(col+a)+v[1]*(row+b));r,g,blue,alpha=water.getpixel((x,y))
                    if alpha>127 and blue>r+45 and blue>g+20:count+=1
            if count:blocked[(col,row)]='水面'
    scene['grid']={'id':'top-heroes-ground-0425-v1','version':1,'origin':origin,'u':u,'v':v,'min':-11,'max':11,'tileStep':step,'blockedCells':[{'col':c,'row':r,'reason':why} for (c,r),why in sorted(blocked.items())]}
    fixed=[]
    for q in game['scene']['props']:
        if q.get('editorId'):continue
        a=game['scene']['assets'][q['assetId']];rel='assets/fixed-'+q['assetId']+'.png';source=GAME/'assets/resources'/(a['texture']+'.png')
        if not (PUB/rel).exists():shutil.copyfile(source,PUB/rel)
        fixed.append({**q,'src':rel,'width':a['width'],'height':a['height']})
    scene.update(title='城镇整格编辑器',background='assets/ground.png',fixedProps=fixed,sourceRevision=game['revision'],sourceLayout='Current approved Project town',artSource='Existing Top Heroes native PNGs; no generation')
    scene.pop('foreground',None);scene.pop('foregroundOrigin',None);scene.pop('spacingReport',None);scene.pop('spacingRules',None)
    save(PUB/'scene.json',scene);save(R/'qa/ground-anchors.json',calibration)
    save(R/'qa/input-receipts.json',{'mapSha256':sha(GAME/'assets/resources/data/maps/mengzhong.json'),'approvedLayoutSha256':game['approvedLayout']['sha256'],'sourceRevision':game['revision'],'assets':{str(p.relative_to(PUB)):sha(p) for p in (PUB/'assets').glob('*.png')}})
    shutil.copyfile(GAME/'assets/resources/data/maps/mengzhong.json',R/'qa/game-before-editor.json')
    print('Packaged latest terrain and native sprites; game unchanged.')
if __name__=='__main__':main()
