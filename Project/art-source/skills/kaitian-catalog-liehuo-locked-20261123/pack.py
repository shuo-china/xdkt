"""Pack the catalog's long Kaitian attack at native resolution and registration."""
import hashlib
import json
import re
import shutil
from pathlib import Path

import numpy as np
from PIL import Image


HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
CATALOG = PROJECT.parent / "传奇图鉴/03_技能/补充打击效果"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    catalog = json.loads((CATALOG/"资源与绑定.json").read_text(encoding="utf-8-sig"))
    records = {r["index"]: r for r in catalog["images"] if r["library"] == "magic5"}
    manifest = PROJECT/"resource-manifest.json"
    initial = manifest.read_bytes()
    text = initial.decode("utf-8")
    receipts, layers = [], {}
    for layer, first, count in [("kaitian-long-blade",470,6), ("kaitian-long-wave",555,5)]:
        atlas = Image.new("RGBA",(2304,1536))
        frames = []
        for direction in range(5):
            for f in range(count):
                record = records[first+direction*10+f]
                src = CATALOG/record["file"]
                assert sha(src) == record["sha256"]
                raw = np.asarray(Image.open(src).convert("RGBA"))
                assert raw.shape[:2] == (record["height"],record["width"])
                assert max(raw.shape[:2])<=316 and np.isin(raw[:,:,3], [0,255]).all()
                # Straight RGBA with a soft matte for linear filtering. Multiplied
                # by its alpha in the additive pass, it reproduces the WZL light.
                light = raw[:,:,:3].astype(float)*(raw[:,:,3:4]>0)
                alpha = light.max(axis=2,keepdims=True)
                rgba = np.concatenate([np.rint(light*255/np.maximum(alpha,1)),alpha],axis=2).astype("uint8")
                assert np.array_equal(np.rint(rgba[:,:,:3].astype(float)*rgba[:,:,3:4]/255),light)
                cell = direction*5+f
                if count==6 and f==0:
                    cell=0
                    assert record["sha256"]==records[first]["sha256"]
                atlas.paste(Image.fromarray(rgba),(cell%7*320+2,cell//7*320+2))
                frames.append(dict(id=record["index"],direction=direction,frame=f,cell=cell,
                                   offset=[record["x"],record["y"]],source=record["file"],sha256=record["sha256"]))
        master=HERE/(layer+".png")
        runtime=PROJECT/"assets/resources/art"/master.name
        old_hash=sha(runtime)
        atlas.save(master,optimize=True)
        digest=sha(master)
        relative=runtime.relative_to(PROJECT).as_posix()
        pattern=r'("path": "'+re.escape(relative)+r'",\s*"sha256": ")'+old_hash+r'(",\s*"source": ")[^"]+(",\s*"sourceSha256": ")[^"]+'
        text,n=re.subn(pattern,lambda m:m[1]+digest+m[2]+master.as_posix()+m[3]+digest,text)
        assert n==1
        shutil.copyfile(master,runtime)
        receipts.append(dict(master=master.relative_to(PROJECT).as_posix(),runtime=relative,sha256=digest))
        layers[layer]=frames
    assert manifest.read_bytes()==initial
    manifest.write_bytes(text.encode("utf-8"))
    (HERE/"source.json").write_text(json.dumps(dict(catalog="传奇图鉴/03_技能/补充打击效果/开天斩.html",
        variant="long",frameMs=85,foot=[24,17],layers=layers,receipts=receipts),ensure_ascii=False,indent=2)+"\n",encoding="utf-8")


if __name__=="__main__":
    main()
