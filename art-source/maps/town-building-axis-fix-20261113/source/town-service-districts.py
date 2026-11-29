"""Service-only editor town with working NPC sprites and two fenced shop yards."""
from pathlib import Path
from copy import deepcopy
import json,hashlib,shutil,sys,math,importlib.util,subprocess,os
import numpy as np
from PIL import Image,ImageDraw,ImageFont
ROOT=Path(__file__).resolve().parents[1];REV='town-service-districts-20261113';ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV;EDITOR=ROOT/'tools/town-map-editor';TARGET=EDITOR/'versions/town-editor-reference-axis-20261113/public';PUB=OUT/'editor/public'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def prepare():
    assert not ART.exists(),'Do not overwrite immutable before'
    shutil.copytree(ROOT/'art-source/maps/town-editor-forge-working-npcs-20261113',ART)
    OUT.mkdir(parents=True,exist_ok=True);REPORT.mkdir(parents=True,exist_ok=True);shutil.copytree(ART/'before/public',PUB)
    for name in ['town-harmony-nav.py','town-harmony-preview.html']:shutil.copyfile(ROOT/'tools'/name,ART/'before'/name)
    for source,name in [('C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-a2547b0d-813a-4a88-9abf-5894a0c0c91b.png','user-facing-side.png')]:shutil.copyfile(source,ART/'references'/name)
    native=next((ROOT.parent/'Top-Heroes-Original/resources/textures').rglob('muchang_-1989516366284978270.png'));shutil.copyfile(native,ART/'references/top-heroes-courtyard.png');save(ART/'references/top-heroes-receipt.json',{'source':str(native),'sha256':sha(native),'role':'reference for low enclosure and open gate; fence artwork is a separate existing generated asset'})
    save(ART/'input.json',{'runtimeMapSha256':sha(ROOT/'assets/resources/data/maps/mengzhong.json'),'latestScope':'service NPCs and corresponding houses, natural props, regular lamps; clothing/accessories in separate fenced yards left; weapon shop/NPCs top facing V+','uploadedLayoutSha256':sha(ART/'references/user-layout.json')})
    print('prepared service-only scene with immutable previous editor')
