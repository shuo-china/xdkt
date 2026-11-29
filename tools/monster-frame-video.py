"""Export staged real PNG frames as a mobile-compatible proof video, not game capture."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
import argparse, json, subprocess, hashlib
import imageio_ffmpeg

ap=argparse.ArgumentParser();ap.add_argument('stage');ap.add_argument('--name',required=True);ap.add_argument('--time-scale',type=float,default=1);args=ap.parse_args()
p=Path(args.stage).resolve();reg=json.loads((p/'registration.json').read_text(encoding='utf-8'));cfg=json.loads((p/'config-used.json').read_text(encoding='utf-8'));sk=json.loads(next(p.glob('*Pixels.json')).read_text(encoding='utf-8'))
names=['idle','move','attack','hurt','die'];labels=['待机','移动','攻击','受击','死亡'];font=ImageFont.truetype(r'C:\Windows\Fonts\msyh.ttc',24);small=ImageFont.truetype(r'C:\Windows\Fonts\msyh.ttc',18)
frames={a:[Image.open(p/'frames'/f'{a}_{i:02d}.png').convert('RGBA') for i in range(reg['counts'][a])] for a in names}
timelines={a:sk['animations'][a]['slots']['frame']['attachment'] for a in names};out=p/(reg['id']+'-five-actions.mp4')
cmd=[imageio_ffmpeg.get_ffmpeg_exe(),'-y','-f','rawvideo','-vcodec','rawvideo','-s','1280x720','-pix_fmt','rgb24','-r','24','-i','-','-an','-c:v','libx264','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',str(out)]
proc=subprocess.Popen(cmd,stdin=subprocess.PIPE,stderr=subprocess.PIPE)
for n in range(24*16):
 t=n/24;im=Image.new('RGB',(1280,720),'#d9d5c5');d=ImageDraw.Draw(im);d.text((35,20),args.name+' · 左右帧动画',font=font,fill='#252b25');d.text((35,55),'一侧绘制，另一侧镜像 · 5个动作 / '+str(sum(reg['counts'].values()))+'张独立帧',font=small,fill='#4a5045')
 for col,a in enumerate(names):
  d.text((col*256+70,105),labels[col],font=font,fill='#252b25');fs=frames[a];keys=timelines[a];scale=args.time_scale if a=='attack' else 1;duration=keys[-1]['time']/scale;period=duration+(0 if a in ['idle','move'] else 1.0);at=(t%period)*scale;ix=0
  for k in keys[:-1]:
   if k['time']<=at:ix=int(k['name'].rsplit('_',1)[1])
  source=fs[min(ix,len(fs)-1)];f=source.resize((256,256),Image.Resampling.LANCZOS);dy=round(235-cfg.get('groundY',source.height)*256/source.height);d.line((col*256+12,355,col*256+244,355),fill='#a4a997',width=1);d.line((col*256+12,635,col*256+244,635),fill='#a4a997',width=1);im.paste(f,(col*256,120+dy),f);flip=ImageOps.mirror(f);im.paste(flip,(col*256,400+dy),flip);d.text((col*256+85,380),'镜像',font=small,fill='#4a5045')
 d.text((35,680),'真实逐帧图片预览，不是实机录像；美术细节与动作以验收为准。',font=small,fill='#4a5045');proc.stdin.write(im.tobytes())
proc.stdin.close();err=proc.stderr.read();rc=proc.wait()
if rc:raise RuntimeError(err.decode(errors='replace')[-2000:])
check=subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-v','error','-i',str(out),'-f','null','-'],capture_output=True)
proof={'path':str(out),'id':reg['id'],'decodeExitCode':check.returncode,'decodeErrors':check.stderr.decode(errors='replace'),'sha256':hashlib.sha256(out.read_bytes()).hexdigest(),'sizeBytes':out.stat().st_size,'durationSeconds':16,'fps':24,'dimensions':[1280,720],'counts':reg['counts'],'attackTimeScale':args.time_scale,'content':'Actual staged raster sequences shown left/right; not game runtime capture'}
(p/'video-validation.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(proof,ensure_ascii=False))
if check.returncode:raise RuntimeError('Video decode failed')
