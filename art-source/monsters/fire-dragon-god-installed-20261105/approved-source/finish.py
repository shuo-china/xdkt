from pathlib import Path
from PIL import Image
import json,hashlib,zipfile
R=Path(__file__).resolve().parent
gif=Image.open(R/'all-actions.gif');frames=[]
for n in range(0,gif.n_frames,2):
 gif.seek(n);frames.append(gif.convert('RGB').resize((960,607),Image.Resampling.LANCZOS).quantize(colors=160))
frames[0].save(R/'all-actions-preview.gif',save_all=True,append_images=frames[1:],duration=100,loop=0,optimize=False,disposal=2)
record=json.loads((R/'generation-record.json').read_text('utf-8'));record['iab']={'url':'http://127.0.0.1:9526/','observed':['loaded all five action panels','playing attack and hit','collapsed death pose','light background toggle'], 'viewportChanged':False,'tabRetained':True}
record['originalGeneratedPaths']={
 'master-generated.png':'D:/Codex/Home/generated_images/01a1a9ad-8ea6-76c2-ad66-f4b714f986fe/exec-a64ec1b9-862d-4077-8d4b-1ba103b8bb11.png',
 'parts-background-a1.png':'D:/Codex/Home/generated_images/01a1a9ad-8ea6-76c2-ad66-f4b714f986fe/exec-cf6cfd10-883b-4f16-8005-8500b551bbc9.png',
 'parts-alpha-a2.png':'D:/Codex/Home/generated_images/01a1a9ad-8ea6-76c2-ad66-f4b714f986fe/exec-334518e0-45dc-434b-b425-4eb9e20def69.png',
 'flame-generated.png':'D:/Codex/Home/generated_images/01a1a9ad-8ea6-76c2-ad66-f4b714f986fe/exec-a23d5cab-6e68-4f36-90e3-7b79b313f641.png'}
for name,p in record['originalGeneratedPaths'].items():assert hashlib.sha256((R/name).read_bytes()).digest()==hashlib.sha256(Path(p).read_bytes()).digest()
(R/'generation-record.json').write_text(json.dumps(record,ensure_ascii=False,indent=2),'utf-8')
files=[p for p in R.rglob('*') if p.is_file() and p.suffix not in ['.zip','.log'] and p.name!='artifact-sha256.json' and 'animation-frames' not in p.parts]
hashes={p.relative_to(R).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in files};(R/'artifact-sha256.json').write_text(json.dumps(hashes,ensure_ascii=False,indent=2),'utf-8')
files.append(R/'artifact-sha256.json')
with zipfile.ZipFile(R/'fire-dragon-god-kit.zip','w',zipfile.ZIP_DEFLATED,compresslevel=3) as z:
 for p in files:z.write(p,p.relative_to(R))
with zipfile.ZipFile(R/'fire-dragon-god-kit.zip') as z:assert z.testzip() is None
print(json.dumps({'rawGeneratedBytesVerified':4,'previewGifBytes':(R/'all-actions-preview.gif').stat().st_size,'zipBytes':(R/'fire-dragon-god-kit.zip').stat().st_size,'hashedFiles':len(hashes)}))
