"""Extract the selected concept's actual icon paint on a separately matted layer."""
from pathlib import Path
import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

source = Path(__file__).resolve().parent
project = source.parents[2]
runtime = project / 'assets/resources/art' / source.name
original = np.array(Image.open(source / 'approved-01-chestnut.png').convert('RGB'), dtype=np.float32)
old_assets = runtime.parent / 'top-message-toast-20261124'


def sample(array, x, y):
    return cv2.remap(array, x.astype(np.float32), y.astype(np.float32),
                     cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT)


def extract(name, registered, canvas):
    # Native concept pixels, with room outside the selected border for color estimation.
    left, top, width, height = registered
    xs = np.arange(left-12, left+width+12)
    ys = np.arange(top-12, top+height+12)
    source_x, source_y = np.meshgrid(xs, ys)
    paint = original[ys[:, None], xs]
    prior_image = np.array(Image.open(old_assets / (name+'.png')).convert('RGBA'))[:, :, 3] / 255.0
    prior = sample(prior_image, (source_x-left+.5)*128/width-.5, (source_y-top+.5)*128/height-.5)
    silhouette = prior > .45
    inside = distance_transform_edt(silhouette)
    outside = distance_transform_edt(~silhouette)

    # Follow the actual band (including the metallic trim) separately on every row.
    background = paint.copy()
    x = np.arange(len(xs))
    for row in range(len(ys)):
        clear = outside[row] >= 6
        for channel in range(3):
            background[row, :, channel] = np.interp(x, x[clear], paint[row, clear, channel])

    # Capture the small shape changes that ImageGen made to the old silhouette.
    # The original outline is crisp. Keep only a narrow antialiased ring outside it.
    delta = paint - background
    contrast = np.linalg.norm(delta, axis=2)
    candidate = ((contrast > 19) & (outside <= 3.5)) | (inside >= 2.25)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(candidate.astype('uint8'), connectivity=8)
    keep = [i for i in range(1,n) if np.any((labels == i) & (inside >= 2.25))]
    fg = np.isin(labels, keep)
    d_in = distance_transform_edt(fg)
    d_out = distance_transform_edt(~fg)
    # Local edge color provides an opacity estimate on both dark and bright edges.
    nearest = distance_transform_edt(d_in < 1.5, return_distances=False, return_indices=True)
    edge_color = paint[tuple(nearest)] - background
    dot = np.sum(delta * edge_color, axis=2)
    alpha = np.clip(dot / np.maximum(5.0,np.sum(edge_color**2,axis=2)), 0, 1)
    alpha = np.where(fg, np.maximum(.65,alpha), alpha)
    alpha = np.where((d_out > 1.5) | ((~fg) & (contrast < 6)), 0, alpha)
    alpha = np.where(d_in >= 1.5, 1, alpha)
    alpha = np.where(alpha >= .045, alpha, 0).astype('float32')
    # Undo composition in the transparent fringe. Keep the selected interior RGB verbatim.
    unblended = np.clip(background + delta / np.maximum(.01,alpha[:,:,None]), 0, 255)
    premul = unblended * alpha[:,:,None]

    # Locate the source cutout in an exact 30 CSS-pixel box, from the actual Cocos
    # screenshot geometry on a 390-wide mobile canvas (1430 / 390 source pixels).
    left_css, top_css, board_offset = canvas
    axis = (np.arange(128, dtype=np.float32)+.5) * 30/128
    target_x, target_y = np.meshgrid((axis+left_css)*1430/390-.5-xs[0],
                                    (axis+top_css)*1430/390+board_offset-.5-ys[0])
    output_alpha = sample(alpha,target_x,target_y)
    output_rgb = sample(premul,target_x,target_y)/np.maximum(.001,output_alpha[:,:,None])
    # Linear texture filtering sees neighboring RGB. Edge bleed supplies the nearest
    # foreground color there, even when source alpha quantizes to zero.
    opacity = np.clip(np.rint(output_alpha * 255), 0, 255).astype('uint8')
    fringe, nearest = distance_transform_edt(opacity == 0, return_indices=True)
    output_rgb = output_rgb[tuple(nearest)]
    output_rgb[fringe > 2] = 0
    rgba = np.dstack([np.clip(np.rint(output_rgb), 0, 255).astype('uint8'), opacity])
    file = name+'.png'
    Image.fromarray(rgba).save(source / file,optimize=True)
    (runtime / file).write_bytes((source / file).read_bytes())


extract('hammer', (377,210,109,111), (102.6486328125,57.2633333333,0))
extract('warning', (516,625,110,111), (140.6,9.25,592))
