"""Convert the painted portal into registered Cocos animation cells."""

import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import label, map_coordinates, maximum_filter


SOURCE = Path(__file__).resolve().parent
WIDTH, HEIGHT = 96, 176
COLUMNS, FRAME_COUNT, FRAME_MS = 8, 48, 60


def ease(start, end, value):
    t = np.clip((value - start) / (end - start), 0, 1)
    return t * t * (3 - 2 * t)


def clean_alpha(pixels):
    alpha = pixels[:, :, 3]
    visible = alpha > 4
    islands, count = label(visible, structure=np.ones((3, 3)))
    attached = np.zeros(count + 1, dtype=bool)
    attached[islands[maximum_filter(alpha, size=5) >= 32]] = True
    pixels[~(visible & attached[islands])] = 0
    return pixels


def paint_frames():
    master = np.asarray(Image.open(SOURCE / "master.png").convert("RGBA"), dtype=np.float32) / 255
    alpha = master[:, :, 3]
    ys, xs = np.where(alpha > 0.03)
    left, top = xs.min(), ys.min()
    right, bottom = xs.max() + 1, ys.max() + 1
    scale = min((WIDTH - 10) / (right - left), (HEIGHT - 10) / (bottom - top))
    y, x = np.indices((HEIGHT, WIDTH), dtype=np.float32)
    x = (x + 0.5 - WIDTH / 2) / scale + (left + right) / 2
    y = (y + 0.5 - HEIGHT / 2) / scale + (top + bottom) / 2
    master[:, :, 3] *= ease(0.018, 0.07, alpha)
    master[:, :, :3] *= master[:, :, 3:]

    # The painted rim is nearly vertical. Elliptical coordinates keep the flow
    # inside it and let the inner brushstrokes make a continuous circuit.
    cx, cy, rx, ry = 468, 834, 314, 598
    nx, ny = (x - cx) / rx, (y - cy) / ry
    radius, angle = np.hypot(nx, ny), np.arctan2(ny, nx)
    inner = (1 - ease(0.72, 0.98, radius)) * 0.88
    halo = ease(0.74, 0.98, radius) * (1 - ease(1.30, 1.53, radius))

    def sample(sample_x, sample_y):
        return np.stack([
            map_coordinates(channel, [sample_y, sample_x], order=1, mode="constant", prefilter=False)
            for channel in np.moveaxis(master, -1, 0)
        ], axis=-1)

    def at_phase(phase):
        rim_wave = halo * np.sin(3 * angle - phase + 2 * radius)
        base = sample(x - 10 * nx * rim_wave, y - 15 * ny * rim_wave)
        # Counter-rotate sample positions so the visible current moves clockwise.
        flow_angle = angle - phase - 0.10 * np.sin(phase - 5 * radius)
        flow_radius = radius + 0.035 * radius * np.sin(2 * angle - phase + 6 * radius)
        flow = sample(cx + rx * flow_radius * np.cos(flow_angle),
                      cy + ry * flow_radius * np.sin(flow_angle))
        frame = base + (flow - base) * inner[:, :, None]
        rim_light = halo * (np.maximum(0, np.cos(2 * angle - phase + 1.8 * radius)) ** 4)
        frame[:, :, :3] *= (1 + 0.17 * rim_light - 0.045 * halo)[:, :, None]
        a = frame[:, :, 3:]
        frame[:, :, :3] = np.divide(frame[:, :, :3], a, out=np.zeros_like(frame[:, :, :3]), where=a > 0.002)
        return np.uint8(np.rint(np.clip(frame, 0, 1) * 255))

    frames = [at_phase(2 * np.pi * i / FRAME_COUNT) for i in range(FRAME_COUNT)]
    assert np.max(np.abs(at_phase(0).astype(int) - at_phase(2 * np.pi).astype(int))) <= 1
    return [clean_alpha(pixels) for pixels in frames]


def main():
    frames = paint_frames()
    sheet = Image.new("RGBA", (WIDTH * COLUMNS, HEIGHT * (FRAME_COUNT // COLUMNS)))
    cells = []
    bounds = []
    for index, pixels in enumerate(frames):
        frame = Image.fromarray(pixels)
        left, top, right, bottom = frame.getbbox(alpha_only=True)
        assert min(left, top, WIDTH - right, HEIGHT - bottom) >= 1, (index, frame.getbbox())
        bounds.append([left, top, right, bottom])
        x, y = index % COLUMNS * WIDTH, index // COLUMNS * HEIGHT
        sheet.paste(frame, (x, y))
        cells.append({"x": x, "y": y, "durationMs": FRAME_MS})
    assert len({pixels.tobytes() for pixels in frames}) == FRAME_COUNT
    Image.fromarray(frames[0]).save(SOURCE / "textures/portal.png", optimize=True)
    sheet.save(SOURCE / "textures/portal-current.png", optimize=True)
    metadata = {
        "frameWidth": WIDTH, "frameHeight": HEIGHT, "anchor": [WIDTH // 2, HEIGHT],
        "pixelScale": 1.25, "offset": [0, 0], "frames": cells,
    }
    (SOURCE / "frames.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"frames": len(frames), "loopMs": FRAME_COUNT * FRAME_MS,
                      "sheet": sheet.size, "alphaBounds": [min(b[0] for b in bounds),
                      min(b[1] for b in bounds), max(b[2] for b in bounds), max(b[3] for b in bounds)]}))


if __name__ == "__main__":
    main()
