from pathlib import Path
from PIL import Image
import hashlib
import json
import zipfile

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "hand-painted-v3"
OUTPUT = ROOT / "hand-painted-512"
SIZE = 512
ALPHA_CUTOFF = 8

def export():
    OUTPUT.mkdir(exist_ok=True)
    rows = []
    outputs = []
    for index in range(1, 6):
        source = SOURCE / f"image-{index}-handpainted.png"
        target = OUTPUT / f"image-{index}-512.png"
        if target.exists():
            raise FileExistsError(f"Refusing to overwrite: {target}")
        image = Image.open(source).convert("RGBA")
        # Discard almost invisible alpha speckles before measuring the actual item.
        alpha = image.getchannel("A")
        alpha = alpha.point(lambda value: 0 if value < ALPHA_CUTOFF else value)
        image.putalpha(alpha)
        bounds = alpha.getbbox()
        if bounds is None:
            raise ValueError(f"Empty image: {source}")
        cropped = image.crop(bounds)
        width, height = cropped.size
        factor = SIZE / max(width, height)
        scaled_size = (
            SIZE if width >= height else max(1, round(width * factor)),
            SIZE if height >= width else max(1, round(height * factor)),
        )
        # Resize premultiplied RGBA so transparent edge RGB cannot create halos.
        scaled = cropped.convert("RGBa").resize(
            scaled_size, Image.Resampling.LANCZOS
        ).convert("RGBA")
        canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
        offset = ((SIZE-scaled_size[0])//2, (SIZE-scaled_size[1])//2)
        canvas.paste(scaled, offset)
        canvas.save(target)
        saved = Image.open(target)
        assert saved.size == (SIZE, SIZE) and saved.mode == "RGBA"
        visible_bounds = saved.getchannel("A").getbbox()
        touches_x = visible_bounds[0] == 0 and visible_bounds[2] == SIZE
        touches_y = visible_bounds[1] == 0 and visible_bounds[3] == SIZE
        assert touches_x or touches_y, (target.name, visible_bounds)
        rows.append({
            "file": target.name,
            "source": str(source),
            "sourceSha256": hashlib.sha256(source.read_bytes()).hexdigest(),
            "canvas": list(saved.size),
            "sourceAlphaCrop": list(bounds),
            "resizedSubject": list(scaled_size),
            "offset": list(offset),
            "visibleAlphaBounds": list(visible_bounds),
            "widthTouchesBothEdges": touches_x,
            "heightTouchesBothEdges": touches_y,
            "scaleAspectRoundingErrorPixels": abs(
                scaled_size[0] - scaled_size[1]*width/height
            ),
            "sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
        })
        outputs.append(target)
    report = {
        "method": "Alpha tight crop, preserve aspect ratio, premultiplied-alpha Lanczos resize, centered transparent 512x512 canvas.",
        "alphaCutoff": ALPHA_CUTOFF,
        "originalsPreserved": True,
        "imageGenerationCalls": 0,
        "images": rows,
    }
    (OUTPUT/"export-report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    archive = ROOT/"hand-painted-five-512x512.zip"
    if archive.exists():
        raise FileExistsError(f"Refusing to overwrite: {archive}")
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as bundle:
        for target in outputs:
            bundle.write(target, target.name)
    print(json.dumps({"archive":str(archive),"images":rows},ensure_ascii=False))
    
if __name__ == "__main__":
    export()

