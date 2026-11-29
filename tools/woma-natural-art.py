from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import argparse,hashlib,json,shutil
from PIL import Image,ImageDraw,ImageFont
R=Path(__file__).resolve().parents[1];REV='woma-forest-natural-integration-20261114';A=R/'art-source/maps'/REV;Q=R/'reports'/REV;O=R.parent/'outputs'/REV
OLD=R/'art-source/maps/zuma-individual-hd-tiles-20261113'
read=lambda p:json.loads(Path(p).read_text('utf8'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,d):Path(p).write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')
def prepare():
 assert not A.exists(),'Immutable before already exists'
 for p in [A/'before',A/'generated',A/'references',A/'prompts',A/'individual',Q,O]:p.mkdir(parents=True,exist_ok=True)
 rels=['assets/resources/data/maps/woma-forest-temple.json','assets/resources/data/map-catalog.json','art-source/maps/woma-forest-temple-active.json','art-source/maps/woma-concept-active.json','art-source/maps/map-catalog-active.json','assets/resources/data/maps/woma-temple.json','assets/resources/data/maps/mengzhong.json','assets/resources/data/mengzhong-world-map.json','art-source/maps/zuma-temple-active.json','art-source/maps/woma-temple-active.json','tools/zuma-individual-hd.py','tools/woma-forest-navigation.cjs','tools/woma-forest-browser.cjs','tools/woma-forest-build.ps1']
 for rel in rels:
  dest=A/'before'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(R/rel,dest)
 files=[p for p in (R/'assets').rglob('*') if p.is_file()]
 with ThreadPoolExecutor(max_workers=8) as pool:write(Q/'assets-before.json',dict(pool.map(lambda p:(p.relative_to(R).as_posix(),sha(p)),files)))
 for name in ['approved-layout.png','layout-reference.json','placements.json','individual-assets.json','visible-base-footprints.json','soil-layout-mask.png','water-outline-vectors.json']:
  shutil.copy2(OLD/name,A/'references'/name)
 user=Path('C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-c027a381-d344-4ed5-841a-284b30a2bfbb.png');shutil.copy2(user,A/'references/user-wall-cut.png')
 # Local Top Heroes is studied only; no original game pixels become runtime art.
 native=R.parent/'Top-Heroes-Original/resources/textures';common=next(native.glob('Common.spriteatlas*'))
 prefixes=['Dec_Tree_2_','Dec_Tree_3_','stone_1_','stone_2_','Dec_Stone_3_','Tile_Grass_1_','Tile_Road_12_','Tile_Water_2_','Tile_Water_3_','Tile_Water_5_','Dec_Grass_3_','Dec_Grass_7_']
 rows=[];sheet=Image.new('RGB',(1200,900),'#687b43');font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',17)
 for i,prefix in enumerate(prefixes):
  p=next(common.glob(prefix+'*.png'));im=Image.open(p).convert('RGBA');im.thumbnail((270,245));x=i%4*300+(300-im.width)//2;y=i//4*300+35
  sheet.paste(im,(x,y),im);ImageDraw.Draw(sheet).text((i%4*300+8,i//4*300+8),prefix.rstrip('_'),font=font,fill='white')
  rows.append({'source':str(p),'sha256':sha(p),'purpose':'reference study only'})
 sheet.save(A/'references/topheroes-native-study.jpg',quality=96);write(A/'references/topheroes-sources.json',rows)
 shutil.copy2(OLD/'generated/grass-muted.png',A/'references/current-grass.png')
 style='Use case: stylized-concept. ONE original high-resolution 2D game environment asset, not an atlas. Match the local Top Heroes reference sheet camera and coherent soft low-poly painted shape language: simple substantial volumes, restrained sage/olive foliage, warm grey-green masonry, soft bevels, upper-left daylight. Integrate with the supplied muted green grass. Native clean anti-aliased edges, legible material planes, no photographic texture, no fine noisy scratches, no pixel art, no checkerboard, text or UI. Complete object with generous clear transparent padding; no clipping at any image edge. '
 jobs={
 'wall-up':style+'ONE SHORT ancient ruined wall module, three chunky stone courses high and only three full blocks long. Ground axis rises to the RIGHT with slope -0.61147; verticals stay upright. Expose the top and near side plus both end caps in elevated orthographic projection. Both ends are deliberately stepped broken terminations with irregular full stones tapering down into 1 or 2 small loose stones, NEVER a vertical rectangular slice. Natural rounded chipped stones and sparse deep olive moss at joints. No pillars, grass platform, ground plane or cast shadow. Designed to join whole modules with a little overlap. Transparent background.',
 'wall-down':style+'ONE SHORT ancient ruined wall module, three chunky stone courses high and only three full blocks long. Ground axis descends to the RIGHT with slope +0.61147; verticals stay upright. Same size, camera, stone and light as wall-up. Both complete end caps remain visible and are naturally stepped broken terminations with 1 or 2 small loose stones. NEVER a flat rectangular crop. No pillars, grass platform, ground plane or cast shadow. Transparent background.',
 'wall-curve':style+'ONE low C-shaped curved ruined wall, matching the complete silhouette of the secondary reference. Three squat chunky courses high, grey-green bevelled stone blocks, both ends stepped down into loose full stones. The curve occupies roughly a quarter-circle in the ground plane; camera is the same elevated orthographic view. Stone blocks visually the same size as the short straight modules, not giant cubic stones. No ground platform, columns, vegetation or cut-off edges. Transparent background.',
 'tree-a':style+'ONE mature broadleaf tree. Rounded asymmetrical crown made of 6 to 9 broad faceted sage/olive masses and a thick short tapered brown trunk with modest roots. Crown about 75 percent of total height. Simplified lush crown, soft bevel lighting, dense middle, no individual pointed leaf rendering or broccoli beads in a perfect grid. No attached grass, soil platform, stones or cast shadow. True transparent background.',
 'tree-b':style+'ONE younger broadleaf tree from exactly the same family as the supplied mature tree reference: 5 to 7 broad soft faceted sage-green canopy masses, irregular branching silhouette and short brown trunk. Do not render pointed individual leaves. Crown about 75 percent height, slight left/right asymmetry distinct from tree-a. No grass, soil, platform or shadow. True transparent background.',
 'rock-large':style+'ONE irregular cluster of three squat rounded weathered boulders, one larger back stone and two smaller connected front stones. Soft bevels and broad warm grey-green planes, small moss patches where stones touch, low grounded silhouette with a broad stable bottom. No tall cubic pedestal, perfect square base, grass, ground, extra plants or cast shadow. Transparent background.',
 'rock-small':style+'ONE low irregular single grey-green field stone with a second tiny side fragment, rounded worn edges, broad simplified faceted planes, restrained moss near the foot. Broad stable low footprint, not a tall rectangular cube. Same material and light as the large rock cluster. No ground, grass platform, background or cast shadow. Transparent background.',
 'pond-west':style+'ONE complete irregular small forest pond, wider than tall. Follow the secondary reference silhouette and grass colour closely. Deep muted teal centre, naturally darker bank contact, broad shallow water ring revealing an earthy olive bed, thin irregular damp-earth lip, torn grassy verge with small grass tongues overlapping water and 3 modest water-lily leaves. Outer bank fades naturally through sparse blades into genuine transparency, never a hard oval or rectangle. No rocks, trees, buildings or ground island. Flat ground viewed from the same elevated orthographic game camera; no perspective horizon. The whole pond and its shoreline are one continuous complete asset.',
 'pond-east':style+'ONE complete irregular forest pond, slightly taller than wide, with a narrow indented northern neck and a wider rounded southern basin like the secondary silhouette. Deep muted teal centre, dark bank contact, visible shallow teal/olive water shelf, damp earthy bank and ragged grass edges merging into genuine transparency. A tiny restrained lily cluster near one side. Match the supplied grass colour. No rocks, trees, buildings, cut edges or rectangular ground island. Entire pond fits the image. Elevated orthographic ground camera.',
 'paving-patch':style+'ONE broken patch of old temple paving, roughly 4 by 3 irregular square stones aligned to ground axes +/-31.4446 degrees. About 9 to 11 complete uneven slabs, worn bevelled grey-green top faces, several gaps revealing transparency, one missing corner, small deep-olive moss in cracks and sparse short grass between a few stones. Irregular soft outline, some stones offset or chipped. No rectangular base under the stones, no continuous solid plate, no wall or cast shadow. Ground-aligned low thickness and true transparent gaps.',
 'pillar':style+'ONE simple ancient grey-green square stone pillar, short broad foot and a chipped squat cap, three to four broad masonry courses on the shaft, gentle taper. It is about 3.5 times as tall as its base width. Camera and material match the low ruined wall modules. Restrained deep olive moss near foot and joints, no ornament, grass platform, ground plane or shadow. Complete base and cap visible. Transparent background.',
 'pillar-broken':style+'ONE broken ancient grey-green square stone pillar stump, same base and material as the intact pillar but half height, uneven top with a missing upper corner and two small intact rubble fragments touching the base. Broad bevelled masonry, restrained olive moss. No ground plane, rectangular platform, grass or cast shadow. Complete true transparent cutout.',
 'grass-tuft':style+'ONE small sparse patch of short forest grass and 3 clover leaves, low broad organic footprint, muted olive/sage green exactly compatible with the supplied grass. Blade groups at varied heights, no bright yellow highlight or white outline. The lower perimeter dissolves into separate blades and native transparency, no soil island, no disc, no shadow. Ground-level map dressing only.',
 'contact-shadow':'Use case: stylized-concept. ONE reusable low-opacity contact shadow decal for an elevated orthographic 2D game. A broad flat irregular soft oval of neutral dark green-black, translucent centre around 30 percent alpha, feathered edges fading to alpha zero, width about 3 times height. Slightly denser at the middle. This is shadow only, no object, no ground, no highlights, no grey/white/checkerboard background, no border. Actual transparent PNG with ample transparent margin.'}
 plan=[]
 for key,prompt in jobs.items():
  (A/'prompts'/(key+'.txt')).write_text(prompt+'\n','utf8')
  refs=[str(A/'references/topheroes-native-study.jpg'),str(A/'references/current-grass.png')]
  if key=='wall-curve':refs.append(str(OLD/'generated/wall-curve.png'))
  if key.startswith('pond-'):
   box=(190,305,400,460) if key.endswith('west') else (865,550,1050,760)
   Image.open(OLD/'approved-layout.png').crop(box).resize((840,620) if key.endswith('west') else (740,840)).save(A/'references'/(key+'-shape.png'))
   refs.append(str(A/'references'/(key+'-shape.png')))
  plan.append({'id':key,'transparent':True,'prompt':str(A/'prompts'/(key+'.txt')),'references':refs,'status':'planned'})
 write(A/'asset-plan.json',plan);write(A/'generation-ledger.json',[])
 write(A/'design-contract.json',{'revision':REV,'name':'沃玛寺庙','runtimeMapId':'womaForestTemple','world':[144,144],'source':[9216,9216],'pixelsPerWorld':64,'actorRadius':.54,
   'mode':'scene_mode','route':'host_image; no API/CLI fallback','preserve':['three ruins, two ponds, loop paths, existing map identity','all other maps, town, world map, UI, economics and storage'],
   'fixes':['whole stepped wall ends, no rectangular stone cuts','complete shore transitions','coherent tree/stone/pillar material and light','contact shadows and restrained clustered grass','broken paving instead of repetitive perfect slabs'],
   'inspection':'all placements, all wall ends/joins and roots; contiguous gameplay viewport sweep plus temple/pond closeups; navigation and existing save checks'})
 print(json.dumps({'prepared':REV,'assetJobs':len(plan),'nativeStudy':str(A/'references/topheroes-native-study.jpg')}))
def archive(ident,source):
 plan=read(A/'asset-plan.json');e=next(e for e in plan if e['id']==ident);dest=A/'generated'/(ident+'.png')
 if dest.exists():assert sha(dest)==sha(source),'Never overwrite an archived original'
 else:shutil.copyfile(source,dest)
 im=Image.open(dest).convert('RGBA');lo,hi=im.getchannel('A').getextrema();shadow=ident.startswith('contact-shadow');assert min(im.size)>=(512 if shadow else 768) and lo==0 and hi>(0 if shadow else 239),(im.size,lo,hi)
 row={'id':ident,'route':'host_image','status':'success','source':source,'archive':str(dest),'sha256':sha(dest),'size':list(im.size),'promptSHA256':sha(e['prompt']),'referenceSHA256':{p:sha(p) for p in e['references']},'model':None,'estimateUsd':None}
 ledger=read(A/'generation-ledger.json');ledger.append(row);write(A/'generation-ledger.json',ledger);e['status']='generated';write(A/'asset-plan.json',plan);print(json.dumps(row))
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('action',choices=['prepare','archive']);p.add_argument('args',nargs='*');a=p.parse_args();prepare() if a.action=='prepare' else archive(*a.args)
