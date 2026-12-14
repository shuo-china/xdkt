"""Create a QA sheet from the paired Chrome screenshots and check the installed resources."""
from assemble import *
from PIL import ImageFont

def sheet(dest, variants):
    w,h=344,744
    margin, gap, sep=24,12,34
    canvas=Image.new('RGB',(4*w+margin*2+gap*2+sep,h+88),'#22181c')
    draw=ImageDraw.Draw(canvas)
    face=ImageFont.truetype('C:/Windows/Fonts/msyhbd.ttc',23)
    for i,(view,title) in enumerate(variants):
        x=margin+(w+gap)*i+(sep-gap)*(i//2)
        ink='#ffd493' if view.startswith('after') else '#d4c4bc'
        draw.text((x,32),title,fill=ink,font=face,anchor='lm')
        screen=Image.open(out/(view+'.png')).convert('RGB')
        assert screen.size==(780,1688)
        canvas.paste(screen.resize((w,h),Image.Resampling.LANCZOS),(x,64))
    canvas.save(out/dest,quality=95,subsampling=0)
sheet('before-after.jpg',[
    ('before-390-thicket','营地通道  ·  调整前'),('after-390-thicket','营地通道  ·  调整后'),
    ('before-390-west','西侧岩岸  ·  调整前'),('after-390-west','西侧岩岸  ·  调整后')])
sheet('new-passages.jpg',[
    ('after-390-west-bay','西侧湾口'),('after-390-passage','北侧岔路'),
    ('after-390-south','南侧熔岩岸'),('after-390-inside','内圈岩壁')])

report=read(art/'registration.json')
m=read(live)
assert sha(live)==report['candidate'] and sha(mini)==sha(art/'minimap.png')
assert read(active)['revision']==rev
for n,h in report['textures'].items():
    assert sha(rundir/n)==sha(folder/n)==h and (rundir/(n+'.meta')).exists()
for a in m['scene']['floorChunks']+list(m['scene']['assets'].values()):
    assert sha(res/(a['texture']+'.png'))==a['sha256']
assert read(out/'bundle-current.json')['status']=='pass'
nav=read(out/'nav-current/nav-report.json')
assert nav['status']=='pass' and not nav['thinGaps'] and not nav['unreachablePockets']
qa=read(out/'preview/preview-qa.json')
assert qa['status']=='pass' and qa['verify']['routesOk']
data=read(out/'native.json')
assert data['after']==report['newReachable']==data['standable'] and data['before']==report['oldReachable']
checks={}; release=None
for width in [320,390,1280]:
    sweep=read(out/('views-after-%s.json'%width))
    real=read(out/('play-%s.json'%width))
    assert not sweep['errors'] and not sweep['warnings'] and not real['errors']
    assert sweep['data']['byKind']==data['normalCounts']
    assert all(s['plate']>0 and s['ready'] for s in sweep['samples'])
    assert real['home']=={'id':'mengzhong','surround':'none'}
    this=real['base']['src'].split('/v/')[1].split('/')[0]
    if release:assert this==release
    release=this
    checks[width]=dict(views=len(sweep['samples']),entryWalk=[real['base']['start'],real['stop']],crossings=real['pathTests'],returnToTown=real['home'])
def worst(mask):
    labeled,num=ndi.label(mask)
    return int(np.bincount(labeled.ravel())[1:].max(initial=0)) if num else 0
def scan(p):
    a=np.array(Image.open(p).convert('RGB'))
    r,g,b=a.transpose(2,0,1)
    return dict(black=worst((r<10)&(g<10)&(b<10)),green=worst((r==78)&(g==104)&(b==43)))
scans={p.name:scan(p) for p in sorted(out.glob('after-*.png'))}
before=scan(out/'before-390-west.png')
largest={k:max(s[k] for s in scans.values()) for k in before}
print('blank areas',before,largest,len(scans))
assert max(largest.values())<1024
save(out/'edge-scans.json',dict(beforeWest=before,highest=largest,largestContiguousPixels=scans))
summary=dict(revision=rev,release=release,localTestUrl='http://127.0.0.1:9400/?map=scorchingCanyon&test=1',
    resources=read(art/'last-install.json'),artwork={n:sha(art/n)for n in ['rim.png','plate.png','rim-prompt.txt','plate-prompt.txt']},
    map={k:v for k,v in report.items() if k not in ['textures','retainedPropIndices','groundDressingIndices']},
    walk={k:v if type(v)!=list else len(v) for k,v in data.items()},previouslyBlocked=sum(bool(w['blockedBefore'])for w in data['manual']),
    checkpoints=checks,edgeScans=dict(screenshots=len(scans),beforeWest=before,afterMax=largest),
    occludedByCliffs=read(out/'visibility.json'),walkablePreview=qa['verify'],
    scope='Local Chrome QA uses the test save. Extra HP for movement, two repositioned starts for the west and north crossings. No physical devices or production server.')
save(out/'summary.json',summary)
print(release,summary['walk'])
