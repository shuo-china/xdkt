import json,subprocess,imageio_ffmpeg
from pathlib import Path
from PIL import Image,ImageDraw
p=Path('reports/monster-frame-migration-20261110/candidate-runtime');ff=imageio_ffmpeg.get_ffmpeg_exe()
for mid in ['blackBoar','zumaGuardian']:
 src=p/(mid+'-actual-move.webm')
 if not src.exists():continue
 out=p/(mid+'-actual-move.mp4');subprocess.run([ff,'-y','-i',str(src),'-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',str(out)],capture_output=True,check=True);r=subprocess.run([ff,'-v','error','-i',str(out),'-f','null','-'],capture_output=True);assert r.returncode==0
 times=[1.05,1.21,1.38,1.55,1.72,1.88,2.05,2.21];a=Image.new('RGB',(1280,520));d=ImageDraw.Draw(a)
 for i,t in enumerate(times):
  f=p/(mid+f'-video-{i}.png');subprocess.run([ff,'-y','-ss',str(t),'-i',str(out),'-frames:v','1',str(f)],capture_output=True,check=True);im=Image.open(f);a.paste(im.resize((320,230)),(i%4*320,i//4*260));d.text((i%4*320,i//4*260+235),str(t),fill='white')
 a.save(p/(mid+'-loop-review.png'));(p/(mid+'-video-validation.json')).write_text(json.dumps({'file':str(out),'decodeExitCode':r.returncode,'installed':False,'capture':'Actual Cocos runtime, original speed and scale, 2x crop, 10 second stop-left-stop-right-stop'},indent=2));print(mid,'decoded')
