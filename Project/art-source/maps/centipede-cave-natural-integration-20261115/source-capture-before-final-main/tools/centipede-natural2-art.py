from pathlib import Path
import json,hashlib,shutil,sys
from PIL import Image,ImageDraw,ImageFont
R=Path(__file__).resolve().parents[1];REV='centipede-cave-natural-integration-20261115';A=R/'art-source/maps'/REV;Q=R/'reports'/REV;O=R.parent/'outputs'/REV
OLD=R/'art-source/maps/centipede-cave-design-replica-20261115'
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
read=lambda p:json.loads(Path(p).read_text('utf-8-sig'))
def write(p,d):Path(p).parent.mkdir(parents=True,exist_ok=True);Path(p).write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')
def prepare():
 assert not A.exists(),'Do not overwrite a before archive'
 for d in ['before','references','generated','prompts','individual']: (A/d).mkdir(parents=True,exist_ok=True)
 Q.mkdir(exist_ok=True);O.mkdir(exist_ok=True)
 for rel in ['assets/resources/data/maps/centipede-cave.json','art-source/maps/centipede-cave-active.json','tools/centipede-replica.py','tools/centipede-replica-navigation.cjs','tools/centipede-replica-browser.cjs','tools/centipede-replica-primary.cjs','tools/centipede-replica-build.ps1']:
  p=A/'before'/rel;p.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(R/rel,p)
 write(A/'assets-before.json',{p.relative_to(R).as_posix():sha(p)for p in (R/'assets').rglob('*')if p.is_file()})
 shutil.copy2(OLD/'references/approved-design.png',A/'references/approved-design.png')
 shutil.copy2('C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-5aaaf16e-b624-428a-a4a0-7e0070bb9dd0.png',A/'references/user-arch-issue.png')
 native=R.parent/'Top-Heroes-Original/resources/textures';common=next(native.glob('Common.spriteatlas*'));area=next(native.glob('area3_1.prefab*'))
 refs=[next(area.glob(s)) for s in ['wall_1_*.png','wall_2_*.png']]+[next(common.glob(s)) for s in ['CaveStone_*.png','Dec_Stone_1_*.png','Dec_Stone_2_*.png','Dec_Stone_3_*.png','stone_1_*.png','Tile_Road_12_*.png','tile_stone_1_*.png','tile_stone_3_*.png','Tile_Water_2_*.png','Tile_Water_5_*.png']]
 sheet=Image.new('RGB',(1600,1200),'#7a6b4c');font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',18);d=ImageDraw.Draw(sheet)
 for i,p in enumerate(refs):
  im=Image.open(p).convert('RGBA');im.thumbnail((370,255));x=i%4*400+(400-im.width)//2;y=i//4*400+35;sheet.paste(im,(x,y),im);d.text((i%4*400+10,i//4*400+325),p.name.split('_-')[0][:34],font=font,fill='white')
 sheet.save(A/'references/topheroes-native-details.jpg',quality=96);write(A/'references/topheroes-art-sources.json',[{'file':str(p),'sha256':sha(p),'use':'study/reference only; no source RGB installed'}for p in refs])
 code=R.parent/'Top-Heroes-Original/code/csharp/ScriptProj'
 sources=[code/n for n in ['AbstractTileRenderer.cs','DecorateTileRenders.cs','CreateMapDecorateSystem.cs','SmallGameSceneChunkData.cs']]
 sources+=[next((R.parent/'Top-Heroes-Original/resources/structures').glob('area3_1*'))/'objects.json']
 write(A/'references/source-study.json',[{'file':str(p),'sha256':sha(p)}for p in sources if p.exists()])
 print('Prepared native art and source evidence')
def archive(key,source):
 p=A/'generated'/(key+'.png');assert not p.exists();shutil.copy2(source,p);im=Image.open(p);ledger=read(A/'generation-ledger.json') if (A/'generation-ledger.json').exists() else []
 ledger.append({'id':key,'file':'generated/'+p.name,'sha256':sha(p),'size':list(im.size),'route':'host_image','source':source,'actualPrompt':str(A/'prompts'/(key+'.txt')),'promptSHA256':sha(A/'prompts'/(key+'.txt'))});write(A/'generation-ledger.json',ledger);print(key,im.size,sha(p))
