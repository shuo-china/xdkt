"""Move the painted current inside the opening and pack the existing map sprite format."""

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates


ROOT = Path(__file__).resolve().parent
WIDTH, HEIGHT = 144, 192
COUNT, COLUMNS, FRAME_MS = 80, 10, 110
# The largest ellipse that stays inside the painted inner lip.
DEFAULT_OPENING = [625, 576, 243, 304]


def smoothstep(low, high, values):
    fraction = np.clip((values - low) / (high - low), 0, 1)
    return fraction ** 2 * (3 - 2 * fraction)


def main(root):
    config = root / "config.json"
    options = json.loads(config.read_bytes()) if config.exists() else {}
    timing = options.get("timing", {})
    count = timing.get("frames", COUNT)
    columns = timing.get("columns", COLUMNS)
    frame_ms = timing.get("frameMs", FRAME_MS)
    assert 0 < columns <= count and frame_ms > 0
    rows = (count + columns - 1) // columns
    assert WIDTH * columns <= 2048 and HEIGHT * rows <= 2048
    center_x, center_y, radius_x, radius_y = options.get("opening", DEFAULT_OPENING)
    out = root.parents[3] / "outputs" / root.name
    with Image.open(root / "master.png") as master:
        assert master.mode == "RGBA" and master.getchannel("A").getextrema() == (0, 255)
        alpha = master.getchannel("A")
        left, top, right, bottom = alpha.point(lambda value: 255 if value >= 32 else 0).getbbox()
        scale = options.get("artHeight", 177) / (bottom - top)
        offset_x = WIDTH / 2 - center_x * scale
        offset_y = 186 - bottom * scale
        # Crop and downsample together so transparent borders keep soft premultiplied edges.
        cropped = master.crop((left - 10, top - 10, right + 10, bottom + 10))
        cropped = cropped.resize((round(cropped.width * scale), round(cropped.height * scale)),
                                 Image.Resampling.LANCZOS)
        base = Image.new("RGBA", (WIDTH, HEIGHT))
        position = (round(offset_x + (left - 10) * scale), round(offset_y + (top - 10) * scale))
        if options.get("contactShadow"):
            # Reuse the game's existing soft shadow beneath the grounded portal.
            shadow_width, shadow_height = options.get("shadowSize", [122, 19])
            with Image.open(root / "shadow.png") as shadow:
                matte = shadow.getchannel("A")
                matte = matte.crop(matte.getbbox()).resize((shadow_width, shadow_height), Image.Resampling.LANCZOS)
                contact = Image.new("RGBA", matte.size, (54, 47, 35, 0))
                contact.putalpha(matte.point(lambda value: round(value * 0.34)))
                base.alpha_composite(contact, ((WIDTH - shadow_width) // 2 + 6, HEIGHT - shadow_height))
            base.alpha_composite(cropped, position)
        else:
            base.paste(cropped, position)
    still = np.asarray(base)
    y, x = np.indices((HEIGHT, WIDTH), dtype=np.float32)
    cx, cy = offset_x + center_x * scale, offset_y + center_y * scale
    rx, ry = radius_x * scale, radius_y * scale
    nx, ny = (x - cx) / rx, (y - cy) / ry
    radius, angle = np.hypot(nx, ny), np.arctan2(ny, nx)
    envelope = 1 - smoothstep(0.73, 0.96, radius)
    envelope[radius >= 0.96] = 0
    interior = envelope > 0
    assert np.all(still[interior, 3] >= 247)
    painted = still[:, :, :3].astype(np.float32)

    def pose(phase):
        if phase == 0:
            return still.copy()
        # The moving current is elliptical in screen space. The inner streaks bend
        # toward the center while the ring's light and geometry remain anchored.
        flow = phase + 0.23 * np.sin(phase) * (1 - radius)
        direction = angle - flow
        ripple = 0.021 * np.sin(2 * angle - phase) * np.sin(phase / 2) ** 2
        sample_radius = radius * (1 + ripple)
        sx = cx + rx * sample_radius * np.cos(direction)
        sy = cy + ry * sample_radius * np.sin(direction)
        color = np.stack([map_coordinates(channel, [sy, sx], order=1, mode="nearest", prefilter=False)
                          for channel in np.moveaxis(painted, -1, 0)], axis=-1)
        frame = still.copy()
        mixed = painted + (color - painted) * envelope[:, :, None]
        frame[:, :, :3][interior] = np.uint8(np.rint(mixed[interior]))
        return frame

    phases = [2 * np.pi * index / count for index in range(count)]
    poses = [pose(phase) for phase in phases]
    assert np.max(np.abs(pose(2 * np.pi).astype(int) - still.astype(int))) <= 1
    assert all(np.array_equal(frame[~interior], still[~interior]) for frame in poses)
    assert all(np.array_equal(frame[:, :, 3], still[:, :, 3]) for frame in poses)
    assert len({frame.tobytes() for frame in poses}) == count
    deltas = [float(np.abs(frame.astype(float) - poses[(index + 1) % count])[interior, :3].mean())
              for index, frame in enumerate(poses)]
    assert 0 < deltas[-1] <= max(deltas[:-1]) * 1.1
    sheet = Image.new("RGBA", (WIDTH * columns, HEIGHT * rows))
    frames = []
    for index, pixels in enumerate(poses):
        x_pos, y_pos = index % columns * WIDTH, index // columns * HEIGHT
        sheet.paste(Image.fromarray(pixels), (x_pos, y_pos))
        frames.append({"x": x_pos, "y": y_pos, "durationMs": frame_ms})
    base.save(root / "textures/portal.png", optimize=True)
    sheet.save(root / "textures/portal-current.png", optimize=True)
    animation = {"frameWidth": WIDTH, "frameHeight": HEIGHT, "anchor": [WIDTH // 2, HEIGHT],
                 "pixelScale": options.get("pixelScale", 1.18), "offset": [0, 0], "frames": frames}
    (root / "frames.json").write_text(json.dumps(animation, indent=2) + "\n", encoding="utf-8")
    qa = {"frames": count, "periodMs": count * frame_ms, "atlasSize": sheet.size,
          "movingPixels": int(interior.sum()), "changesOutsideOpening": 0,
          "alphaChanges": 0, "maximumStepMeanRgbDelta": round(max(deltas), 3),
          "wrapMeanRgbDelta": round(deltas[-1], 3)}
    (out / "motion-qa.json").write_text(json.dumps(qa, indent=2) + "\n", encoding="utf-8")
    panel = Image.new("RGBA", (WIDTH * 4, HEIGHT), (180, 160, 132, 255))
    for index in range(4):
        panel.alpha_composite(Image.fromarray(poses[index * count // 4]), (WIDTH * index, 0))
    panel.convert("RGB").save(out / "flow-phases.png")
    print(json.dumps(qa))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", nargs="?", default=ROOT, type=Path)
    main(parser.parse_args().source.resolve())
