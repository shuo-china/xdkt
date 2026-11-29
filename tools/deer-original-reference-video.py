"""Read-only Mir deer reference renderer. Preserves original WZL x/y registration."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageOps
import json,subprocess,hashlib,math
import imageio_ffmpeg
G=Path('E:/game/传奇图鉴/07_怪物/原始图像/mon17');O=Path('reports/deer-reference-review-20261110');O.mkdir(parents=True,exist_ok=True)
entries={x['index']:x for x in json.loads((G/'frames.json').read_text(encoding='utf-8-sig'))['frames']}
actions=[('Stand','站立',420,4,.2),('Walk','行走',500,6,.12),('Attack','攻击',580,6,.1),('Struck','受击',612,2,.1),('Die','死亡',680,10,.14)]
font=lambda n:ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',n)
F=font(23);S=font(18);H=font(34);frames={};proof=[]
for action,label,start,count,dt in actions:
 for idx in range(start,start+count):
  e=entries[idx];src=G/'frames'/f'{idx:06}.png';im=Image.open(src).convert('RGBA');canvas=Image.new('RGBA',(160,128));pos=(60+e['x'],60+e['y']);assert pos[0]>=0 and pos[1]>=0 and pos[0]+im.width<=160 and pos[1]+im.height<=128;canvas.alpha_composite(im,pos);frames[idx]=canvas;proof.append({'index':idx,'originalXY':[e['x'],e['y']],'size':im.size,'canvasPosition':pos,'sourceSha256':hashlib.sha256(src.read_bytes()).hexdigest()})
W,Hh=1080,900;fps=30;seconds=12;out=O/'deer-original-mir-reference.mp4';ff=imageio_ffmpeg.get_ffmpeg_exe();proc=subprocess.Popen([ff,'-y','-f','rawvideo','-vcodec','rawvideo','-s',f'{W}x{Hh}','-pix_fmt','rgb24','-r',str(fps),'-i','-','-an','-c:v','libx264','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(out)],stdin=subprocess.PIPE,stderr=subprocess.PIPE)
for f in range(fps*seconds):
 t=f/fps;im=Image.new('RGB',(W,Hh),'#18212b');d=ImageDraw.Draw(im);d.text((30,24),'原传奇图鉴参考，非新美术',font=H,fill='white');d.text((30,80),'鹿 · appr-161 / mon17 · 左侧向 D6',font=F,fill='#bdd7ef');d.text((30,118),'按原始 x/y 偏移定位；不逐帧贴地、不缩放单独姿势',font=S,fill='#bdd7ef');d.text((30,168),'原始左向',font=F,fill='#f3cf7b');d.text((30,472),'水平镜像右向（不是原版另一组方向帧）',font=F,fill='#f3cf7b')
 for col,(action,label,start,count,dt) in enumerate(actions):
  i=min(count-1,int((t%(count*dt))/dt));idx=start+i;x=12+col*213
  for row,y in enumerate([220,510]):
   tile=frames[idx];tile=ImageOps.mirror(tile) if row else tile;tile=tile.resize((208,166),Image.Resampling.NEAREST);im.paste(tile,(x,y),tile)
   ox=x+(160-60 if row else 60)*1.3;oy=y+60*1.3;d.line((ox-4,oy,ox+4,oy),fill='#47b6cc');d.line((ox,oy-4,ox,oy+4),fill='#47b6cc');d.text((x+15,y+178),label,font=F,fill='white');d.text((x+12,y+212),f'{idx}  [{i+1}/{count}]',font=S,fill='#bdd7ef')
 d.text((30,770),'蓝十字是统一资源原点，不是脚底线。',font=F,fill='#80c8d7');d.text((30,811),'时长采用图鉴模板：200 / 120 / 100 / 100 / 140 ms 每帧',font=S,fill='#cbd4dd');d.text((30,844),'仅用于动作研究，未经认证为官方引擎时序；死亡循环用于检查。',font=S,fill='#cbd4dd')
 if f==30:im.save(O/'reference-video-contact.png')
 proc.stdin.write(im.tobytes())
proc.stdin.close();err=proc.stderr.read();rc=proc.wait();assert rc==0,err.decode(errors='replace');v=subprocess.run([ff,'-v','error','-i',str(out),'-f','null','-'],capture_output=True);assert v.returncode==0
receipt={'file':str(out),'dimensions':[W,Hh],'seconds':seconds,'fps':fps,'decodeExitCode':v.returncode,'sha256':hashlib.sha256(out.read_bytes()).hexdigest(),'source':'Original mon17 WZL extracted frames; no generated artwork','directions':'original D6 left and its horizontal mirror','commonCanvas':[160,128],'origin':[60,60],'singleScale':1.3,'registration':'Original x/y retained; no independent bounding-box alignment','actions':[{'action':a,'start':st,'count':n,'templateFrameSeconds':dt} for a,l,st,n,dt in actions],'frames':proof,'limitation':'Template playback timing, not independently authenticated official engine timing'}
(O/'reference-video-validation.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2),encoding='utf8');print(str(out),'full decode passed')

