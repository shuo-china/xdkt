"""Prepare explicitly labelled visual inputs; does not produce runtime artwork."""
from pathlib import Path
from PIL import Image, ImageDraw
import argparse,json
p=argparse.ArgumentParser();p.add_argument('id');p.add_argument('appr',type=int);p.add_argument('--direction',type=int,required=True);a=p.parse_args()
root=Path(__file__).resolve().parents[1];report=root/'reports/monster-frame-migration-20261110';out=report/(a.id+'-move-v2');out.mkdir(exist_ok=True)
gallery=Path('E:/game/传奇图鉴/07_怪物');meta=json.loads(next((gallery/'怪物形象'/('appr-'+str(a.appr))).glob('*.json')).read_text(encoding='utf-8-sig'));walk=next(x for x in meta['actions'] if x['key']=='Walk');start=walk['start']+a.direction*walk['direction_stride'];raw=gallery/'原始图像'/meta['library']/'frames'
refs=[Image.open(raw/f'{start+i:06d}.png').convert('RGBA') for i in range(6)];scale=min(3,280/max(max(im.size) for im in refs));contact=Image.new('RGB',(900,600),'#333333');draw=ImageDraw.Draw(contact)
idle=Image.open(report/'staged'/a.id/'frames/idle_00.png').convert('RGBA');base=Image.new('RGBA',(idle.width*3,idle.height*2))
for i,im in enumerate(refs):
 im=im.resize((round(im.width*scale),round(im.height*scale)),Image.Resampling.NEAREST);contact.paste(im,(i%3*300+(300-im.width)//2,i//3*300+(300-im.height)//2),im);draw.text((i%3*300+5,i//3*300+280),f'Original phase {i} / {start+i}',fill='white');base.paste(idle,(i%3*idle.width,i//3*idle.height))
contact.save(out/'original-move.png');base.save(out/'identity-six-cells.png');proof={'id':a.id,'appr':a.appr,'library':meta['library'],'direction':a.direction,'indices':list(range(start,start+6)),'idleReference':str(report/'staged'/a.id/'frames/idle_00.png')};(out/'reference-evidence.json').write_text(json.dumps(proof,indent=2),encoding='utf-8');print(json.dumps(proof))
