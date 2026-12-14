"""Render a close movement-loop inspection video from true frame PNGs."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
import argparse, subprocess, json
import imageio_ffmpeg
p=argparse.ArgumentParser();p.add_argument('frames');p.add_argument('--ground-y',type=float,required=True);p.add_argument('--name',required=True);p.add_argument('--output',required=True);a=p.parse_args()
frames=[Image.open(Path(a.frames)/f'move_{i:02d}.png').convert('RGBA') for i in range(6)]
font=ImageFont.truetype(r'C:\Windows\Fonts\msyh.ttc',30);small=ImageFont.truetype(r'C:\Windows\Fonts\msyh.ttc',22)
cmd=[imageio_ffmpeg.get_ffmpeg_exe(),'-y','-f','rawvideo','-vcodec','rawvideo','-s','1280x720','-pix_fmt','rgb24','-r','24','-i','-','-an','-c:v','libx264','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',a.output]
proc=subprocess.Popen(cmd,stdin=subprocess.PIPE,stderr=subprocess.PIPE)
for n in range(240):
 im=Image.new('RGB',(1280,720),'#334044');d=ImageDraw.Draw(im);i=(n//4)%6;src=frames[i];f=src.resize((520,520),Image.Resampling.LANCZOS);y=round(590-a.ground_y*520/src.height)
 d.text((40,25),a.name+' 移动循环检查',font=font,fill='white');d.text((40,75),'6帧 / 1秒一轮 / 连续10轮',font=small,fill='#d5e3de')
 for x,flip in [(60,False),(700,True)]:
  d.line((x,590,x+520,590),fill='#78cab8',width=2);im.paste(ImageOps.mirror(f) if flip else f,(x,y),ImageOps.mirror(f) if flip else f)
 d.text((60,620),'原绘制方向',font=small,fill='white');d.text((700,620),'镜像方向',font=small,fill='white');d.text((40,675),f'当前帧 {i+1}/6  |  实际PNG帧序列预览，非实机录屏',font=small,fill='#d5e3de');proc.stdin.write(im.tobytes())
proc.stdin.close();error=proc.stderr.read();rc=proc.wait()
if rc:raise RuntimeError(error.decode(errors='replace'))
v=subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-v','error','-i',a.output,'-f','null','-'],capture_output=True)
print(json.dumps({'path':a.output,'decodeExitCode':v.returncode,'frames':6,'cycleSeconds':1,'durationSeconds':10,'fps':24}))
if v.returncode:raise RuntimeError(v.stderr.decode(errors='replace'))
