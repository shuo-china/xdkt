"""Render authored Spine geometry for visual QA; never edits source art or cutouts."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import numpy as np,json,math
ROOT=Path('E:/game/outputs')
def render(meshes,texture,bounds,size=(700,600),mirror=1):
 w,h=size;scale=min((w-80)/(bounds[2]-bounds[0]),(h-90)/(bounds[3]-bounds[1]));cx=(bounds[0]+bounds[2])/2;cy=(bounds[1]+bounds[3])/2
 canvas=Image.new('RGBA',size,(24,39,34,255));src=Image.open(texture).convert('RGBA')
 for m in meshes:
  uv=np.array(m['uv']).reshape(-1,2)*np.array(src.size);points=(np.array(m['vertices']).reshape(-1,2)-[cx,cy])*[scale*mirror,-scale]+[w/2,h/2+10];layer=Image.new('RGBA',size)
  for ids in np.array(m['triangles']).reshape(-1,3):
   dst=points[ids];xy=uv[ids];left=max(0,math.floor(dst[:,0].min()));top=max(0,math.floor(dst[:,1].min()));right=min(w,math.ceil(dst[:,0].max())+1);bottom=min(h,math.ceil(dst[:,1].max())+1)
   if right<=left or bottom<=top:continue
   q=dst-[left,top];matrix=np.c_[q,np.ones(3)]
   if abs(np.linalg.det(matrix))<1e-8:continue
   coeff=np.linalg.solve(matrix,xy).T.flatten();tile=src.transform((right-left,bottom-top),Image.Transform.AFFINE,coeff,Image.Resampling.BICUBIC);mask=Image.new('L',tile.size);ImageDraw.Draw(mask).polygon([tuple(p)for p in q],fill=255);layer.paste(tile,(left,top),mask)
  canvas.alpha_composite(layer)
 return canvas
if __name__=='__main__':
 for slug in ['steel-fang-spider','evil-centipede','flower-kiss-spider']:
  r=ROOT/(slug+'-sideview-20261105');d=json.loads((r/'geometry-validation.json').read_text());sheet=Image.new('RGB',(2100,1200),(24,39,34));font=ImageFont.truetype('C:/Windows/Fonts/consola.ttf',24)
  for j,p in enumerate(d['poses']):
   im=render(p['meshes'],d['texture'],d['bounds']);ImageDraw.Draw(im).text((15,10),p['action'],font=font,fill='white');im.save(r/(p['action']+'-render.png'));sheet.paste(im,(j%3*700,j//3*600))
  sheet.save(r/'action-review.jpg')
  print(slug,'rendered five native poses')
