"""Calibrate Project inventory centering in source-PNG pixels (no artwork changes)."""
from pathlib import Path
from PIL import Image
import argparse,hashlib,json,math,subprocess,sys
R=Path(__file__).resolve().parents[1]
CAT=R/'assets/resources/data/backpack-catalog.json'
OUT=R/'reports/equipment-independent-scale-20261102'
def measure(item):
    p=R/'assets/resources'/(item['texture']+'.png')
    im=Image.open(p).convert('RGBA');assert im.size==(item['width'],item['height'])
    a=im.getchannel('A');angle=math.radians(item['displayRotation']);c=math.cos(angle);s=math.sin(angle)
    lo_x=lo_y=float('inf');hi_x=hi_y=-float('inf')
    for y in range(im.height):
        for x in range(im.width):
            if not a.getpixel((x,y)):continue
            for dx in (0,1):
                for dy in (0,1):
                    px=x+dx-im.width/2;py=im.height/2-y-dy
                    rx=px*c-py*s;ry=px*s+py*c
                    lo_x=min(lo_x,rx);hi_x=max(hi_x,rx);lo_y=min(lo_y,ry);hi_y=max(hi_y,ry)
    return [lo_x,lo_y,hi_x,hi_y],hashlib.sha256(p.read_bytes()).hexdigest()
def main():
    global OUT
    ap=argparse.ArgumentParser();ap.add_argument('action',choices=['install','verify']);args=ap.parse_args()
    current_all=R/'art-source/ui/inventory-icons-active.json'
    if current_all.exists():
        subprocess.run([sys.executable,'-X','utf8',str(R/'tools/inventory-redesign.py'),'verify'],check=True)
        return
    active=R/'art-source/weapons/inventory-icons-active.json'
    if active.exists():
        current=json.loads(active.read_text(encoding='utf-8'))
        OUT=R/'reports'/current['version']
        subprocess.run([sys.executable,'-X','utf8',str(R/current['tool']),args.action],check=True)
        # The derived tool owns all baked rotations and converted optical nudges.
        args.action='verify'
    catalog=json.loads(CAT.read_text(encoding='utf-8'));display=catalog['equipmentDisplay'];base=max(display['baseWidth'],display['baseHeight']);scale=112/base;assert display=={'baseWidth':400,'baseHeight':400}
    bounds={};rows=[]
    for i in catalog['items']:
        b,sha=measure(i);bounds[i['id']]=b
        if i['kind']!='weapon':continue
        offset=[round(-(b[0]+b[2])/2,10),round(-(b[1]+b[3])/2,10)]
        # Preserve explicitly authored visual nudges when recalibrating a rotated silhouette.
        adjustment=i.get('displayOffsetAdjustment',[0,0])
        offset=[round(v+a,10) for v,a in zip(offset,adjustment)]
        if args.action=='install':
            i['displayOffset']=offset;i.pop('displayScale',None)
        else:
            assert all(abs(x-y)<1e-8 for x,y in zip(i['displayOffset'],offset)),i['id']
            assert 'displayScale' not in i,i['id']
        w=(b[2]-b[0])*scale;h=(b[3]-b[1])*scale
        for view,size in [('grid',112),('worn',124),('detail',210)]:
            assert max(b[2]-b[0],b[3]-b[1])*(size/base)<size-8,i['id']
            assert all(abs(x*(size/base)+offset[0]*(size/base))<size/2 for x in (b[0],b[2])),i['id']
            assert all(abs(y*(size/base)-2+offset[1]*(size/base))<size/2 for y in (b[1],b[3])),i['id']
        rows.append({'id':i['id'],'name':i['name'],'size':[i['width'],i['height']],'angle':i['displayRotation'],'offset':offset,'gridVisibleSize':[w,h],'sha256':sha,'review':'Suitable: whole silhouette visible and centered; retain current angle.'})
    assert len(rows)==18
    if args.action=='install':CAT.write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    OUT.mkdir(parents=True,exist_ok=True)
    (OUT/'alpha-bounds.json').write_text(json.dumps(bounds,indent=2),encoding='utf-8')
    (OUT/'weapon-layout-validation.json').write_text(json.dumps({'equipmentDisplay':display,'offsetUnits':'source PNG pixels','weapons':rows},ensure_ascii=False,indent=2),encoding='utf-8')
    print('PASS:',len(rows),'weapons; shared scale',scale,'all alpha pixels centered and inside icon region; 0 PNG changes')
if __name__=='__main__':main()