def helpers():
    spec=importlib.util.spec_from_file_location('footprint',ROOT/'tools/town-editor-footprint-centered.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
def build():
    old=read(ART/'before/public/scene.json');s=deepcopy(old);uploaded=read(ART/'references/user-layout.json');byid={e['id']:deepcopy(e) for e in old['entities']};u=np.array(s['grid']['u']);v=np.array(s['grid']['v']);M=np.column_stack([u,v]);inv=np.linalg.inv(M);origin=np.array(s['grid']['origin']);m=helpers();receipts={}
    for q in uploaded['entities']:
        for k in ['col','row','x','y','flip','hidden','rotation','facingAxis']:byid[q['id']][k]=q[k]
    def project(im,shear,dy):
        corners=np.array([[0,0],[im.width,0],[0,im.height],[im.width,im.height]],dtype=float);ys=corners[:,0]*shear+corners[:,1]*dy;lo=math.floor(ys.min())-3;hi=math.ceil(ys.max())+3
        out=im.convert('RGBa').transform((im.width,hi-lo),Image.Transform.AFFINE,(1,0,0,-shear/dy,1/dy,lo/dy),Image.Resampling.BICUBIC).convert('RGBA');arr,removed=m.clean_dust(np.array(out));out=Image.fromarray(arr);box=out.getchannel('A').getbbox();return out.crop(box),removed
    def activity_asset(key,top,bottom):
        source=ART/'creation'/(key+'.png');arr,removed=m.clean_dust(np.array(Image.open(source).convert('RGBA')));im=Image.fromarray(arr);crop=im.getchannel('A').getbbox();im=im.crop(crop)
        prop=OUT/(key+'-prop-camera.png');im.crop((0,int(im.height*.55),im.width,im.height)).save(prop)
        spec=importlib.util.spec_from_file_location('axes',ROOT/'tools/town-editor-footprint-axes.py');axes=importlib.util.module_from_spec(spec);spec.loader.exec_module(axes);angles=axes.inspect(prop)['anglesDeg'];a,b=[math.tan(math.radians(q)) for q in angles];slope=u[1]/u[0];dy=2*slope/(a-b);shear=slope-dy*a;assert .7<dy<1.6 and abs(shear)<.3
        im,removed2=project(im,shear,dy);ys,xs=np.nonzero(np.array(im)[:,:,3]);uv=inv@np.array([xs+.5,ys+.5]);support=.5*np.sum(abs(inv),axis=1);low=uv.min(axis=1)-support;high=uv.max(axis=1)+support;center=M@((low+high)/2);span=high-low;body=(bottom[0]-top[0])*shear+(bottom[1]-top[1])*dy;scale=min(110/body,(2-.14)/span[0],(2-.14)/span[1]);rel='assets/'+REV+'/'+key+'.png';(PUB/rel).parent.mkdir(parents=True,exist_ok=True);im.save(PUB/rel,optimize=True)
        receipts[key]={'source':str(source),'sourceSha256':sha(source),'src':rel,'sha256':sha(PUB/rel),'route':'builtin-imagegen','alpha':'native','crop':list(crop),'sourcePropEdgeAngles':angles,'cameraMatrix':[1,shear,0,dy],'targetSlope':slope,'verticalsPreserved':True,'manualHumanReferencePoints':[top,bottom],'humanDisplayHeight':body*scale,'fullSpriteSize':[im.width*scale,im.height*scale],'uniformScale':scale,'centerPx':center.tolist(),'uvSpan':span.tolist(),'removedDetachedFaintPixels':removed+removed2}
        return {'src':rel,'width':im.width*scale,'height':im.height*scale,'dx':float((im.width/2-center[0])*scale),'dy':float((im.height-center[1])*scale),'anchor':[.5,1],'flip':False,'opacity':1,'shadow':False,'alphaRegistration':{'mode':'whole-alpha-footprint-center','sourceSize':[im.width,im.height],'sourceCenterPx':center.tolist(),'uniformScale':scale,'tileMargin':.07}},receipts[key]
    smith_part,_=activity_asset('blacksmith-working-u',[510,54],[310,1122]);seller_part,_=activity_asset('weapon-seller-counter-u',[590,63],[340,1175])
    entities=[]
    def locate(e,c,r,flip=None):
        if flip is None:flip=e.get('flip',False)
        p=e['placement'];dc=.5 if p['mode']=='cell-center' else p['width']/2;dr=.5 if p['mode']=='cell-center' else p['depth']/2;point=origin+u*(c+dc)+v*(r+dr);anchor=np.array(p['groundAnchor']);e.update(col=c,row=r,x=float(point[0]-anchor[0]*(-1 if flip else 1)),y=float(point[1]-anchor[1]),flip=flip,scale=1,hidden=False,rotation=0,facingAxis='v+' if flip else 'u+');return e
    structures=[('smith-building',-8,-8,True,'武器店与强化铺','strengthen'),('tailor-building',-11,1,False,'服装店','shop'),('gemshop-building',-6,6,False,'饰品店','shop'),('cottage-west',3,-9,True,'会员小屋','membership'),('merchant-building',7,-8,True,'回收小屋','recycle'),('cottage-east',2,3,False,'血石小屋','bloodstone'),('portal',-1,-1,False,'传送水晶','teleport'),('bloodstone-building',4,5,False,'血石祭台','bloodstone')]
    for id,c,r,flip,label,function in structures:
        e=byid[id];e.update(label=label,functionId=function);entities.append(locate(e,c,r,flip))
    for id,c,r,flip,label,function in [('vip-npc',5,-6,True,'会员使者','membership'),('recycle-npc',8,-5,True,'回收商人','recycle'),('bloodstone-npc',5,5,False,'血石升级师','bloodstone'),('tailor-visitor',-8,4,False,'服装商人','shop'),('gemshop-npc',-3,9,False,'饰品商人','shop')]:
        e=byid[id];e.update(label=label,functionId=function)
        if id=='tailor-visitor':e['sprites']=deepcopy(byid['tavern-woman']['sprites']);e['placement']=deepcopy(byid['tavern-woman']['placement']);e['shopCategory']='armor'
        if id=='gemshop-npc':e['shopCategory']='accessory'
        entities.append(locate(e,c,r,flip))
    for id,label,key,part,c,r,function in [('smith-npc','强化铁匠','blacksmith-working-u',smith_part,-6,-5,'strengthen'),('weapon-seller-npc','武器商人','weapon-seller-counter-u',seller_part,-5,-6,'shop')]:
        e=deepcopy(byid['smith-npc']);e.update(id=id,label=label,functionId=function,sprites=[part],activitySprite=True,builtInProps=['anvil-and-block'] if id=='smith-npc' else ['weapon-sales-counter'],placement={'mode':'footprint-center','width':2,'depth':2,'groundAnchor':[0,0],'wholeSpriteInsideFootprint':True,'visualMode':'whole-alpha-footprint-center'})
        if id=='weapon-seller-npc':e['shopCategory']='weapon'
        entities.append(locate(e,c,r,True))
    # Low timber rails, following Top Heroes' open courtyard composition. Each
    # enclosure is independent of its shop and NPC and renders rail by rail.
    fence_source=ROOT.parent/'outputs/town-reference-interior-20261112/assets/fence.png';raw=Image.open(fence_source).convert('RGBA');arr,removed=m.clean_dust(np.array(raw));raw=Image.fromarray(arr);fy=(u[1]/u[0])/(126/265);fence,removed2=project(raw,0,fy);fence_rel='assets/'+REV+'/courtyard-fence-v.png';fence.save(PUB/fence_rel,optimize=True)
    # Source endpoint centres, retained together with the original PNG receipt.
    alpha_box=raw.getchannel('A').getbbox();projection_low=-3;projection_box=Image.fromarray(m.clean_dust(np.array(raw.convert('RGBa').transform((raw.width,math.ceil(raw.height*fy)+6),Image.Transform.AFFINE,(1,0,0,0,1/fy,-3/fy),Image.Resampling.BICUBIC).convert('RGBA')))[0]).getchannel('A').getbbox();shift_y=3-projection_box[1]
    p0=np.array([23.,274*fy+shift_y]);p1=np.array([288.,148*fy+shift_y]);p0[0]-=projection_box[0];p1[0]-=projection_box[0]
    receipts['courtyard-fence']={'source':str(fence_source),'sourceSha256':sha(fence_source),'src':fence_rel,'sha256':sha(PUB/fence_rel),'route':'existing-generated-art','nativeTopHeroesUse':'reference only','cameraMatrix':[1,0,0,fy],'sourceEndpointCenters':[[23,274],[288,148]],'transparentOriginalPreserved':True}
    courts=[]
    for id,label,c,r,shop,npc in [('tailor-yard','服装店独立篱笆',-11,1,'tailor-building','tailor-visitor'),('accessory-yard','饰品店独立篱笆',-6,6,'gemshop-building','gemshop-npc')]:
        parts=[];ground_segments=[];lo=.8;hi=4.2;gap=(1.6,3.1)
        def panel(a,b):
            a=np.array(a,dtype=float);b=np.array(b,dtype=float);A=M@(a-np.array([2.5,2.5]));B=M@(b-np.array([2.5,2.5]));flip=bool(abs(a[0]-b[0])>1e-6);length=np.linalg.norm(B-A);sc=length/np.linalg.norm(p1-p0);w=fence.width*sc;h=fence.height*sc
            # U segments map the mirrored high endpoint to their start; V
            # segments map the unmirrored high endpoint to their start.
            q=np.array([fence.width-p1[0],p1[1]]) if flip else p1;left=A-q*sc;part={'src':fence_rel,'width':w,'height':h,'dx':float(left[0]+w/2),'dy':float(left[1]+h),'anchor':[.5,1],'flip':flip,'opacity':1,'shadow':False,'groundDepthDy':float((A[1]+B[1])/2)};parts.append(part);ground_segments.append([a.tolist(),b.tolist()])
        def rail(a,b):
            a=np.array(a,dtype=float);b=np.array(b,dtype=float);count=max(1,math.ceil(np.linalg.norm(b-a)/.9))
            for i in range(count):panel(a+(b-a)*i/count,a+(b-a)*(i+1)/count)
        rail([lo,lo],[hi,lo]);rail([lo,lo],[lo,hi]);rail([lo,hi],[hi,hi]);rail([hi,lo],[hi,gap[0]]);rail([hi,gap[1]],[hi,hi])
        # Center the union of every alpha sample, retaining one shared scale.
        rgba=np.array(fence);ys,xs=np.nonzero(rgba[:,:,3]);bounds=[]
        for p in parts:
            sc=p['width']/fence.width;xx=(fence.width-(xs+.5) if p['flip'] else xs+.5)*sc+p['dx']-p['width']/2;yy=(ys+.5)*sc+p['dy']-p['height'];uv=inv@np.array([xx,yy]);bounds.append((uv.min(axis=1),uv.max(axis=1)))
        low=np.min([q[0] for q in bounds],axis=0);high=np.max([q[1] for q in bounds],axis=0);offset=M@((low+high)/2);assert np.max(high-low)<4.86,(id,low,high)
        for p in parts:p['dx']-=float(offset[0]);p['dy']-=float(offset[1]);p['groundDepthDy']-=float(offset[1])
        e={'id':id,'label':label,'kind':'prop','group':'tailor' if shop=='tailor-building' else 'gemshop','sprites':parts,'placement':{'mode':'footprint-center','width':5,'depth':5,'groundAnchor':[0,0],'wholeSpriteInsideFootprint':True},'depthPerSprite':True,'courtyard':{'shopId':shop,'npcId':npc,'localFenceSegments':ground_segments,'localOffsetPixels':(-offset).tolist(),'gate':{'side':'u+','widthTiles':gap[1]-gap[0],'localMidpoint':[hi,(gap[0]+gap[1])/2]}},'facing':{'base':'u+','flipped':'v+','rotation':0}}
        entities.append(locate(e,c,r,False));courts.append({'id':id,'shopId':shop,'npcId':npc})
    fixed=[deepcopy(p) for p in old['fixedProps'] if p['role'] in ['city-wall','tree','boulder','flowers']]
    fixed=[p for p in fixed if not(p['role']=='tree' and p['gridFootprint']['col']<=-8 and p['gridFootprint']['row']>=1)]
    # Small flower patches sit at edges; no duplicate stacks or gate blockage.
    flower_spots=iter([(-6,2),(-2,7),(-8,-9),(-3,-7),(3,-5),(9,-9),(10,-1),(7,-2),(7,5),(1,8),(8,4)])
    for p in fixed:
        if p['role']=='flowers':
            c0,r0=next(flower_spots);pos=origin+u*(c0+.5)+v*(r0+.5);p['gridFootprint'].update(col=c0,row=r0);p.update(x=float(pos[0]),y=float(pos[1]),depth=float(pos[1]))
    lamps=[];lamp_template=next(p for p in old['fixedProps'] if p['role']=='lamp')
    for c,r in [(-3,-5),(1,-5),(-3,3),(1,3),(-5,-3),(-5,1),(3,-3),(3,1)]:
        p=deepcopy(lamp_template);q=p['gridFootprint'];q.update(col=c,row=r);pos=origin+u*(c+q['width']/2)+v*(r+q['depth']/2);p.update(x=float(pos[0]),y=float(pos[1]),depth=float(pos[1]),regularRoadsideLamp=True);fixed.append(p);lamps.append([c,r])
    blocks=[deepcopy(p) for p in old['grid']['blockedCells'] if p['reason']=='水面']
    for p in fixed:
        if p['role'] in ['tree','boulder','lamp']:
            q=p['gridFootprint']
            for rr in range(q['row'],q['row']+q['depth']):
                for cc in range(q['col'],q['col']+q['width']):blocks.append({'col':cc,'row':rr,'reason':p['role']})
    s.update(entities=entities,fixedProps=fixed,sourceRevision=REV,layoutNamespace=REV,title='城镇服务区编辑器',artSource='Two built-in imagegen working NPC activity sprites; existing approved houses/nature; separate low timber shop courtyards',previewActor=deepcopy(byid['adventurer']),courtyards=courts)
    s['grid']['blockedCells']=blocks;s['grid']['allowOccupiedPlacement']=True
    s['visualPlacementPolicy'].update(revision=REV,peopleUnchanged=False,workingNpcHumanHeight=110)
    s['harmony']={'districts':['上部武器与强化','左侧服装与饰品独立院落','右侧会员与回收','下部血石服务'],'ambientNpcs':0,'looseFurniture':0,'lampPlacements':lamps,'weaponFacing':'v+','userFacingReference':'user-facing-side.png'}
    s['previousGridScene']={'grid':old['grid'],'entities':old['entities'],'directionPolicy':old['directionPolicy']}
    s['initialLayout']={'schema':'top-heroes-town-editor.v1','gridPolicy':{'version':1,'id':s['grid']['id'],'allowOccupiedPlacement':True},'entities':[{k:e[k] for k in ['id','col','row','x','y','scale','flip','hidden','rotation','facingAxis']} for e in entities]}
    save(PUB/'scene.json',s);save(ART/'asset-receipts.json',receipts);save(OUT/'initial-layout.json',s['initialLayout']);print(json.dumps({'entities':len(entities),'serviceNpcs':sum(e['kind']=='npc' for e in entities),'courtyards':2,'regularLamps':8,'fixedProps':len(fixed)}))
def ui():
    a=(ART/'before/public/app.js').read_text(encoding='utf8')
    a=a.replace("if(e.kind==='npc')return grid.anchor(e).y;","if(e.kind==='npc'&&!e.activitySprite)return grid.anchor(e).y;")
    a=a.replace("src:p.src,...spriteBox(e,p)","src:p.src,...spriteBox(e,p),depth:e.depthPerSprite?e.y+p.groundDepthDy:renderDepth(e)")
    a=a.replace("artSource:scene.artSource,visualPlacementPolicy:","artSource:scene.artSource,serviceInteractions:scene.entities.filter(e=>e.kind==='npc').map(e=>({id:e.id,functionId:e.functionId,shopCategory:e.shopCategory||null})),courtyards:clone(scene.courtyards),visualPlacementPolicy:")
    a=a.replace("...live.map(e=>({entity:e,depth:renderDepth(e)}))","...live.flatMap(e=>e.depthPerSprite?e.sprites.map(part=>({entity:e,part,depth:e.y+part.groundDepthDy})): [{entity:e,depth:renderDepth(e)}])")
    a=a.replace("for(const p of item.entity.sprites)","for(const p of (item.part?[item.part]:item.entity.sprites))")
    a=a.replace("for(const p of obj.entity.sprites)","for(const p of (obj.part?[obj.part]:obj.entity.sprites))")
    # Existing paint uses object.entity; retain a separate adaptation below.
    a=a.replace("for(const part of e.sprites)drawPart(context,e,part)","for(const part of (object.part?[object.part]:e.sprites))drawPart(context,e,part)")
    begin=a.index('function loadLayout(data)');end=a.index("\n$('export-json')",begin)
    a=a[:begin]+"""function loadLayout(data){
 if(data.gridPolicy?.id===scene.grid.id&&data.entities?.length===scene.entities.length)return {...grid.validate(data),migration:[]};
 if(scene.previousGridScene&&data.gridPolicy?.id===scene.previousGridScene.grid.id){
  const prior=TownGrid.model(scene.previousGridScene).validate(data),old=new Map(prior.entities.map(e=>[e.id,e]));
  const entities=scene.entities.map(e=>{const q=old.get(e.id);return q?grid.located({...q},q.col,q.row):grid.located(e,e.col,e.row)});
  return {...grid.validate({...data,entities}),migration:[{kind:'service-scene-upgrade'}]};
 }
 throw Error('不是本版布局或上版37物件布局');
}"""+a[end:]
    a=a.replace('已载入协调后的分区布局，可继续逐格调整。','已载入服务城镇：上部武器与强化，左侧两座独立商店院落。').replace('已导入旧布局并归格，新增物件保留初始位置；原文件不变。','已导入上版的服务物件；移除的布景留在原文件，新NPC与院落保留默认位置。')
    (PUB/'app.js').write_text(a,encoding='utf8')
    h=(ART/'before/public/index.html').read_text(encoding='utf8').replace('四区协调布局 · 整张贴片入格 · 独立摆放','服务城镇 · 双商店小院 · 独立摆放')
    h=h.replace('人物脚下在格心，建筑和装饰整张贴片在占地菱形内居中。','独立人物脚下在格心；工作人物与道具整组、建筑和篱笆按占地居中。').replace('整格锁定 · 人物格心 · 整张贴片居中','整格锁定 · 独立摆放 · 允许重叠')
    (PUB/'index.html').write_text(h,encoding='utf8')
    # Preserve the actual 37-object predecessor and its browser cache namespace.
    previous=PUB/'previous'
    shutil.copytree(ART/'before/public',previous,dirs_exist_ok=True,ignore=shutil.ignore_patterns('previous','legacy'))
    prev=(ART/'before/public/app.js').read_text(encoding='utf8').replace("new URL(path,scene.backendBase).href","new URL('previous/'+path,scene.backendBase).href");(previous/'app.js').write_text(prev,encoding='utf8')
    (previous/'index.html').write_text((ART/'before/public/index.html').read_text(encoding='utf8').replace('href="previous/">上版布局','href="../legacy/">早期旧场景'),encoding='utf8')
    preview=(ROOT/'tools/town-harmony-preview.html').read_text(encoding='utf8').replace("if(e.kind==='npc'){","if(e.kind==='npc'&&!e.activitySprite){").replace("scene.entities.find(e=>e.id==='adventurer')","scene.previewActor")
    preview=preview.replace("...scene.fixedProps.map(p=>p.src)]","...scene.fixedProps.map(p=>p.src),...scene.previewActor.sprites.map(p=>p.src)]")
    preview=preview.replace("scene.entities.filter(e=>!e.hidden).map(e=>({e,depth:depth(e)}))","scene.entities.filter(e=>!e.hidden).flatMap(e=>e.depthPerSprite?e.sprites.map(sprite=>({e,sprite,depth:e.y+sprite.groundDepthDy})):[{e,depth:depth(e)}])")
    preview=preview.replace("for(const p of o.e.sprites)part(p,o.e.x,o.e.y,o.e.flip)","for(const p of(o.sprite?[o.sprite]:o.e.sprites))part(p,o.e.x,o.e.y,o.e.flip)")
    preview=preview.replace("inn:'酒馆庭院'","weaponshop:'武器商人'").replace("gems:'宝石店'","gems:'饰品店'").replace(",market:'市集'",'')
    (PUB/'preview/index.html').write_text(preview,encoding='utf8');print('UI, predecessor and layered fences prepared')
def nav():
    code=(ART/'before/town-harmony-nav.py').read_text(encoding='utf8').replace("REV='town-editor-harmonious-layout-20261113'","REV='"+REV+"'")
    code=code.replace("    p=e['placement'];n=p['width'];part=e['sprites'][0]","    if e.get('courtyard'):continue\n    p=e['placement'];n=p['width'];part=e['sprites'][0]")
    code=code.replace("if e['kind']=='npc':","if e['kind']=='npc' and not e.get('activitySprite'):")
    marker='components,n=label(free)'
    insertion="""# The fence's visible rails are solid; the gate opening is left clear.
for e in s['entities']:
    if not e.get('courtyard') or e['hidden']:continue
    offset=np.array(e['courtyard']['localOffsetPixels']);base=np.array([e['x'],e['y']])
    for aa,bb in e['courtyard']['localFenceSegments']:
        a=base+M@(np.array(aa)-2.5)+offset;b=base+M@(np.array(bb)-2.5)+offset;delta=b-a;t=np.clip(np.sum((xy-a)*delta,axis=2)/np.dot(delta,delta),0,1);distance=np.linalg.norm(xy-(a+t[:,:,None]*delta),axis=2)
        free&=distance>=radius+5;actual_free&=distance>=actor_radius+5;colliders.append({'id':e['id'],'kind':'segment','a':a.tolist(),'b':b.tolist(),'radius':5})
actual_components,actual_n=label(actual_free);actual_counts=np.bincount(actual_components.ravel());actual_counts[0]=0;actual_main=int(actual_counts.argmax())
"""
    code=code.replace(marker,insertion+'\n'+marker)
    begin=code.index("for name,c,r in [('strengthen'");end=code.index(':\n    goal,distance',begin)
    targets=[];s=read(PUB/'scene.json')
    for e in s['entities']:
        if e['kind']!='npc':continue
        p=e['placement'];name={'smith-npc':'strengthen','vip-npc':'membership','bloodstone-npc':'bloodstone','recycle-npc':'recycle','tailor-visitor':'tailor','gemshop-npc':'gems','weapon-seller-npc':'weaponshop'}[e['id']]
        c=e['col']+p['width']/2;r=e['row']+p['depth']/2
        if e['flip']:r+=1.1 if e.get('activitySprite') else .7
        else:c+=.7
        targets.append((name,c,r))
    targets += [('portal',1.5,.5),('pond',8,-4)]
    # Add each real gate and an interior point next to its merchant.
    for e in s['entities']:
        if not e.get('courtyard'):continue
        q=e['courtyard'];gate=np.array([e['col'],e['row']])+np.array(q['gate']['localMidpoint'])+np.linalg.inv(np.column_stack([s['grid']['u'],s['grid']['v']]))@np.array(q['localOffsetPixels']);targets.append((e['id']+'-gate',float(gate[0]),float(gate[1])))
    code=code[:begin]+'for name,c,r in '+repr(targets)+code[end:]
    (OUT/'navigation-source.py').write_text(code,encoding='utf8');exec(compile(code,str(ROOT/'tools/town-harmony-nav.py'),'exec'),{'__file__':str(ROOT/'tools/town-harmony-nav.py')})
    shutil.copyfile(OUT/'navigation-data.json',PUB/'preview/data.json')
def verify(pub=PUB):
    s=read(pub/'scene.json');old=read(ART/'before/public/scene.json');byid={e['id']:e for e in s['entities']};receipts=read(ART/'asset-receipts.json')
    assert s['sourceRevision']==REV and len(byid)==17 and s['grid']['allowOccupiedPlacement']
    assert len([e for e in s['entities'] if e['kind']=='npc'])==7 and all(e.get('functionId') for e in s['entities'] if e['kind']=='npc')
    assert {e['id'] for e in s['entities'] if e['kind']=='prop'}=={'tailor-yard','accessory-yard'}
    assert s['roads']==old['roads'] and s['projection']==old['projection'] and sha(pub/s['background'])==sha(ART/'before/public'/old['background'])
    walls=lambda d:[p for p in d['fixedProps'] if p['role']=='city-wall'];assert walls(s)==walls(old) and len(walls(s))==20
    for p in walls(s):assert sha(pub/p['src'])==sha(ART/'before/public'/p['src'])
    old_refs={old['background'],*[p['src'] for e in old['entities'] for p in e['sprites']],*[p['src'] for p in old['fixedProps']]}
    for ref in old_refs:assert sha(pub/ref)==sha(ART/'before/public'/ref),'Existing PNG changed: '+ref
    assert all(p['role'] in ['city-wall','tree','boulder','flowers','lamp'] for p in s['fixedProps'])
    assert sha(ROOT/'assets/resources/data/maps/mengzhong.json')==read(ART/'input.json')['runtimeMapSha256']
    for key,a in receipts.items():assert sha(pub/a['src'])==a['sha256'] and sha(a['source'])==a['sourceSha256'],key
    for id in ['smith-building','smith-npc','weapon-seller-npc']:e=byid[id];assert e['flip'] and e['facingAxis']=='v+' and e['col']<0 and e['row']<0
    inv=np.linalg.inv(np.column_stack([s['grid']['u'],s['grid']['v']]));origin=np.array(s['grid']['origin']);lamp_clearances=[];water={(q['col'],q['row']) for q in s['grid']['blockedCells'] if q['reason']=='水面'}
    for e in s['entities']:
        if e['kind']=='npc':assert (e['col'],e['row']) not in water,e['id']+' in water'
    for yard in [byid['tailor-yard'],byid['accessory-yard']]:
        e=byid[yard['courtyard']['npcId']];foot=np.array([e['col']+.5,e['row']+.5]);offset=inv@np.array(yard['courtyard']['localOffsetPixels']);local=foot-np.array([yard['col'],yard['row']])-offset;assert np.all(local>.8) and np.all(local<4.2),(yard['id'],local)
        assert byid[yard['courtyard']['shopId']]['x']<3072
    lamps=[p for p in s['fixedProps'] if p['role']=='lamp'];assert len(lamps)==8
    for p in lamps:
        point=np.array([p['x']+p['width']*p['scale']*(.5-p['pivot'][0]),p['y']+p['height']*p['scale']*(.92-p['pivot'][1])]);uv=inv@(point-origin);assert min(abs(uv))>1.15;lamp_clearances.append(float(min(abs(uv))*abs(np.linalg.det(np.column_stack([s['grid']['u'],s['grid']['v']])))/np.linalg.norm(s['grid']['u'])))
    result={'status':'pass','entities':17,'serviceNpcs':7,'independentShopCourtyards':2,'regularRoadsideLamps':8,'minLampDistanceToRoadCenterlineSourcePx':min(lamp_clearances),'nativeWallsAndPngsUnchanged':20,'groundRoadPondUnchanged':True,'runtimeMapUnchanged':True,'weaponGroupFacesRedReferenceSide':'v+','noAmbientNpcsOrLooseFurniture':True,'courtyardNpcGroundPointsInside':True}
    save(REPORT/('source-verification.json' if pub==PUB else 'installed-source-verification.json'),result);print(json.dumps(result))
def artifacts():
    new=Image.open(OUT/'town-overview-6144.png').convert('RGB');before=Image.open(ROOT.parent/'outputs/town-editor-forge-working-npcs-20261113/before-overview-6144.png').convert('RGB');box=(160,1180,5984,5140);im=new.crop(box);im.thumbnail((1920,1400),Image.Resampling.LANCZOS);prior=before.crop(box).resize(im.size,Image.Resampling.LANCZOS);im.save(OUT/'town-overview.jpg',quality=94);im.save(REPORT/'town-overview.jpg',quality=94)
    pair=Image.new('RGB',(im.width*2,im.height+64),'#faf7ee');pair.paste(prior,(0,64));pair.paste(im,(im.width,64));d=ImageDraw.Draw(pair);font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',26);d.text((24,16),'你上传的布局',fill='#473a27',font=font);d.text((im.width+24,16),'精简服务城镇 · 双商店小院',fill='#473a27',font=font);pair.save(REPORT/'before-after.jpg',quality=93)
    a=np.array(Image.open(OUT/'town-overview-6144.png').convert('RGBA'));b=np.array(Image.open(ROOT.parent/'outputs/town-editor-forge-working-npcs-20261113/before-overview-6144.png').convert('RGBA'));g=read(PUB/'scene.json')['grid'];inv=np.linalg.inv(np.column_stack([g['u'],g['v']]));outside=0
    for y in range(6144):
        uv=inv@np.array([np.arange(6144)-g['origin'][0],np.full(6144,y-g['origin'][1])]);mask=(uv[0]<g['min'])|(uv[0]>g['max'])|(uv[1]<g['min'])|(uv[1]>g['max']);outside+=int(np.sum(mask&np.any(a[y]!=b[y],axis=1)))
    assert outside==0;save(REPORT/'pixel-comparison.json',{'outsideEditableInteriorChangedPixels':outside,'sourceSize':[6144,6144]});print('visual delivery and exterior pixels verified')
def install():
    for name in ['verification.json','walking-verification.json','navigation.json']:assert read(REPORT/name)['status']=='pass'
    verify();assert not (ART/'registration.json').exists(),'Already installed'
    for name in ['scene.json','app.js','grid.js','index.html','style.css']:assert sha(TARGET/name)==sha(ART/'before/public'/name),'Concurrent editor change: '+name
    assert sha(EDITOR/'start-editor.ps1')==sha(ART/'before/start-editor.ps1')
    shutil.copytree(PUB,TARGET,dirs_exist_ok=True)
    launcher=(ART/'before/start-editor.ps1').read_text(encoding='utf-8-sig').replace("'town-editor-harmonious-layout-20261113'","'"+REV+"'");(EDITOR/'start-editor.ps1').write_text(launcher,encoding='utf-8-sig')
    prev=read(ART/'before/registration.json');registration={'version':REV,'url':'http://127.0.0.1:18768/','backend':'http://127.0.0.1:18774/','tool':str(EDITOR),'versionedScene':str(TARGET.parent),'source':str(ART),'reports':str(REPORT),'previousSource':prev,'scope':'editor-only service town, working NPC composites, two independent fenced shop yards','newGeneratedAssets':2,'reusedFenceArt':'separate existing generated timber rail','nativeTopHeroesReference':'courtyard and gate layout only','old37SceneAndCachePreserved':True,'allExistingServicesKeptRunning':True,'runtimeMapUnchanged':True,'sourceFiles':{p:sha(TARGET.parent/p) for p in ['public/scene.json','public/app.js','public/grid.js','public/index.html','public/style.css','server.py']},'launcherSha256':sha(EDITOR/'start-editor.ps1'),'backendSha256':sha(ROOT/'tools/town-harmony-server.py')}
    for p in [ART/'registration.json',EDITOR/'registration.json',TARGET.parent/'registration.json']:save(p,registration)
    verify(TARGET)
def installed():
    if read(TARGET/'scene.json').get('sourceRevision') in ['town-plot-building-style-20261113','town-building-axis-fix-20261113']:
        spec=importlib.util.spec_from_file_location('town_plot',ROOT/'tools/town-plot-building-style.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);m.installed();return
    if read(TARGET/'scene.json').get('presentationRevision')=='town-no-lamps-rightdown-20261113':
        spec=importlib.util.spec_from_file_location('town_rightdown',ROOT/'tools/town-no-lamps-rightdown.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);m.installed();return
    verify(TARGET)
def finalize():
    for name in ['verification.json','walking-verification.json','installed-browser-verification.json']:assert read(REPORT/name)['status']=='pass'
    verify(TARGET);registration=read(ART/'registration.json');receipts=read(ART/'asset-receipts.json')
    raw_outputs={'blacksmith-working-u':'exec-7ad9fce4-af35-48a3-8483-50b7781e83fe.png','weapon-seller-counter-u':'exec-ab92bd86-aa04-4ab1-9828-c8d523f75914.png'};generation=[]
    for key,file in raw_outputs.items():
        original=Path('D:/Codex/Home/generated_images/01a1d036-1dc7-7730-904e-1d4e39af70d1')/file;assert sha(original)==sha(ART/'creation'/(key+'.png'));generation.append({'key':key,'route':'builtin-imagegen','originalOutput':str(original),'archivedRaw':str(ART/'creation'/(key+'.png')),'rawSha256':sha(original),'model':'not-returned-by-host-tool','estimateUsd':None,'nativeAlpha':True,'externalApiOrCliFallback':False})
    save(ART/'creation/receipts.json',generation);save(ART/'before-file-sha256.json',{str(p.relative_to(ART/'before')):sha(p) for p in (ART/'before').rglob('*') if p.is_file()})
    for name in ['user-design.png','user-grid.png']:
        source=ROOT/'art-source/maps/town-editor-harmonious-layout-20261113/references'/name
        if source.exists() and not (ART/'references'/name).exists():shutil.copyfile(source,ART/'references'/name)
    save(ART/'source-manifest.json',{'revision':REV,'previousSource':registration['previousSource'],'generation':generation,'assetReceipts':receipts,'scope':'editor-only; no runtime game installation','sourceUserLayoutPreserved':True,'latestUserScopeOverridesOtherPlacementRetention':True,'fenceSource':'Existing generated timber rails; Top Heroes native ranch used as arrangement reference, not falsely claimed as copied fence pixels','stableOriginalServiceIds':['strengthen','bloodstone','membership','recycle'],'newShopRoles':[{'id':'weapon-seller-npc','functionId':'shop','category':'weapon'},{'id':'tailor-visitor','functionId':'shop','category':'armor'},{'id':'gemshop-npc','functionId':'shop','category':'accessory'}]})
    source=ART/'source';source.mkdir(exist_ok=True)
    for name in ['town-service-districts.py','town-service-districts-test.cjs','town-service-walk-test.cjs','town-harmony-server.py']:shutil.copyfile(ROOT/'tools'/name,source/name)
    shutil.copyfile(OUT/'navigation-source.py',source/'navigation-source.py')
    doctor=read(ART/'doctor.json');environment_warnings=[q for q in doctor['checks'] if q['status'] in ['WARN','FAIL']]
    save(REPORT/'qa-history.json',{'resolvedStagingIssues':['Fence part numpy boolean converted to JSON boolean','Fence draw order split per rail, matching exported resolved depths','Clothing/accessory/VIP NPCs moved forward after an occlusion check','Recycling merchant moved off a water cell; final approach distance .05 tile','Visibility denominator changed from alpha>8 to all alpha>0; final fractions equal1'],'actualRadiusIslands':0,'paddedPreviewOnlyExcludedSamples':read(REPORT/'navigation.json')['previewOnlyExcludedBoundarySamples'],'environmentWarnings':environment_warnings,'noFormalBrowserOrUserSavesTouched':True})
    warnings='\n'.join('- '+q['status']+' '+q['id']+': '+q['detail']+'; '+q.get('remedy','') for q in environment_warnings)
    doc=f'''# 服务城镇与独立商店小院

版本 `{REV}`，刷新 http://127.0.0.1:18768/ 即可查看。上方武器店、武器商人和强化铁匠同朝 V+（左下、与用户红线标示 U 边在地面上正交）。强化铁匠＋桶座铁砧、武器商人＋武器柜台分别由内置 imagegen 生成一张静态工作贴片，人物高度目标110源像素，完整组合在2×2菱形内居中；店铺仍独立。未经CLI/API备用路径。

左侧服装店与饰品店分别由独立低木栅围院，店主站院内，朝主路开1.5格门口。每圈篱笆独立逐格移动或翻面；逐段绘制前后遮挡，JSON也导出每段最终深度。参考本地Top Heroes牧场的独立围院和留门洞结构，木栅贴片复用现有生成素材，未冒称原版木栅PNG。屋、店主与篱笆均独立。

仅保留7服务NPC、6对应小屋、传送石与血石祭台、2圈篱笆，共17可动项；9树、11小花、4石头、8路灯以及20原城墙。删除当前场景中的酒馆、市集、货车、桌椅、独立武器架/铁砧/工作台、花箱、彩旗和闲逛人物。原PNG文件及原37物件场景完整归档，没有删除历史素材。

路灯按主路四个方向成对排布，最近灯座距主路中心线166.93源像素，全部灯座在道路外侧。原道路材质、池塘底图、20墙PNG与摆放保持。按实际角色半径.54世界单位，25607可通行采样全部连通。预览另加9源像素安全余量后，两个院内角落共6边界采样排除，24988采样可达；实际半径没有孤岛。7服务、两院门、传送石和池畔共11路线，三尺寸每组4165步身体碰撞检查通过，包含30条实体栏杆。

独立Chrome1440/390/320编辑验证：17项与7服务、人物和工作道具一起移动/房屋独立、篱笆翻面、允许重叠、保存重载和JSON往返通过，7位NPC像素可见率均1.0。44实例+12反向Canvas全alpha检查，最小入格边距.07114543格、最大中心采样误差.001883664格，无越界。已安装1280/390/320三尺寸加载、3新PNG HTTP SHA与CORS只读校验通过，error0。源6144²前后城内可摆范围外RGBA差0。

原37物件布局、浏览器缓存键和保存目录由“上版布局”保留；本版使用独立命名空间，既有布局可导入服务物件，已移除的布景留在原文件。用户上传JSON和原PNG不覆盖。18768/18774服务原位沿用、未停止或重启，启动脚本兼容当前版。未操作用户正式浏览器或向用户布局目录写测试数据。

本次为编辑器版本：新商店角色与分类写入场景/导出服务数据；未接入正式游戏售卖逻辑，未覆盖正式mengzhong地图、存档或经济。未执行Creator构建或游戏回归；未测试实体手机。可行走预览 http://127.0.0.1:18768/preview/ 对应本次初始布局，后续编辑不会自动重建碰撞。

交付：[总览](../../outputs/{REV}/town-overview.jpg)、[可导入JSON](../../outputs/{REV}/service-layout.json)、[前后对照](../reports/{REV}/before-after.jpg)、[武器区近景](../reports/{REV}/smith-building-closeup.png)、[服装小院](../reports/{REV}/tailor-yard-closeup.png)、[饰品小院](../reports/{REV}/accessory-yard-closeup.png)。

内置生成原稿、[提示词](../art-source/maps/{REV}/creation/prompts.json)和[生成收据](../art-source/maps/{REV}/creation/receipts.json)已归档。最终独立透明PNG：[工作铁匠](../tools/town-map-editor/versions/town-editor-reference-axis-20261113/public/assets/{REV}/blacksmith-working-u.png)、[武器商人](../tools/town-map-editor/versions/town-editor-reference-axis-20261113/public/assets/{REV}/weapon-seller-counter-u.png)。before及SHA清单不可覆盖，来源继承上版。tools/town-service-districts.py installed可核对；旧axis、footprint、harmony与overlap的当前核对转发本版。

环境就绪检查文件 art-source/maps/{REV}/doctor.json 保留：
{warnings}

该环境检查另外列出可选SVG/视频/API路线缺项，完整原始条目见doctor.json；本轮使用已就绪内置imagegen和C:/Python311/python.exe，未调用这些可选路径。最终素材/浏览器/导航检查的通过证据分别列于reports/{REV}/。
'''
    (ROOT/'docs'/f'{REV}.md').write_text(doc,encoding='utf8')
    note=f'Project 城镇编辑器最新为 `{REV}`：用户最新收窄为只留服务NPC及对应小屋、树/池塘/路灯/石/小花，并允许左侧服装与饰品两座独立篱笆院；武器与强化移上部，店与两NPC均朝红线对应V+。17可动项=6屋+7服务NPC+传送石/血石祭台+2木栅院；9树11花4石8成对路灯，20墙及PNG/土路/池塘底图保持，城外RGBA差0。内置imagegen生成强化铁匠+桶座铁砧、武器商人+柜台各一张静态组合PNG（人体目标110、完整2×2居中），与房屋独立；禁止再拆成无联系的人物与工具。篱笆借鉴本地Top Heroes牧场围院/门洞，现有生成木栅逐段前后绘制并导出depth，不能冒称复用了原版木栅像素。左两NPC在院内、门1.5格可走；移除酒馆/市集/货车/桌椅/独立工具架/花箱/彩旗/闲逛NPC。重叠允许继续保留。原18768/18774无需重启，新版独立缓存保存，37物件原场景和缓存从上版入口保留，用户原JSON/原稿/提示词/收据/before不可覆盖。独立Chrome1440/390/320整格/12翻面/重叠/保存重载/新旧导入与可见率检查通过，44实例+12反向alpha越界0、边距.07114543格；实际半径.54的25607采样全连通，11路线每尺寸4165步（含30实栏）通过。预览额外9px余量排除6边界点单列，不混称原生游戏碰撞。已安装1280/390/320/3PNG HTTP SHA/CORS只读校验通过error0。新商店functionId/shopCategory仅场景/导出服务数据，未接入正式售卖经济；正式地图和存档未改，未构建Creator/测实体手机/操作用户浏览器。源/docs/reports/outputs同名，tools/town-service-districts.py installed复核，旧installed转当前。后续勿恢复杂物、闲逛NPC、占地拒绝或把本草稿直接覆盖正式地图。\n\n'
    agents=ROOT.parent/'AGENTS.md';latest=agents.read_text(encoding='utf-8-sig')
    if not latest.startswith(f'Project 城镇编辑器最新为 `{REV}`'):agents.write_text(note+latest,encoding='utf-8-sig')
    print('archived sources, prompts, delivery and current project instructions')
if __name__=='__main__':globals()[sys.argv[1]]()
