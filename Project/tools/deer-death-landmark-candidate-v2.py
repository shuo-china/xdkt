"""Candidate-only original-landmark trajectory correction; no scale or grounding edits."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import json,hashlib,subprocess
import imageio_ffmpeg
P=Path('reports/deer-reference-restart-20261110');B=P/'five-action-diagnostic';O=P/'death-landmark-corrected-v2';(O/'frames').mkdir(parents=True,exist_ok=True);G=Path('E:/game/传奇图鉴/07_怪物/原始图像/mon17');rs={x['index']:x for x in json.loads((G/'frames.json').read_text(encoding='utf8'))['frames']};proof=[];new=[];orig=[]
for i in range(10):
 name=f'die_{i:02}';im=Image.open(B/'frames'/(name+'.png')).convert('RGBA');dx=26 if i==1 else 52 if i==2 else 50 if i in [3,4] else 0;dy=26 if i>=5 else 0;out=Image.new('RGBA',im.size);out.paste(im,(dx,dy));a=im.crop(im.getbbox());b=out.crop(out.getbbox());assert a.size==b.size and a.tobytes()==b.tobytes();out.save(O/'frames'/(name+'.png'));new.append(out)
 e=rs[680+i];src=Image.open(G/'frames'/f'{680+i:06}.png').convert('RGBA');r=Image.new('RGBA',(640,384));r.alpha_composite(src.resize((src.width*4,src.height*4),Image.Resampling.NEAREST),(320+4*e['x'],192+4*e['y']));orig.append(r)
 proof.append({'frame':name,'originalIndex':680+i,'translationFinalCanvasPixels':[dx,dy],'scaleUnchanged':True,'trimmedRgbaIdentical':True,'beforeAlphaBounds':im.getbbox(),'afterAlphaBounds':out.getbbox(),'basis':'Manual original4x/new anatomical torso/head landmark comparison, uncertainty +/-12 output pixels; no alpha-foot snapping','source':'v3-die-sheet.png'})
report={'status':'Trajectory-corrected candidate, not runtime and not exact artistic pixel match','chosenSource':'v3-die-sheet.png','rejectedSource':'v3-die-rev2-sheet.png','reason':'Rev2 standing silhouette247px tall versus roughly304 first version; normalizing each to264 leads final corpse width331 vs278, amplifying standing-to-corpse shape drift. Rev2 open eye/detail drift additionally observed.','landmarkSource':'../five-action-diagnostic/death-landmark-diagnostic.json','frames':proof,'remaining':['Corrections match selected approximate torso/head landmarks, not every body point.','Die00/01/02 shape and rotation still differ from original; translation cannot repair that.','Second-row trajectory is aligned by a shared26px shift; small remaining head/torso mismatches are retained rather than individually corrected.','Original4x coordinate specification is exact; artwork is a stylized candidate, not exact per-pixel transfer.'],'additionalSegmentCorrection':{'frames':['die_03','die_04'],'delta':[50,0],'basis':'Their ribcage centers remain about40-50 output pixels left of original4x reference after01/02 correction. Shared translation preserves roll-segment shape and relative positions; approximate anatomical center estimate +/-12px, not a pixel-perfect registration.'},'runtimeModified':False};(O/'correction-proof.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
font=lambda n:ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',n);ff=imageio_ffmpeg.get_ffmpeg_exe();out=O/'deer-death-original-vs-corrected.mp4';fps=30;sec=12;proc=subprocess.Popen([ff,'-y','-f','rawvideo','-vcodec','rawvideo','-s','1280x720','-pix_fmt','rgb24','-r',str(fps),'-i','-','-an','-c:v','libx264','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(out)],stdin=subprocess.PIPE,stderr=subprocess.PIPE)
for f in range(fps*sec):
 t=f/fps;phase=t%2.4;i=min(9,int(phase/.14));canvas=Image.new('RGB',(1280,720),'#18333c');d=ImageDraw.Draw(canvas);d.text((24,20),'鹿死亡 · 原坐标轨迹对比 · 候选未接入',font=font(32),fill='white');d.text((24,84),'原传奇 D6 · 每原像素4像素',font=font(24),fill='#bce6ef');d.text((664,84),'首版新美术 + 解剖标记注册修正',font=font(24),fill='#bce6ef')
 for col,im in enumerate([orig[i],new[i]]):
  canvas.paste(im,(col*640,150),im);x=col*640+320;y=342;d.line((x-6,y,x+6,y),fill='#ff5d9a');d.line((x,y-6,x,y+6),fill='#ff5d9a')
 d.text((24,565),f'原帧 {680+i} / 新帧 die_{i:02} · 模板140ms/帧，末帧停留后重播',font=font(24),fill='white');d.text((24,613),'仅平移：01右26、02右52、03–04共同右50、05–09共同下26（输出像素）；无缩放、无锁脚。',font=font(20),fill='#ffd683');d.text((24,655),'蓝图坐标准确不代表形体逐像素复刻；躯干、角与滚动姿态仍有差异。',font=font(20),fill='#bce6ef')
 if f in [0,4,8,12,17,21,25,29,34,38]:canvas.save(O/f'phase-{i:02}-{f}.png')
 proc.stdin.write(canvas.tobytes())
proc.stdin.close();err=proc.stderr.read();assert proc.wait()==0,err;r=subprocess.run([ff,'-v','error','-i',str(out),'-f','null','-'],capture_output=True);assert r.returncode==0;(O/'video-validation.json').write_text(json.dumps({'file':str(out),'dimensions':[1280,720],'fps':fps,'seconds':sec,'decodeExitCode':0,'sha256':hashlib.sha256(out.read_bytes()).hexdigest()},indent=2));print(str(out),'decode pass')
# All phases: actual shared coordinates, no per-pose framing.
contact=Image.new('RGB',(1600,880),'#21414b');d=ImageDraw.Draw(contact)
for i in range(10):
 for j,im in enumerate([orig[i],new[i]]):
  x=i%5*320;y=(i//5*2+j)*220;bg=Image.new('RGBA',(640,384),'#21414b');bg.alpha_composite(im);contact.paste(bg.resize((320,192)).convert('RGB'),(x,y+25));d.text((x+5,y+5),('MIR ' if j==0 else 'CORRECTED ')+str(i),fill='white');d.line((x+155,y+121,x+165,y+121),fill='#ff5599');d.line((x+160,y+116,x+160,y+126),fill='#ff5599')
contact.save(O/'phase-comparison.png')

