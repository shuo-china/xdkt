"""Extract the approved footer artwork without redrawing any face or caption."""
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
CROPS = {
    "unlock": (686, 210, 915, 314),
    "wear": (926, 210, 1351, 314),
    "lock": (666, 497, 880, 599),
    "wear-left": (886, 497, 1130, 599),
    "wear-right": (1134, 497, 1376, 599),
    "remove": (929, 787, 1355, 891),
}


def extract(board, box):
    rgb = np.asarray(board.crop(box), dtype=np.float32)
    width = rgb.shape[1]
    left = np.median(rgb[:, :4], axis=1)[:, None]
    right = np.median(rgb[:, -4:], axis=1)[:, None]
    ramp = np.linspace(0, 1, width)[None, :, None]
    paper = left * (1 - ramp) + right * ramp
    delta = paper - rgb

    # The continuous dark rim defines the opaque face, including lighter highlights and type.
    dark = (np.max(delta, axis=2) >= 62).astype(np.uint8)
    closed = cv2.morphologyEx(dark, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    contours, _ = cv2.findContours(closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    face = np.zeros(dark.shape, np.uint8)
    cv2.drawContours(face, [max(contours, key=cv2.contourArea)], -1, 1, cv2.FILLED)
    assert np.count_nonzero(face) > face.size * .66

    # Uncomposite the translucent rim and contact shadow from the concept's parchment.
    near = cv2.distanceTransform(1 - face, cv2.DIST_L2, cv2.DIST_MASK_PRECISE) <= 7
    shade = np.median(delta, axis=2)
    weight = np.median(paper, axis=2) - 78
    soft = np.clip((shade - 2.5) / weight, 0, 1)
    alpha = np.where(face, 1, np.where(near, soft, 0))
    alpha[alpha < .02] = 0
    foreground = np.clip(paper - delta / np.maximum(alpha[:, :, None], .001), 0, 255)
    rgba = np.concatenate((foreground, alpha[:, :, None] * 255), axis=2).round().astype(np.uint8)
    image = Image.fromarray(rgba)
    return image.crop(image.getbbox())


def main():
    board = Image.open(HERE / "approved.png").convert("RGB")
    assert board.size == (1487, 1058)
    rows = [("unlock", "wear"), ("lock", "wear-left", "wear-right"), ("remove",)]
    atlas = Image.new("RGBA", (768, 320))
    frames = {}
    for index, names in enumerate(rows):
        x, y = 4, index * 104 + 4
        for name in names:
            art = extract(board, CROPS[name])
            assert x + art.width <= atlas.width and y + art.height <= atlas.height
            atlas.paste(art, (x, y))
            frames[f"enamel-{name}"] = {"texture": "enamel", "rect": [x, y, art.width, art.height]}
            x += art.width + 8
    atlas.save(HERE / "enamel-footer.png")
    print(json.dumps(frames, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
