from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageOps
import json,hashlib,shutil,subprocess
import imageio_ffmpeg
P=Path('reports/deer-reference-restart-20261110');O=P/'integration-candidate-v3';(O/'frames').mkdir(parents=True,exist_ok=True)
acts={'idle':4,'move':6,'attack':6,'hurt':2,'die':10};rows=[];cache={}
for a,n in acts.items():
 for i in range(n):
  name=f'{a}_{i:02}';src=P/('death-landmark-corrected-v2' if a=='die' else 'five-action-diagnostic')/'frames'/(name+'.png');im=Image.open(src).convert('RGBA');b=im.getbbox();assert im.size==(640,384) and b and b[0]>0 and b[1]>0 and b[2]<640 and b[3]<384,(name,b)
  shutil.copy2(src,O/'frames'/src.name);cache[name]=im;rows.append({'frame':name,'source':str(src),'bounds':b,'sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'borderClear':True})
for i in [0,2,3,4,5]:
 name=f'move_{i:02}.png';assert (O/'frames'/name).read_bytes()==(P/'five-action-diagnostic-before-walk01-rowfix/frames'/name).read_bytes()
report={'status':'Ready for deer-only runtime integration candidate; runtime not changed or tested here','counts':acts,'total':28,'canvas':[640,384],'originalResourceOrigin':[320,192],'fixedRuntimeAnchor':[320,284],'nativeScale':1,'attachment':{'width':640,'height':384,'x':0,'y':92},'mirror':'Authored left. Whole canvas flip about x320 only; preserve current deer-facing logic. Never bbox-center individual frames.','anchorEvidence':{'idle_00':{'lastOpaqueRow':282,'supportHoovesX':[[336,350],[462,473]],'antialiasGroundBoundary':284},'hurt_00':{'lastOpaqueRow':282,'rearHoofX':[461,477]},'hurt_01':{'lastOpaqueRow':282,'foreHoofX':[287,301],'rearHoofX':[463,478]},'conclusion':'Both hurt poses retain grounded support. Raised front legs are intentional; no translation or leg extension applied.'},'passed':['28 nonempty transparent images; all borders clear','Unaffected five move images byte-identical to previous version','Clean move01 normalized as full1254 image to512 before shared transform; alpha<=8 removed, not black-color removal','Death source first version retained; exact trimmed RGBA preserved by landmark-based translations','Fixed canvas, original-coordinate guide, fixed anchor; no bbox grounding','Support hooves for idle and hurt visually checked; black/cyan composites reviewed'],'limitations':['Original x/y coordinate mapping is exact4x, but new stylized anatomy is not pixel-exact transfer.','Death anatomical landmark uncertainty about +/-12 output pixels; die02 crouch and later roll differ in shape from original.','Generated body/antler/spot details vary slightly across actions; move01 output foot ends1px below idle antialias boundary.','Idle grazing to upright restart is pronounced and broadly follows original action sequence.','Runtime scale, collision, facing, action switch and hit timing require downstream Cocos verification. No installation or build performed.'],'frames':rows}
(O/'candidate-manifest.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
contact=Image.new('RGB',(1280,7*192),'black');d=ImageDraw.Draw(contact)
for j,(name,im) in enumerate(cache.items()):
 bg=Image.new('RGBA',(640,384),'black' if j%2==0 else '#008b9c');bg.alpha_composite(im);contact.paste(bg.resize((320,192)),((j%4)*320,(j//4)*192));d.text(((j%4)*320+5,(j//4)*192+5),name,fill='white')
contact.save(O/'all-28-black-cyan.png')
ff=imageio_ffmpeg.get_ffmpeg_exe();out=O/'deer-v3-candidate-five-actions.mp4';fps=24;seconds=14;font=lambda s:ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',s);proc=subprocess.Popen([ff,'-y','-f','rawvideo','-pix_fmt','rgb24','-s','1280x720','-r',str(fps),'-i','-','-an','-c:v','libx264','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(out)],stdin=subprocess.PIPE,stderr=subprocess.PIPE)
labels=['待机 / 吃草','移动','攻击','受击','死亡'];dur=[1.2,1.,.8,.24,1.4]
for f in range(fps*seconds):
 im=Image.new('RGB',(1280,720),'#162430');d=ImageDraw.Draw(im);d.text((25,20),'鹿 · 五动作接入候选（未安装）',font=font(30),fill='white');d.text((25,66),'固定画布与原点 · 卡通改绘，并非逐像素复制',font=font(22),fill='#c2e3ee')
 for row,y in enumerate([160,430]):
  for col,(a,n) in enumerate(acts.items()):
   idx=min(n-1,int((f/fps%dur[col])/dur[col]*n));tile=cache[f'{a}_{idx:02}'];tile=ImageOps.mirror(tile) if row else tile;bg=Image.new('RGBA',(640,384),'black' if row==0 else '#008b9c');bg.alpha_composite(tile);im.paste(bg.resize((252,151)).convert('RGB'),(col*256,y));d.text((col*256+10,y+162),labels[col]+f' {idx:02}',font=font(21),fill='white')
 d.text((25,665),'上：原朝向 / 黑底    下：整体镜像 / 青底    动画时间用于预览，运行时另行验证',font=font(19),fill='#c2e3ee');proc.stdin.write(im.tobytes())
proc.stdin.close();err=proc.stderr.read();assert proc.wait()==0,err;v=subprocess.run([ff,'-v','error','-i',str(out),'-f','null','-'],capture_output=True);assert v.returncode==0
(O/'video-validation.json').write_text(json.dumps({'file':str(out),'dimensions':[1280,720],'fps':24,'seconds':14,'decodeExitCode':0,'sha256':hashlib.sha256(out.read_bytes()).hexdigest()},indent=2));print('28 frames ready; full decode pass; runtime untouched')
