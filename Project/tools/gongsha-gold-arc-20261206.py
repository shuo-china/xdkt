"""Compose hand-painted Gongsha art into its existing blade registration cells."""
from pathlib import Path
from PIL import Image
import hashlib, json, math, re
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "art-source/skills/gongsha-gold-arc-20261206"
BASE = ROOT / "art-source/skills/gongsha-figure-one-20261123/gongsha.png"
LIVE = ROOT / "assets/resources/art/gongsha-frames.png"
CANDIDATE = ART / "gongsha.png"
CELL = 512

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

assert digest(BASE) == "0c63264148313412ad223d8f164345d7b0dcb203d0a945888235f6dcae519579"
original = Image.open(BASE).convert("RGBA")
assert original.size == (4096, 3072)
sheet = original.copy()
texture = Image.open(ART / "gold-arc-generated.png").convert("RGBA")
alpha = texture.getchannel("A")
x0, y0, x1, y1 = alpha.point(lambda a: 255 if a > 78 else 0).getbbox()
assert (x1-x0)/(y1-y0) > 3
# The painted source has a horizontal bright cutting edge near its lower boundary.
bottom = np.asarray(alpha)[y0:y1, int(x0+.34*(x1-x0)):int(x0+.80*(x1-x0))]
baseY = y0 + float(np.median(np.where(bottom > 175, np.arange(len(bottom))[:,None], -1).max(axis=0)))
coords = json.loads(re.search(r"= (\[.*\]) as const", (ROOT / "assets/scripts/GongshaRegistration.ts").read_text("utf-8")).group(1))
yy, xx = np.indices((CELL, CELL))
for f, (width, intensity, begin) in enumerate(zip(
        (.17, .26, .37, .45, .35, .16),
        (.44, .76, .93, .99, .83, .42),
        (.26, .09, .00, .00, .06, .38))):
    ax, ay, bx, by = [CELL/2 + 2*c for c in coords[2][f]]
    ex, ey = bx-ax, by-ay
    length = math.hypot(ex, ey)
    ux, uy = ex/length, ey/length
    nx, ny = -uy, ux
    existing = np.asarray(original.crop((2*CELL, f*CELL, 3*CELL, (f+1)*CELL)))
    side = np.sum(((xx-ax)*nx+(yy-ay)*ny) * existing[:,:,3].astype(float))
    sign = 1 if side > 0 else -1
    # Root pulls in on wind-up and recovery. Cutting edge never detaches from the blade.
    start_x, start_y = ax+begin*ex, ay+begin*ey
    s = (x1-x0)/(length*(1-begin))
    t = -(baseY-y0)/(width*length)*sign
    tile = np.array(texture.transform((CELL,CELL), Image.Transform.AFFINE,
        (s*ux, s*uy, x0-s*(ux*start_x+uy*start_y),
         t*nx, t*ny, baseY-t*(nx*start_x+ny*start_y)), Image.Resampling.BICUBIC))
    along=((xx-ax)*ux+(yy-ay)*uy)/length
    # Quietly cut both ends into the existing pose and prevent any disconnected edge specks.
    band = np.clip((along+.01)/.045,0,1) * np.clip((1.02-along)/.042,0,1)
    fade = (.62+.38*np.clip(along,0,1))*band*intensity
    tile[:,:,3] = (tile[:,:,3]*fade).astype(np.uint8)
    tile[tile[:,:,3]<4] = 0
    normal = ((xx-ax)*nx+(yy-ay)*ny)/length
    radius = np.hypot(.28+.72*along,.72*normal)
    visible = tile[:,:,3]>=20
    assert visible.any() and float(radius[visible].max()) <= 1.045
    sheet.paste(Image.fromarray(tile), (2*CELL, f*CELL))
    sheet.paste(Image.fromarray(tile[:,::-1].copy()), (6*CELL, f*CELL))
    print(f"frame {f+1}: visible={int(visible.sum())}, extent={radius[visible].max():.3f}, trail side={sign}")
sheet.save(CANDIDATE, optimize=True)
assert digest(LIVE) in (digest(BASE),digest(CANDIDATE)), "Runtime atlas changed unexpectedly"
LIVE.write_bytes(CANDIDATE.read_bytes())
manifest = ROOT / "resource-manifest.json"
m = manifest.read_text("utf-8-sig")
key = r'("path": "assets/resources/art/gongsha-frames.png",\s*)"sha256": "[a-f0-9]+",\s*"source": "[^"]+",\s*"sourceSha256": "[a-f0-9]+"'
replacement = lambda v: v[1] + '"sha256": "' + digest(CANDIDATE) + '",\n      "source": "' + CANDIDATE.as_posix() + '",\n      "sourceSha256": "' + digest(CANDIDATE) + '"'
m, n = re.subn(key, replacement, m)
assert n == 1
with manifest.open("w",encoding="utf-8",newline="") as out:
    out.write(m)
print(CANDIDATE, digest(CANDIDATE))

