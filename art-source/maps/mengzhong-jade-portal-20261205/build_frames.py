"""Package the hand-painted jade vapor and its animated currents for Cocos."""

import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import label, map_coordinates, maximum_filter


SOURCE = Path(__file__).resolve().parent
WIDTH, HEIGHT = 112, 160
COLUMNS, COUNT, FRAME_MS = 8, 48, 80


def ease(start, end, value):
    t = np.clip((value - start) / (end - start), 0, 1)
    return t * t * (3 - 2 * t)


def clean_alpha(frame):
    alpha = frame[:, :, 3]
    visible = alpha > 4
    islands, count = label(visible, structure=np.ones((3, 3)))
    attached = np.zeros(count + 1, dtype=bool)
    attached[islands[maximum_filter(alpha, size=5) >= 32]] = True
    frame[~(visible & attached[islands])] = 0
    return frame


def paint_frames():
    art = np.asarray(Image.open(SOURCE / "master.png").convert("RGBA"), dtype=np.float32) / 255
    alpha = art[:, :, 3]
    ys, xs = np.where(alpha > 0.075)
    center_x, center_y = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
    scale = min((WIDTH - 22) / np.ptp(xs), (HEIGHT - 20) / np.ptp(ys))
    art[:, :, 3] *= ease(0.03, 0.13, alpha)
    art[:, :, :3] *= art[:, :, 3:]

    y, x = np.indices((HEIGHT, WIDTH), dtype=np.float32)
    x = (x + 0.5 - WIDTH / 2) / scale
    y = (y + 0.5 - HEIGHT / 2) / scale
    rx, ry = 353, 470

    def sample(radius, angle):
        source_x = center_x + rx * radius * np.cos(angle)
        source_y = center_y + ry * radius * np.sin(angle)
        return np.stack([
            map_coordinates(channel, [source_y, source_x], order=1, mode="constant", prefilter=False)
            for channel in np.moveaxis(art, -1, 0)
        ], axis=-1)

    def pose(phase):
        nx, ny = x / rx, (y - 10 * np.sin(phase)) / ry
        angle = np.arctan2(ny, nx)
        radius = np.hypot(nx, ny)
        # The painted cloud shapes coil and relax in a travelling wave.
        wave = angle * 2 - phase
        belt = sample(radius - 0.055 * np.sin(wave), angle - 0.22 * np.sin(wave - radius))
        top_light = np.clip(0.6 - 0.4 * np.sin(angle), 0, 1)
        glint = 0.5 + 0.5 * np.cos(angle - phase - radius)
        belt[:, :, :3] *= (0.91 + 0.10 * top_light + 0.11 * glint)[:, :, None]
        belt *= 0.98
        # A second pass of the painted strands circulates inside the opening.
        # Clear pixels at its center retain the actual stone and dragon below.
        mist = sample(radius * 1.48 + 0.035 * np.sin(2 * angle - phase),
                      angle - phase + 0.56 * radius)
        mist_weight = 0.33 * ease(0.23, 0.40, radius) * (1 - ease(0.57, 0.80, radius))
        image = belt + mist * mist_weight[:, :, None] * (1 - belt[:, :, 3:])
        a = image[:, :, 3:]
        image[:, :, :3] = np.divide(image[:, :, :3], a, out=np.zeros_like(image[:, :, :3]), where=a > 0.002)
        return np.uint8(np.rint(np.clip(image, 0, 1) * 255))

    assert np.max(np.abs(pose(0).astype(int) - pose(2 * np.pi).astype(int))) <= 1
    return [clean_alpha(pose(2 * np.pi * i / COUNT)) for i in range(COUNT)]


def main():
    poses = paint_frames()
    sheet = Image.new("RGBA", (WIDTH * COLUMNS, HEIGHT * (COUNT // COLUMNS)))
    frames = []
    for i, pose in enumerate(poses):
        img = Image.fromarray(pose)
        left, top, right, bottom = img.getbbox(alpha_only=True)
        assert min(left, top, WIDTH - right, HEIGHT - bottom) >= 1
        assert pose[HEIGHT // 2, WIDTH // 2, 3] == 0
        x, y = i % COLUMNS * WIDTH, i // COLUMNS * HEIGHT
        sheet.paste(img, (x, y))
        frames.append({"x": x, "y": y, "durationMs": FRAME_MS})
    assert len({pose.tobytes() for pose in poses}) == COUNT
    Image.fromarray(poses[0]).save(SOURCE / "textures/portal.png", optimize=True)
    sheet.save(SOURCE / "textures/portal-current.png", optimize=True)
    animation = {
        "frameWidth": WIDTH, "frameHeight": HEIGHT, "anchor": [WIDTH // 2, HEIGHT],
        "pixelScale": 1.28, "offset": [0, 0], "frames": frames,
    }
    (SOURCE / "frames.json").write_text(json.dumps(animation, indent=2) + "\n", encoding="utf-8")
    print(f"{COUNT} poses, {COUNT * FRAME_MS} ms, {sheet.width}x{sheet.height} atlas")


if __name__ == "__main__":
    main()
