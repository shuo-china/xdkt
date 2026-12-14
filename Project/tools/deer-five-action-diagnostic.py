"""Deer-only diagnostic splitter/registration. Writes candidate files only, never runtime."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageOps
import json,hashlib,subprocess
import imageio_ffmpeg
P=Path('reports/deer-reference-restart-20261110');O=P/'five-action-diagnostic';(O/'frames').mkdir(parents=True,exist_ok=True)
# One fixed similarity transform per sheet, anchored to its first standing pose.
# Provisional guide registration, NOT certified exact anatomical 4x matching.
specs=[('v3-walk-sheet.png',3,2,[('move',i) for i in range(6)],260/316,244-102*(260/316),24-70*(260/316)),('v3-idle-hurt-sheet.png',3,2,[('idle',i) for i in range(4)]+[('hurt',i) for i in range(2)],260/330,244-102*(260/330),24-49*(260/330)),('v3-attack-sheet.png',3,2,[('attack',i) for i in range(6)],264/305,260-118*(264/305),20-42*(264/305)),('v3-die-sheet.png',5,2,[('die',i) for i in range(10)],264/305,260-75*(264/305),20-12*(264/305))]
mapping=json.loads((P/'deer-4x-coordinate-map.json').read_text(encoding='utf8'));reference={(r['action'],r['frame']):r for r in mapping['frames']};rows=[];sheets=[]
for filename,cols,nrows,keys,k,tx,ty in specs:
 im=Image.open(P/filename).convert('RGBA');sheets.append({'source':filename,'size':im.size,'grid':[cols,nrows],'scale':k,'translation':[tx,ty],'sourceSha256':hashlib.sha256((P/filename).read_bytes()).hexdigest()})
 for n,(action,i) in enumerate(keys):
  box=[round((n%cols)*im.width/cols),round((n//cols)*im.height/nrows),round((n%cols+1)*im.width/cols),round((n//cols+1)*im.height/nrows)];cut=im.crop(box);override=None;rowShift=0
  if action=='move' and i==1:
   repair=Image.open(P/'v3-walk01-clean.png').convert('RGBA');cut=repair.resize((512,512),Image.Resampling.LANCZOS);override='v3-walk01-clean.png: whole1254-to512 normalization, only cell1'
  if action=='attack' and i>=3:
   shifted=Image.new('RGBA',cut.size);shifted.alpha_composite(cut,(0,13));cut=shifted;rowShift=13
  alpha=cut.getchannel('A').point(lambda a:0 if a<=8 else a);cut.putalpha(alpha);b=cut.getbbox();assert b is not None
  edge=b[0]==0 or b[1]==0 or b[2]==cut.width or b[3]==cut.height
  out=cut.transform((640,384),Image.Transform.AFFINE,(1/k,0,-tx/k,0,1/k,-ty/k),Image.Resampling.BICUBIC);name=f'{action}_{i:02}';out.save(O/'frames'/(name+'.png'));a=out.getbbox();ref=reference[action,i]
  rows.append({'frame':name,'sheet':filename,'overrideSource':override,'wholeRowShiftPixels':rowShift,'sourceCell':box,'sourceAlphaBounds':b,'edgeTouched':edge,'registeredAlphaBounds':a,'original4xRectangle':ref['newCanvasRectangle'],'warning':'Alpha includes antlers/outline and is not a foot or body-only mask; no individual alignment applied','pixelsSha256':hashlib.sha256(out.tobytes()).hexdigest()})
report={'status':'DIAGNOSTIC ONLY - NOT PASSED for exact anatomy/registration; no runtime install','canvas':[640,384],'origin':[320,192],'method':'Fixed fractional-grid boundaries; one common scale+translation per full sheet; attack lower-row cells3-5 only share one documented +13 layout correction; no per-frame bbox recenter or grounding','sheets':sheets,'frames':rows,'issues':['Attack lower row cells3-5 share +13 source-pixel registration correction; original580..585 rectangle bottoms23/22/22/22/22/22 have no matching13px row jump. Body-support landmarks still require review.','Death first-pose silhouette is narrower relative to other actions; single height calibration is insufficient proof of same body scale.','Death second-row body-support displacement does not reproduce original offset trajectory; no per-frame snapping used.','Idle final lowered head to first upright head creates a pronounced restart, consistent in broad sequence with reference but still needs playback review.','Only move01 replaced from repair sheet; other five move source cells unchanged. More upright front support improves prior long forward dwell; not certified exact pose transfer.','Style/spot/antler details vary somewhat across separately generated sheets.'],'runtimeModified':False}
(O/'registration-diagnostic.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
font=lambda n:ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',n)
actions=[('idle','站立/吃草',4,.3),('move','行走',6,1/6),('attack','攻击',6,.8/6),('hurt','受击',2,.12),('die','死亡',10,.105)];cache={r['frame']:Image.open(O/'frames'/(r['frame']+'.png')).convert('RGBA') for r in rows};ff=imageio_ffmpeg.get_ffmpeg_exe();out=O/'deer-five-actions-diagnostic.mp4';fps=24;seconds=16;proc=subprocess.Popen([ff,'-y','-f','rawvideo','-vcodec','rawvideo','-s','1280x900','-pix_fmt','rgb24','-r',str(fps),'-i','-','-an','-c:v','libx264','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(out)],stdin=subprocess.PIPE,stderr=subprocess.PIPE)
for f in range(fps*seconds):
 t=f/fps;im=Image.new('RGB',(1280,900),'#172331');d=ImageDraw.Draw(im);d.text((25,20),'鹿五动作 · 注册诊断预览 · 未通过 / 未接入',font=font(32),fill='white');d.text((25,75),'同一动作图仅一次缩放和平移；蓝十字为原资源原点，不是脚底线',font=font(21),fill='#b3dcf4')
 for row,y in enumerate([180,475]):
  d.text((25,y-48),'左向 · 黑底' if row==0 else '镜像右向 · 青底',font=font(24),fill='#ffd77e')
  for col,(a,label,n,dt) in enumerate(actions):
   index=min(n-1,int((t%(n*dt))/dt));key=f'{a}_{index:02}';x=15+col*252;tile=cache[key];tile=ImageOps.mirror(tile) if row else tile;bg=Image.new('RGBA',(640,384),'#000000' if row==0 else '#008b9c');bg.alpha_composite(tile);im.paste(bg.resize((248,149)).convert('RGB'),(x,y));d.line((x+120,y+74,x+128,y+74),fill='#f45a9a');d.line((x+124,y+70,x+124,y+78),fill='#f45a9a');d.text((x+12,y+165),label,font=font(23),fill='white');d.text((x+12,y+200),key,font=font(19),fill='#b3dcf4')
 d.text((25,780),'仍有跨动作比例、攻击上下排脚点、死亡位移等问题，不代表严格实体1:4转绘通过。',font=font(21),fill='#ffd77e');d.text((25,827),'完整原x/y四倍映射作为对照；未逐帧贴地，死亡循环仅便于检查。',font=font(21),fill='#bdd7ef')
 if f==24:im.save(O/'preview-contact.png')
 proc.stdin.write(im.tobytes())
proc.stdin.close();err=proc.stderr.read();assert proc.wait()==0,err;v=subprocess.run([ff,'-v','error','-i',str(out),'-f','null','-'],capture_output=True);assert v.returncode==0;(O/'video-validation.json').write_text(json.dumps({'path':str(out),'fps':fps,'seconds':seconds,'dimensions':[1280,900],'decodeExitCode':0,'sha256':hashlib.sha256(out.read_bytes()).hexdigest(),'status':'diagnostic not accepted'},indent=2));print('28 candidate frames and diagnostic video prepared; runtime untouched')
