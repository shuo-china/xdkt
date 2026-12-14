from pathlib import Path
import json,shutil
R=Path(__file__).resolve().parents[1]/'art-source/maps/zuma-individual-hd-tiles-20261113'
plan=json.loads((R/'asset-plan.json').read_text('utf8'))
items={
 'tree-cloud':('tree-a','object',True,'Generate ONE high resolution game tree using the right-hand reference tree as the strict SHAPE, palette, camera and crown proportions. Preserve its 7 to 9 large rounded, soft faceted cloud-like canopy lobes: one wide top dome, three medium side domes and three lower domes. Large simple rounded olive/sage masses, NOT numerous individually articulated pointed leaves, NOT dozens of tiers, NOT realistic leafy branches. Keep the crown two thirds of total height and the thick brown trunk one third, viewed from the same elevated orthographic camera. Preserve the reference muted dark sage blue-green shadows and olive highlights. Native crisp painted form transitions and subtle texture, no blur or pixels. One single isolated tree only, no grass, stones, ground, platform, cast shadow or white halo. Transparent background with clean alpha and 5 percent clear margin. This is a game sprite, not a map or an atlas.'),
 'grass-muted':('grass','texture',False,'Generate ONE seamless grass ground material tile for the exact muted forest map shown on the left. Match the left map grassy clearings dark muted olive/sage green palette; avoid the brown-yellow dominance of the right crop. Overall midtone around RGB 95,111,64, restrained soft variation, sparse tiny short grass flecks. Flat overhead surface, no horizon, objects, trees, stones, roads, flowers, large tufts or lighting gradient. Native high resolution smooth hand-painted game texture with crisp tiny details and unobtrusive repeating edges. Fill canvas fully, opaque. NOT pixel art, no blurry enlargement, no text or atlas.')}
for ident,(ref,kind,alpha,prompt) in items.items():
 if any(e['id']==ident for e in plan):continue
 reference=R/'references'/(ident+'.jpg');shutil.copyfile(R/'references'/(ref+'.jpg'),reference)
 target=R/'prompts'/(ident+'.txt');target.write_text(prompt+'\n','utf8')
 plan.append({'id':ident,'kind':kind,'transparent':alpha,'reference':str(reference),'prompt':str(target),'status':'planned'})
(R/'asset-plan.json').write_text(json.dumps(plan,ensure_ascii=False,indent=2)+'\n','utf8')
