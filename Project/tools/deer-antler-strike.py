import argparse
import copy
import hashlib
import json
import re
from pathlib import Path
from animal_frame_art import ART_SCALE, resize_rig


PROJECT = Path(__file__).resolve().parents[1]
PREVIOUS = '513f4a7efdab2157a017e90631a82e9468405731e02ba0f530cb2f0bbc8dfb6d'
OLD = PROJECT / 'art-source/monsters/frame-runtime-masters' / PREVIOUS / 'DeerFramesPixels.json'
LIVE = PROJECT / 'assets/resources/spine/deer-frames/DeerFramesPixels.json'
VIDEO = PROJECT.parent / 'outputs/deer-four-actions-20261113/deer-attack.mp4'
VIDEO_SHA = '6738d51eb32165c34c4f79ac3a891594bd86647582b359e2ac67afa214ef206e'
BASE_PAGE_SHA = '7ff73f32100b485ae1a599ee2f11776b6c98513ac3b2720b70900ab3575d51ef'
PAGE = LIVE.with_name('DeerFrames-h4-p000.png')
# (game seconds, zero-based source video frame), in original playback order.
VIDEO_CUT = [(0,0),(.220,23),(.265,24),(.300,25),(.335,26),(.368,27),
             (.400,82),(.442,83),(.488,84),(.552,85),(.638,87),(.735,106)]


def video_sprite(rgb):
    import cv2
    import numpy as np
    from PIL import Image

    # Same chroma matte, colour spill correction and fixed registration as the other deer clips.
    color = rgb.astype(np.float32)
    red, green, blue = color.transpose(2,0,1)
    excess = green - np.maximum(red,blue)
    alpha = np.clip((45-excess)/30,0,1)
    count, labels, stats, _ = cv2.connectedComponentsWithStats((alpha>.2).astype(np.uint8),8)
    if count < 2:
        raise ValueError('No deer found in the source frame')
    deer = (labels == 1+np.argmax(stats[1:,cv2.CC_STAT_AREA])).astype(np.uint8)
    alpha *= cv2.dilate(deer,np.ones((3,3),np.uint8))
    color[:,:,1] = np.where((alpha>0)&(excess>0),np.minimum(green,np.maximum(red,blue)),green)
    image = Image.fromarray(np.dstack((color.astype(np.uint8),(alpha*255).astype(np.uint8))))
    left,top,right,bottom = image.getbbox()
    scale = 96/470
    cut = image.crop((left,top,right,bottom)).resize(
        (round((right-left)*scale),round((bottom-top)*scale)),Image.Resampling.LANCZOS)
    x,y = round(100+(left-600)*scale),round(144+(top-650)*scale)
    if x<0 or y<0 or x+cut.width>200 or y+cut.height>160:
        raise ValueError('Deer exceeds the calibrated 200 x 160 canvas')
    sprite = Image.new('RGBA',(200,160))
    sprite.alpha_composite(cut,(x,y))
    return sprite


def extract_video(out):
    import cv2
    from PIL import Image

    base = PROJECT / 'art-source/monsters/frame-runtime-masters' / BASE_PAGE_SHA / PAGE.name
    if hashlib.sha256(VIDEO.read_bytes()).hexdigest()!=VIDEO_SHA or hashlib.sha256(base.read_bytes()).hexdigest()!=BASE_PAGE_SHA:
        raise ValueError('Unexpected source video or base atlas')
    page = Image.open(base).convert('RGBA')
    # This extraction reproduces the original registered video cut at 200 x 160.
    # The animal size export uses these same source frames for the larger atlas.
    atlas = (PROJECT / 'art-source/monsters/frame-runtime-masters' /
             '1bcda2494550ea7926793b17f2b41fc49689c50dd2c1674c294ebb63f53678f8' /
             LIVE.with_suffix('.atlas').name).read_text()
    regions = {name: (int(x),int(y)) for name,x,y in re.findall(
        r'^(attack_\d+)\s+rotate: false\s+xy: (\d+), (\d+)\s+size: 200, 160\b',atlas,re.M)}
    if len(regions)!=len(VIDEO_CUT):
        raise ValueError('Unexpected attack regions')
    raw = out/'source-frames'
    raw.mkdir(parents=True,exist_ok=True)
    capture = cv2.VideoCapture(str(VIDEO))
    records = []
    try:
        if capture.get(cv2.CAP_PROP_FPS)!=24 or capture.get(cv2.CAP_PROP_FRAME_COUNT)!=107:
            raise ValueError('Unexpected source video timing')
        for index in range(107):
            ok, frame = capture.read()
            if not ok:
                raise ValueError(f'Failed to decode source frame {index}')
            slot = len(records)
            if slot>=len(VIDEO_CUT) or index!=VIDEO_CUT[slot][1]:
                continue
            name = f'attack_{slot:02}'
            rgb = cv2.cvtColor(frame,cv2.COLOR_BGR2RGB)
            Image.fromarray(rgb).save(raw/f'{index:03}.png')
            sprite = video_sprite(rgb)
            page.paste(sprite,regions[name])
            # At this fixed scale the rightmost 48 columns contain only the head.
            visible = sprite.getchannel('A').point(lambda a: 255 if a>128 else 0)
            muzzle = visible.crop((152,0,200,160)).getbbox()[3]-1
            hoof = visible.getbbox()[3]-1
            records.append(dict(attachment=name,sourceFrame=index,gameTime=VIDEO_CUT[slot][0],
                                muzzleY=muzzle,hoofY=hoof,
                                spriteRgbaSha256=hashlib.sha256(sprite.tobytes()).hexdigest()))
    finally:
        capture.release()
    if len(records)!=len(VIDEO_CUT):
        raise ValueError('Incomplete video cut')
    before = [r['muzzleY'] for r in records if r['gameTime']<=.4]
    after = [r['muzzleY'] for r in records if r['gameTime']>=.4]
    if (before!=sorted(before) or after!=sorted(after,reverse=True) or before[-1]-before[0]<20
            or any(r['hoofY']-r['muzzleY']<32 for r in records)):
        raise ValueError('Expected a single chest-height dip at contact')
    page.save(out/PAGE.name)
    receipt = dict(art_source='existing',source=VIDEO.relative_to(PROJECT.parent).as_posix(),
                   sha256=VIDEO_SHA,sourceFps=24,sourceFrames=107,impactSeconds=.4,
                   frames=records,atlasSha256=hashlib.sha256((out/PAGE.name).read_bytes()).hexdigest())
    (out/'video-cut.json').write_text(json.dumps(receipt,indent=2)+'\n',encoding='utf8')


