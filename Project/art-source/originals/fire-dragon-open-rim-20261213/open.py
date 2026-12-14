from study import *
from scipy.spatial import cKDTree
from math import hypot
from copy import deepcopy
import random
# The floor uses the same diamond lattice as the original banks.
nv,nu=np.indices(terrain['lava'].shape); nv+=25;nu+=105
# Shorten only the two projecting lava tongues that completely seal the west cove and north spur.
west=(nu>=206)&(nu<=217)&(nv>=228)&(nv<=233)&~((nv==228)&(nu>=212)&(nu<=215))
spur=(nu>=305)&(nu<=317)&(nv>=143)&(nv<=149)&~((nv==149)&(nu<=309))
lava=terrain['lava']&~(west|spur)
dry=(depth>=4)&~sample(lava)
assert np.array_equal(build(foot),old)
def xy_prop(i):
    x,y=pos[i]['foot']
    return (x,y+28)
# Roadless, continuous open space at the two camp crossings, western entry,
# southeast bend, slope into the southern loop and the upper spur.
lanes=[
 [(-127.75,12),(-127.75,-11),(-125,-17)],
 [(-142,-6.5),(-127,-6.5),(-114,-5),(-103,1)],
 [(-131,7),(-137,-.5),(-141,-10)],
 [(-145,24),(-129,20),(-117,19),(-100,23)],
 [(-161,17),(-147,25),(-141,24)],
 [(-65,71),(-45,61),(-33,56),(-12,55),(1,50),(3,37),(8,27)],
 [(23,24),(34,33),(48,47)],
 [(48,7),(61,9),(67,18),(68,25)],
 [(59,8),(76,14),(96,20)],
 [(70,-9),(86,-5),(94,-4)],
 [(39,-37),(46,-30),(54,-26),(62,-20)],
 [(-39,-75),(-29,-81),(-22,-85)],
 [(-144,-13),(-126,-22),(-115,-31)],
]
def lane_gap(x,y):
    r=999
    for line in lanes:
        for (ax,ay),(bx,by) in zip(line,line[1:]):
            dx,dy=bx-ax,by-ay
            t=min(1,max(0,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)))
            r=min(r,hypot(x-ax-dx*t,y-ay-dy*t))
    return r
def kind(i):return ps[i]['role'].removeprefix('fieldmap5_dec_')
def hut(i):return kind(i).startswith(('fieldmap5_base_Entrance','house','build'))
def flat(i):return kind(i) in ('stone1','stone2','stone3','stone4')
def choose():
    # Preserve landmark buildings. Remove clutter in front of them and at both old choke points.
    randoms=random.Random(12785)
    order=sorted(range(len(ps)),key=lambda i:(0 if hut(i) else 1 if kind(i).startswith('lava') else 2 if kind(i).startswith(('fence','stone1','tree1')) else 3 if i in foot and not flat(i) else 4,randoms.random()))
    keep=set();placed={};detail=set();wetland=sample(lava);dist=ndi.distance_transform_edt(dry)*.5
    for i in order:
        k=kind(i);x,y=xy_prop(i);r,c=rc(x,y)
        gap=lane_gap(x,y)
        if hut(i):sep=2
        elif k.startswith('lava'):
            if not wetland[r,c]:continue
            sep=1.8 if k in ['lava1','lava2'] else .98
        elif flat(i):
            # Tiny loose chips are ground dressing, like the trial meadow's grass flecks.
            if gap<1.0:continue
            sep=1.8
        elif k.startswith('tree'):
            if gap<2.6:continue
            sep=3.1
        elif k.startswith('stone'):
            if gap<3.0:continue
            sep=3.1
        elif k.startswith('fence'):
            if gap<2.6 or dist[r,c]<1:continue
            sep=2.6
        elif k.startswith('skeleton'):
            if gap<1.5:continue
            sep=2.4 if k=='skeleton1' else 2.9
        else:
            if gap<1.6:continue
            sep=1.9
        if not hut(i) and any(hypot(x-px,y-py)<(sep+size)*.5 for px,py,size in placed.values()): continue
        keep.add(i);placed[i]=(x,y,sep)
        if flat(i):detail.add(i)
    # Each rejected item is removed from both the art layer and the collision raster.
    for _ in range(25):
        grid=build(keep-detail,dry)
        ok,main,lab=parts(grid)
        if np.array_equal(ok,main):break
        nearest=ndi.distance_transform_edt(~(ok&~main))*.5
        bad=sorted((float(nearest[foot[i]].min()),i) for i in keep-detail if i in foot and not hut(i) and dry[foot[i]].any())
        family={i for v,i in bad if v<1.45}
        if not family:break
        keep-=family
    return keep,detail,grid
keep,detail,grid=choose()
if __name__=='__main__':
    print('wet cells shortened',(terrain['lava']^lava).sum(),'terrain gains',np.count_nonzero(dry&~base))
    summ(dry);summ(grid);print('kept',len(keep),'chips',len(detail),'blockers',sum(dry[foot[i]].any()for i in keep-detail if i in foot))
    print(collections.Counter(kind(i) for i in keep))
    print('free',int(grid.sum()-old.sum()),'loss',(old&~grid).sum())
    print('areas',[(p,grid[rc(*p)],parts(grid)[1][rc(*p)]) for p in [(-160,17.5),(40,40.5),(-127,-6.5),(-124,-10),(-130,24.5),(-10.75,64.25)]])
    print('removed',[(i,kind(i)) for i in range(len(ps)) if i not in keep and hut(i)])
    print('island map')
    safe,reachable,_=parts(grid)
    print('small',int(ndi.binary_opening(grid,np.ones((3,3))).sum()),'orig',grid.sum())
    full=ndi.distance_transform_edt(~reachable)
    print('isolated raw',np.count_nonzero((full>1.45)&grid))
    for i in keep:
        if i in foot and i not in detail and dry[foot[i]].any() and not hut(i) and kind(i).startswith('lava'):print('lava',i,kind(i),xy_prop(i))
