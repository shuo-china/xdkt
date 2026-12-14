"""Fit the lower blade into the horizontal joint of the live plaza paving."""
import hashlib
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

source = Path(__file__).resolve().parent
resources = source.parents[2] / 'assets/resources'
map_file = resources / 'data/maps/mengzhong.json'
world = json.loads(map_file.read_text('utf8'))
scene = world['scene']
prop = next(p for p in scene['props'] if p['assetId'] == 'mengzhong-level-ranking-statue')
asset = scene['assets'][prop['assetId']]
runtime = resources / (asset['texture'] + '.png')
old = np.asarray(Image.open(source/'previous.png').convert('RGBA'))
study = np.asarray(Image.open(source/'sword-study.png').convert('RGB'))[94:1102,162:980].copy()
height, width = old.shape[:2]
y, x = np.indices((height, width), dtype=np.float32)
rgb = study.astype(np.float32)
# Reconstruct edge coverage using the neighboring painted pixel and the key color.
key = np.median(rgb[:5].reshape(-1,3),axis=0)
pink = np.minimum(rgb[:,:,0]-rgb[:,:,1],rgb[:,:,2]-rgb[:,:,1])
core = (pink < -8).astype(np.uint8)
core = cv2.erode(core,np.ones((3,3),np.uint8))
_, labels = cv2.distanceTransformWithLabels(1-core,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
palette = np.zeros((labels.max()+1,3),np.float32)
palette[labels[core>0]] = rgb[core>0]
edge_color = palette[labels]
delta = edge_color-key
alpha = np.clip(np.sum((rgb-key)*delta,axis=2)/np.maximum(1,np.sum(delta*delta,axis=2)),0,1)
alpha[pink>190] = 0
alpha[core>0] = 1
color = np.where(core[:,:,None]>0,rgb,edge_color)

# Keep the head, claws, hilt and upper blade registered to the approved painting.
mix = np.clip((y-476)/42,0,1)
old_alpha = old[:,:,3].astype(np.float32)/255
coverage = alpha*mix+old_alpha*(1-mix)
premul = color*(alpha*mix)[:,:,None]+old[:,:,:3]*(old_alpha*(1-mix))[:,:,None]

# Locate the recessed joint separately in each column of the two adjoining authored floor tiles.
tile_scale = 1198.08/1024
origin_y = 3594.24
tiles = [np.array(Image.open(resources/f'maps/mengzhong-warm-daylight-20261205/floor-{i}.png').convert('L')) for i in (6,7)]
ground = np.concatenate(tiles,axis=1)
scene_scale = prop['height']/height
floor_x = np.rint(1024 + (x[0]-width/2)*scene_scale/tile_scale).astype(int)
joint_rows = 707+np.argmin(ground[707:714, floor_x],axis=0)
joint_rows = cv2.medianBlur(joint_rows.astype(np.float32)[None,:],5).ravel()
joint_y = origin_y+(joint_rows+.5)*tile_scale
joint = height+(joint_y-prop['y'])/scene_scale
# Compress only the last section of the tail/blade to meet the existing grout line.
target_y = float(np.median(joint))
s0 = 585.
src_foot = 1081-94
read_y = np.where(y<s0,y,s0+(y-s0)*(src_foot-s0)/(target_y+3-s0)).astype(np.float32)
a = cv2.remap(coverage,x,read_y,cv2.INTER_LINEAR)
c = cv2.remap(premul,x,read_y,cv2.INTER_LINEAR) / np.maximum(a[:,:,None],.001)
a *= np.clip(joint[None,:]-.3-y,0,1)
# Darken only the rooted edge and turn the existing grout into the front lip.
tone = 1-.15*np.exp(-np.maximum(0,joint[None,:]-y)/12)
c *= tone[:,:,None]
# Project a soft, short shadow in the same light as the town. It uses the silhouette,
# so the heaviest contact lies directly beneath the blade instead of circling it.
foot_x = float(np.mean(np.nonzero(a[round(target_y)-5]>.8)[0]))
projection = np.float32([[.50,-.21,.50*foot_x+.21*target_y],
                         [.014,.090,.91*target_y-.014*foot_x]])
fade = np.clip(.23-.06*(target_y-y)/max(target_y,1),.15,.25)
cast = cv2.warpAffine((a*fade).astype(np.float32),projection,(width,height))
cast = cv2.GaussianBlur(cast,(0,0),8.0)
contact = .38*np.exp(-((x-foot_x-4)/77)**4-((y-target_y)/6.5)**2)
shadow = np.clip(cast+contact,0,.48)
out_a = a+(1-a)*shadow
shade_color=np.array([69,62,49],np.float32)
out_c = (c*a[:,:,None]+shade_color*((1-a)*shadow)[:,:,None])/np.maximum(out_a[:,:,None],.001)
out = np.uint8(np.clip(np.rint(np.dstack((out_c,out_a*255))),0,255))
out[out[:,:,3]==0]=0
Image.fromarray(out).save(runtime)
asset['sha256']=hashlib.sha256(runtime.read_bytes()).hexdigest()
map_file.write_text(json.dumps(world,ensure_ascii=False,separators=(',',':')),encoding='utf8')
print('registered joint in world source px',np.unique(joint_y).tolist(),'asset',asset['sha256'])
