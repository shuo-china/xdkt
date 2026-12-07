"""Verify the delivered WebP pixels and the matched 390px town cameras."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import json
import math
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFont
from mobile_textures import pack_image, resize_region_preview

PROJECT = Path(__file__).resolve().parents[1]
SOURCES = PROJECT / "assets/resources"
PUBLISH = PROJECT / "build/mobile-web"
REPORT = PROJECT / "reports/mobile-web-performance"
CAMERAS = {"crossroads": "十字路口", "northwest": "西北", "northeast": "东北", "southwest": "西南", "southeast": "东南"}


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


WORLD_MAP = read(SOURCES / "data/mengzhong-world-map.json")
PREVIEW_PATHS = set(WORLD_MAP["appearance"]["regionPreviews"].values())


def difference(left, right):
    assert left.size == right.size, (left.size, right.size)
    hist = ImageChops.difference(left.convert("RGB"), right.convert("RGB")).histogram()
    count = left.width * left.height * 3
    mse = sum(n * (i % 256) ** 2 for i, n in enumerate(hist)) / count
    tail = sum(n for i, n in enumerate(hist) if i % 256 > 14) / count
    return mse, tail


def verify_texture(pair):
    published, source = pair
    with Image.open(published) as output, Image.open(source) as original:
        scaled_preview = False
        key = source.relative_to(SOURCES).with_suffix("").as_posix()
        if output.size != original.size:
            scaled_preview = key in PREVIEW_PATHS
            original = resize_region_preview(original) if scaled_preview else pack_image(original, key)
        if "A" in original.getbands() or "A" in output.getbands() or "transparency" in original.info:
            alpha = ImageChops.difference(original.convert("RGBA").getchannel("A"), output.convert("RGBA").getchannel("A"))
            assert alpha.getbbox() is None, f"Changed alpha: {source}"
        mse, tail = difference(original, output)
        if scaled_preview or key == WORLD_MAP["texture"]:
            # Compare each approved mobile map rendition with its exact WebP payload.
            expected = BytesIO()
            quality = 84 if scaled_preview else WORLD_MAP["appearance"].get("overviewWebpQuality", 76)
            original.save(expected, format="WEBP", quality=quality, method=4, alpha_quality=100, exact=True)
            assert published.read_bytes() == expected.getvalue(), f"Map artwork differs from source rendition: {source}"
        else:
            assert mse <= 6.5 and tail <= 0.003, (source, mse, tail)
    return mse, source.stat().st_size, published.stat().st_size


def main():
    # Verify the exact release captured by the two browser runs even if a newer one is published.
    route = read(REPORT / "after/390.json")["release"]
    release = route.split("/")[2]
    assert len(release) == 16 and all(c in "0123456789abcdef" for c in release)
    output = PUBLISH / release
    encoded = list(output.rglob("*.webp"))
    seen = Counter(file.name.split(".")[0] for file in encoded)
    original_by_id = {}
    for metadata in SOURCES.rglob("*.png.meta"):
        uuid = read(metadata)["uuid"]
        if uuid in seen:
            assert uuid not in original_by_id, f"Duplicate source UUID: {uuid}"
            original_by_id[uuid] = metadata.with_suffix("")
    assert set(seen) == set(original_by_id) and max(seen.values()) == 1
    with ThreadPoolExecutor(max_workers=4) as workers:
        pixels = list(workers.map(verify_texture, ((f, original_by_id[f.name.split(".")[0]]) for f in encoded)))
    visual = REPORT / "visual/current-png"
    assert read(visual / "release.json")["release"] == route
    result = {"release": release, "textures": len(pixels), "pixelExact": sum(mse == 0 for mse, _, _ in pixels),
              "minTexturePSNRdB": round(10 * math.log10(255**2 / max(mse for mse, _, _ in pixels)), 2),
              "originalImageBytes": sum(a for _, a, _ in pixels), "encodedImageBytes": sum(b for _, _, b in pixels),
              "alpha": "identical", "camerasPSNRdB": {}}
    gallery = Image.new("RGB", (1150, 1056), "#f6f3eb")
    draw = ImageDraw.Draw(gallery)
    font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 18)
    large = ImageFont.truetype("C:/Windows/Fonts/msyhbd.ttc", 24)
    draw.text((18, 12), "盟重 · 同镜头画质对比", font=large, fill="#29271e")
    for index, (camera, name) in enumerate(CAMERAS.items()):
        filename = f"390-{camera}.png"
        with Image.open(visual / filename) as png, Image.open(REPORT / "after" / filename) as webp:
            mse, _ = difference(png, webp)
            psnr = round(10 * math.log10(255**2 / mse), 2) if mse else 100
            assert psnr >= 40, (camera, psnr)
            result["camerasPSNRdB"][camera] = psnr
            x = 16 + index * 227
            draw.text((x, 52), name, font=font, fill="#484435")
            for row, (picture, label) in enumerate(((png, "原图"), (webp, "发布版"))):
                y = 83 + row * 480
                draw.text((x, y), label, font=font, fill="#484435")
                gallery.paste(picture.convert("RGB").resize((208, 450), Image.Resampling.LANCZOS), (x, y + 26))
    gallery.save(REPORT / "town-comparison.jpg", quality=94, subsampling=0)
    (REPORT / "quality.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(json.dumps(result))


if __name__ == "__main__":
    main()