def smooth(lower, upper, value):
    value = max(0, min(1, (value-lower)/(upper-lower)))
    return value*value*(3-2*value)


def attack_mesh():
    columns = [0,55,79,95,105,114,124,135,143,153,169,200]
    rows = [0,64,93,103,110,118,130,140,160]
    uvs, vertices, triangles = [], [], []
    for row, down in enumerate(rows):
        for col, across in enumerate(columns):
            hoof = smooth(104,140,down)*(1-smooth(135,152,across))
            front = smooth(92,109,across)
            weights = [round(hoof*(1-front),4),round(1-hoof,4)]
            weights.append(round(1-sum(weights),4))
            used = [(index, weight) for index,weight in enumerate(weights) if weight>0]
            vertices.append(len(used))
            for index,weight in used:
                vertices.extend([index,(across-100)*2,(144-down)*2,weight])
            uvs.extend([round(across/200,6),round(down/160,6)])
            if row and col:
                end = row*len(columns)+col
                left, top, corner = end-1, end-len(columns), end-len(columns)-1
                triangles.extend([corner,top,left,top,end,left])
    return dict(type='mesh',path='attack_00',uvs=uvs,triangles=triangles,vertices=vertices,width=400,height=320)


def skeleton():
    if hashlib.sha256(OLD.read_bytes()).hexdigest()!=PREVIOUS:
        raise ValueError('Previous approved deer master does not match')
    old = json.loads(OLD.read_bytes())
    data = copy.deepcopy(old)
    data['bones'].extend([dict(name=name,parent='root') for name in ('deerShoulder','deerForefoot')])
    frames = data['skins'][0]['attachments']['frame']
    frames['attack_00'] = attack_mesh()
    for index in range(1,12):
        key=f'attack_{index:02}'
        frames[key]=dict(type='linkedmesh',path=key,parent='attack_00',width=400,height=320)
    attack = data['animations']['attack']
    # The shoulder drives forward while the forefoot plants at contact.
    keys = [(0,0,0,0),(.12,-4,-1,0),(.22,-8,1,2),(.29,-7,11,15),
            (.34,8,29,12),(.40,37,36,0),(.45,34,36,0),(.53,22,34,0),
            (.60,11,19,8),(.69,3,5,6),(.76,0,0,0),(.80,0,0,0)]
    attack['bones'] = {
        'deerShoulder': {'translate': [dict(time=t,x=shoulder,y=0) for t,shoulder,_,_ in keys]},
        'deerForefoot': {'translate': [dict(time=t,x=foot_x,y=foot_y) for t,_,foot_x,foot_y in keys]},
    }
    attack['slots']['frame']['attachment'] = [
        dict(time=time, name=f'attack_{slot:02}') for slot,(time,_) in enumerate(VIDEO_CUT)
    ]
    return resize_rig(data, ART_SCALE['deer'])


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    mode=parser.add_mutually_exclusive_group()
    mode.add_argument('--emit',action='store_true')
    mode.add_argument('--extract-video',type=Path,metavar='DIRECTORY')
    args=parser.parse_args()
    if args.extract_video:
        extract_video(args.extract_video)
        raise SystemExit
    target=skeleton()
    if args.emit:
        formatted=json.dumps(target,ensure_ascii=False,indent=2)
        mesh=target['skins'][0]['attachments']['frame']['attack_00']
        for field in ('uvs','triangles','vertices'):
            start=formatted.index('"'+field+'": [')+len(field)+4
            end=formatted.index(']',start)+1
            formatted=formatted[:start]+json.dumps(mesh[field],separators=(',',':'))+formatted[end:]
        print(formatted)
    else:
        if json.loads(LIVE.read_bytes())!=target:
            raise ValueError('Live skeleton does not match the approved pose/timing recipe')
        print('PASS: authored deer size, attack mesh, pose and clip timing match the approved sources')
