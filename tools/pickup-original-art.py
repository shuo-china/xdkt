"""Copy original UI resources without raster edits; persist provenance and source curves."""
from pathlib import Path
import json, shutil, hashlib, uuid
from PIL import Image

root=Path(__file__).resolve().parents[1]
original=root.parent/'Lets-Go-Legends-Original'
source=root/'art-source/ui/pickup-original-reference-20261102'
source.mkdir(parents=True,exist_ok=True)
runtime=root/'assets/resources/art/pickup-original'
runtime.mkdir(exist_ok=True)
paths={
 'background.png':'resources/textures/local_atlas_assets_assets_02_content_local_atlas_atlas_ui_ma_9beac342d419/UI_Main_white_rect_round_-3269885984356012250.png',
 'gold.png':'resources/textures/local_atlas_assets_assets_02_content_local_atlas_atlas_ui_co_4d004a978c09/UI_Icon_Currency_Coin_3478976132497754467.png',
 'experience.png':'resources/textures/local_atlas_assets_assets_02_content_local_atlas_atlas_ui_co_4d004a978c09/UI_Icon_Currency_Exp_5378858931810703572.png',
 'sword.png':'resources/textures/__data_94d34adebbf8/UI_Icon_Equipment_1_Sword_5395860383411763469.png',
 'font.ttf':'resources/fonts/local_font_assets_all_54478b3c86c7/Font_Common_Hakgyoansim Allimjang TTF B_4630420659962035073.ttf'}
receipts=[]
for name,relative in paths.items():
 p=original/relative
 shutil.copyfile(p,source/name);shutil.copyfile(p,runtime/name)
 receipts.append({'original':str(p),'master':(source/name).relative_to(root).as_posix(),'runtime':(runtime/name).relative_to(root).as_posix(),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
 meta_path=runtime/(name+'.meta')
 if name.endswith('.png') and not meta_path.exists():
  meta=json.loads((root/'assets/resources/art/top-hud.png.meta').read_text(encoding='utf-8'));old=meta['uuid'];new=str(uuid.uuid4())
  meta=json.loads(json.dumps(meta).replace(old,new).replace('top-hud',name[:-4]));w,h=Image.open(p).size
  user=meta['subMetas']['f9941']['userData'];user.update(width=w,height=h,rawWidth=w,rawHeight=h);user.pop('vertices',None)
  meta_path.write_text(json.dumps(meta,indent=2),encoding='utf-8')
ui=original/'resources/structures/local_ui_assets_assets_02_content_local_ui_display_alarmdrop_600faf8ee836/objects.json'
anim=original/'resources/structures/local_ui_files_assets_all_e8c20d862492/objects.json'
clips=[o for o in json.loads(anim.read_text(encoding='utf-8')) if o['object_id'] in [3583361293962470158,5616901012459126786]]
(source/'prefab.json').write_bytes(ui.read_bytes())
(source/'animation.json').write_text(json.dumps(clips,ensure_ascii=False,indent=2),encoding='utf-8')
record={'version':'pickup-original-reference-20261102','purpose':'Original-resource reference preview requested by user, separate from Top Heroes skin','imageGenerationCalls':0,'receipts':receipts,
 'originalPrefab':str(ui),'originalAnimation':str(anim),
 'originalLayout':{'referenceWidth':1080,'anchor':'top center','position':[-540,-633],'container':[300,495],'slot':[220,60],'spacing':15,'item':[80,80],
 'background':[109.42999267578125,0,238.86000061035156,70],'backgroundColor':[0,0,0,100],'icon':[40,0,61,61],
 'text':[86.19999694824219,0,136.61000061035156,61],'textColor':[248,255,0],'fontSize':35,'scales':[.9,.85,.8,.75,.7]},
 'animation':'Original streamed cubic coefficients, 1.25 second ActiveOff; one queue entry per reference 60Hz frame',
 'limitations':['Unity TMP SDF material is rendered using its original TTF in Cocos; no claim of cross-engine pixel identity',
 'Original sword icon is the original base sword, not Project wood sword','Preview sample amounts only; no reward settlement']}
(source/'source.json').write_text(json.dumps(record,ensure_ascii=False,indent=2),encoding='utf-8')
print('Copied 4 original sprites and original TTF; source bytes and curves retained.')
