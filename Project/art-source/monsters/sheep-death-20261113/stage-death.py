from pathlib import Path
import argparse,json,re,math,hashlib,copy,shutil
from PIL import Image
P=Path('E:/game/Project'); O=Path('E:/game/outputs/sheep-death-20261113'); R=P/'assets/resources/spine/sheep-frames'; BASE='SheepFrames'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
read=lambda p:json.loads(p.read_text('utf-8-sig'))
def save(p,d):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--mode',choices=['compatible','d2'],default='compatible');args=ap.parse_args();out=O/('staged-'+args.mode);out.mkdir(exist_ok=True)
 sk=read(R/(BASE+'Pixels.json'));oldsk=copy.deepcopy(sk);oldatlas=Image.open(R/(BASE+'.png')).convert('RGBA');txt=(R/(BASE+'Pixels.atlas')).read_text();tiles={};oldtiles={}
 for m in re.finditer(r'(?m)^([a-z]+_\d+)\n  rotate: false\n  xy: (\d+), (\d+)\n  size: (\d+), (\d+)',txt):
  name,x,y,w,h=m.groups();x,y,w,h=map(int,[x,y,w,h]);oldtiles[name]=oldatlas.crop((x,y,x+w,y+h))
  if not name.startswith('die_'):tiles[name]=oldtiles[name]
 at=sk['skins'][0]['attachments']['frame'];oldAt=copy.deepcopy(at);atkeys=list(at)
 for n in atkeys:
  if n.startswith('die_'):del at[n]
 ratio=188/177.5 if args.mode=='d2' else 1
 if ratio!=1:
  for a in at.values():
   for k in ('x','y','width','height'):
    if k in a:a[k]*=ratio
  for k in ('width','height'):sk['skeleton'][k]*=ratio
 worldheight=177.5*ratio; geom=worldheight/94
 sheet=Image.open(O/'transparent.png').convert('RGBA'); cuts=[]
 for i in range(8):
  box=(round(i%4*sheet.width/4),round(i//4*sheet.height/2),round((i%4+1)*sheet.width/4),round((i//4+1)*sheet.height/2));c=sheet.crop(box);a=c.getchannel('A');a=a.point(lambda v:v if v>32 else 0);c.putalpha(a);bbox=c.getbbox();c=c.crop(bbox);cuts.append((c,bbox))
 factor=94/cuts[0][0].height;report=[]; timeline=[]
 for i,(c,bbox) in enumerate(cuts):
  c=c.resize((round(c.width*factor),round(c.height*factor)),Image.Resampling.LANCZOS)
  # Keep one common scale; crop/ground registration only, no per-frame height normalization.
  c.save(out/f'die_{i:02}.png');tile=Image.new('RGBA',(c.width+4,c.height+4));tile.alpha_composite(c,(2,2));name=f'die_{i:02}';tiles[name]=tile
  at[name]={'type':'region','path':name,'x':oldAt['idle_00']['x']*ratio,'y':c.height*geom/2,'width':tile.width*geom,'height':tile.height*geom}
  timeline.append({'time':round(i*.14,6),'name':name});report.append({'name':name,'sourceCrop':bbox,'pixelSize':list(c.size),'worldBodyHeight':c.height*geom})
 timeline.append({'time':1.12,'name':'die_07'});sk['animations']['die']={'slots':{'frame':{'attachment':timeline}}}
 candidates=[]
 for width in (512,1024,2048):
  if any(im.width>width for im in tiles.values()):continue
  x=y=h=0;pos={}
  for n,im in sorted(tiles.items(),key=lambda z:(-z[1].height,-z[1].width,z[0])):
   if x+im.width>width:y+=h;x=0;h=0
   pos[n]=(x,y);x+=im.width;h=max(h,im.height)
  height=1<<(y+h-1).bit_length();candidates.append((width*height,width,height,pos))
 _,w,h,pos=min(candidates,key=lambda v:v[:3]);atlas=Image.new('RGBA',(w,h));lines=['',BASE+'.png',f'size: {w},{h}','format: RGBA8888','filter: Linear,Linear','repeat: none']
 for n,im in tiles.items():
  x,y=pos[n];atlas.alpha_composite(im,(x,y));lines += [n,'  rotate: false',f'  xy: {x}, {y}',f'  size: {im.width}, {im.height}',f'  orig: {im.width}, {im.height}','  offset: 0, 0','  index: -1']
 atlas.save(out/(BASE+'.png'));(out/(BASE+'Pixels.atlas')).write_text('\n'.join(lines)+'\n');save(out/(BASE+'Pixels.json'),sk)
 assert len(report)==8 and all(k!='hurt' for k in sk['animations'])
 for n,tile in tiles.items():
  if n.startswith('die_'):continue
  assert tile.tobytes()==oldtiles[n].tobytes()
  if args.mode=='compatible':assert at[n]==oldAt[n]
 for n in ['idle','move','attack']:assert sk['animations'][n]==oldsk['animations'][n]
 save(out/'report.json',{'mode':args.mode,'installed':False,'frames':report,'uniformSourceScale':factor,'referenceBodyHeight':47,'targetResourceStandingHeight':94,'worldHeight':worldheight,'pixelToWorld':geom,'worldRatioAllActions':ratio,'nonDeathPixelProof':'all old regions byte-identical','nonDeathTimelineProof':'idle/move/attack unchanged','noHurt':True,'facing':'right facing, preserved from approved mother and old runtime','alphaFloor':32,'duration':1.12,'finalHold':'die_07','sourceHashes':{p.name:sha(p) for p in [R/(BASE+'.png'),R/(BASE+'Pixels.atlas'),R/(BASE+'Pixels.json')]}})
 print(out)
if __name__=='__main__':main()