def plan():
 common='Use case: stylized-concept. ONE original production sprite for the existing high-angle orthographic 2D RPG cave. Image 1 is local Top Heroes original art study: use broad quiet painted surfaces, soft worn bevels, restrained contrast, grounded contact and simple readable silhouettes. Image 2 is the approved cave layout and ochre-brown palette; preserve cave identity and camera. Avoid the clean showroom monument appearance. Muted dusty warm brown/honey-grey, not bright golden yellow. Soft upper-left light. Complete native transparent cutout with generous clear margin, no cropping, no labels, UI, checkerboard, white halo, fog, dramatic glow or rectangular ground island. '
 jobs={
 'arcade-weathered':common+'ONE low ancient DOUBLE arch ruin, exactly TWO open rounded arch holes in a continuous wall, ground axis slopes down-right +0.61147. FULL front of all three support piers visible. Thick irregularly worn stones about 6 to 8 short courses, smaller less cubic blocks than rejected arch. Both ends step down into 3 to 5 full fallen stone fragments. Top uneven and broken, no identical square battlements. Dull dusty stone, dark small crevices, restrained weathering. Width about 1.7 times total height. Pillar feet partly settled into a narrow ragged ring of dusty chips, not on an exposed pristine flat plinth. Transparent holes, no floor slab, no moss or plants. Both arch openings passable, no rubble in their middle.',
 'wall-weathered':common+'ONE SHORT ruined cave stone wall segment of three uneven low courses, ground axis rises RIGHT at -0.61147, chunky worn but small low rectangular stones. Length only four blocks. Both ends step down into 3 full loose blocks and a few small flat stone chips, no square cut end. Narrow irregular dusty foot dissolves into transparency. Use the exact stone colour/material and block size of the arcade. No tall columns, pedestal, moss or vegetation.',
 'pillar-weathered':common+'ONE squat weathered cave ruin column: simple cylindrical shaft of 4 broad slightly uneven drums, a small chipped square cap and low broken square foot. Height about 3.4 times base width. Honey-grey dusty ochre stone matching arcade and wall. One corner of cap lost, base partly buried with 4 small natural broken fragments, restrained dark ground contact. No ornate long flute grooves or tall perfect column, no grass, platform or bright outline.',
 'paving-worn':common+'ONE very low worn ancient paving patch for a cave floor: roughly 18 small irregular partly buried ochre-grey slabs laid on ground axes +/-31.4446 degrees, several missing stones, mixed cracked and plain slabs with broad soft faces. Each stone low and thin with muted edge contrast. Dust partially covers edges, isolated thin chips fade into transparency around an irregular torn perimeter. Small native transparent gaps, no complete rectangular raised foundation, no thick chunky boulder slabs. Same muted earth tone as cave floor, subtly lighter.',
 'gravel-fine':common+'ONE sparse little ground decal of about 14 tiny chipped warm grey-brown stones and flat fragments, shallow lying pebbles, 3 loose clusters separated by transparent gaps. All pieces very low, dusty soft edges and restrained contrast. No large rock, luminous outline, soil disc or platform.',
 'ground-silt':common+'ONE irregular flat ground decal of fine dark warm-brown damp silt, tiny muted ochre pebbles and dusty dirt, used at cave rock feet and pond banks. Wide low curved smear with torn broken edges dissolving gradually into native transparent specks. Low contrast, no white or bright edge, no grass, plants, rock wall, water, hard oval or rectangular island. Mostly translucent matte brown with a few opaque tiny pebbles.',
 'rim-variant':common+'ONE short irregular underground cave wall section with deep subdued brown rock recess below a chunky low ochre cliff cap. Asymmetric partial overhang, only TWO hanging tapered stalactites, left end low and right end thicker, 3 small foot rocks. Match the approved cave rim silhouette but quieter broad shaded planes and less golden highlights. Width about 1.6 times full height. Complete irregular tapering ends. No doorway, symmetry, square platform or bright outline.',
 'contact-shadow':'Use case: stylized-concept. ONE transparent low-opacity ground contact shadow decal only, for warm-brown cave terrain. An irregular broad flattened dark neutral-brown soft oval with denser contact core and feathered uneven edges fading to alpha zero. Width 3.5 times height. Core alpha about 25 to 35 percent, no opaque solid black centre, no light grey, WHITE, yellow, blue or coloured glow. No depicted object, ground, platform, checkerboard, text or border. Genuine native transparent background.',
 'earth-calm':'Use case: stylized-concept. ONE opaque seamless square terrain texture for a Top Heroes-style high-angle 2D RPG cave: muted warm ochre-taupe dusty earth. Broad quiet softly painted matte surface, low contrast gentle irregular colour variation and only sparse tiny embedded gravel. Near-flat dusty ground, like the clear walking areas in supplied approved cave image. No large rocks, objects, cracked tiles, paving, grid, lines, road pattern, diagonal checker repetition, hard focal features, vignette, shadows or lighting gradients. Match the colour of the cave while reducing the busy yellow speckled appearance. Edge-to-edge terrain only, no scene or labels.'}
 for k,p in jobs.items():(A/'prompts'/(k+'.txt')).write_text(p,'utf8')
 write(A/'asset-plan.json',[{'id':k,'transparent':k!='earth-calm','prompt':str(A/'prompts'/(k+'.txt'))}for k in jobs]);print('Planned',len(jobs),'independent masters')
def study():
 from collections import Counter
 p=next((R.parent/'Top-Heroes-Original/resources/structures').glob('area3_1*'))/'objects.json';obj=read(p)
 stats={'file':str(p),'sha256':sha(p),'types':dict(Counter(e['type']for e in obj)),'renderers':[],'application':'Study authored transforms, sprite layering, full wall foot shapes and baked contacts. No source original pixels installed.'}
 names={e['object_id']:e['data'].get('m_Name','')for e in obj if e['type']=='GameObject'}
 for e in obj:
  if e['type']=='SpriteRenderer':
   d=e['data'];stats['renderers'].append({'gameObject':names.get(d.get('m_GameObject',{}).get('m_PathID')),'sprite':d.get('m_Sprite'),'sortingOrder':d.get('m_SortingOrder'),'castShadows':d.get('m_CastShadows')})
 write(A/'references/prefab-layout-study.json',stats);print('Studied native prefab',stats['types'],'renderers',len(stats['renderers']))
if __name__=='__main__':globals()[sys.argv[1]](*sys.argv[2:])
