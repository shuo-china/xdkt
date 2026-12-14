"""Seat edge props on the upper sand surface with their actual painted footprint."""
import numpy as np


def visible_cells(prop, sprite, ratio):
    # Project every covered source texel onto the authored map grid, taking flipping
    # and the sprite anchor into account. Terrain checks include the contact shadow.
    alpha = np.asarray(sprite.getchannel('A'))
    rows, cols = np.nonzero(alpha > 4)
    u = (cols + .5) / sprite.width
    if prop['flipX']:
        u = 1 - u
    v = (rows + .5) / sprite.height
    x = (prop['x'] + (u - prop['pivot'][0]) * prop['width']) / ratio
    y = (prop['y'] + (v - prop['pivot'][1]) * prop['height']) / ratio
    x = np.rint(x - .5).astype(int)
    y = np.rint(y - .5).astype(int)
    # A compact local mask avoids testing the same terrain cell hundreds of times.
    left, top = x.min(), y.min()
    mask = np.zeros((y.max()-top+1, x.max()-left+1), dtype=bool)
    mask[y-top, x-left] = True
    ys, xs = np.nonzero(mask)
    return ys + top, xs + left


def settle(props, sprites, shapes, surface, route_distance, ratio):
    centers = np.array([[p['x'], p['y']] for p in props]) / ratio
    widths = np.array([p['width'] for p in props]) / ratio
    heights = np.array([p['height'] for p in props]) / ratio
    solids = np.array([bool(s) for s in shapes])
    shifts = np.zeros((len(props), 2), dtype=int)
    changed = []
    minimum = np.inf
    # Two overview pixels also cover bilinear sampling and the painted cliff lip.
    margin = 2.5
    for i in np.argsort(-widths, kind='stable'):
        prop = props[i]
        ys, xs = visible_cells(prop, sprites[prop['assetId']], ratio)
        initial = float(surface[ys, xs].min())
        if initial >= margin:
            minimum = min(minimum, initial)
            continue

        x, y = centers[i]
        # On a narrow bank a smaller cluster can stay beside its original neighbors.
        # Minimize a combined translation/scale cost while keeping the routes open.
        neighbors = np.flatnonzero(solids & (np.abs(centers[:,0]-x)<150) &
                                   (np.abs(centers[:,1]-y)<150) & (np.arange(len(props)) != i))
        nearby = centers[neighbors]
        reach = int(np.ceil(widths[i])) + 34
        dy, dx = np.mgrid[-reach:reach+1,-reach:reach+1]
        ax, ay = np.rint(x+dx).astype(int), np.rint(y+dy).astype(int)
        choice = None
        for scale in (1., .90, .80, .70, .60, .50):
            scale_cost = ((1-scale)*(widths[i]+30))**2
            if choice and scale_cost >= choice[0]:
                break
            candidate = prop.copy()
            for k in ('width','height'):
                candidate[k] = round(prop[k]*scale,3)
            rows, cols = (ys,xs) if scale==1 else visible_cells(candidate,sprites[prop['assetId']],ratio)
            valid = ((cols.min()+dx >= 0) & (cols.max()+dx < surface.shape[1]) &
                     (rows.min()+dy >= 0) & (rows.max()+dy < surface.shape[0]))
            route_gap = min(route_distance[round(y),round(x)], .28*widths[i]*scale+8) if solids[i] else 0
            at = np.where(valid)
            valid[at] &= route_distance[ay[at],ax[at]] >= route_gap
            radii = np.column_stack((.32*(widths[neighbors]+widths[i]*scale)+1,
                                     .12*(heights[neighbors]+heights[i]*scale)+1))
            allowed = np.minimum(1, np.sum(((nearby-centers[i])/radii)**2, axis=1))
            crowding = np.zeros_like(dx,dtype=float)
            for center,radius,gap in zip(nearby,radii,allowed):
                sep = ((x+dx-center[0])/radius[0])**2 + ((y+dy-center[1])/radius[1])**2
                crowding += np.maximum(0,gap-sep)
                valid &= sep >= gap*.40 - 1e-9
            cy,cx = np.where(valid)
            vx,vy = dx[cy,cx],dy[cy,cx]
            cost = vx*vx+vy*vy+2500*crowding[cy,cx]+scale_cost
            for j in np.argsort(cost,kind='stable'):
                if choice and cost[j]>=choice[0]:
                    break
                sx,sy = int(vx[j]),int(vy[j])
                final = float(surface[rows+sy,cols+sx].min())
                if final >= margin:
                    choice = cost[j],sx,sy,scale,final
                    break
        if choice is None:
            raise ValueError(f"No supported position for {prop['assetId']} #{i}")
        _,sx,sy,scale,final = choice
        shifts[i] = [sx,sy]
        centers[i] += [sx,sy]
        if scale != 1:
            for k in ('width','height'):
                prop[k] = round(prop[k]*scale,3)
            prop['scale'] *= scale
            widths[i] *= scale
            heights[i] *= scale
            shapes[i][:] = [(x+(l-x)*scale,y+(t-y)*scale,x+(r-x)*scale,y+(b-y)*scale)
                            for l,t,r,b in shapes[i]]
        prop['x'] = round(prop['x']+sx*ratio,3)
        prop['y'] = round(prop['y']+sy*ratio,3)
        prop['depth'] = round(prop['depth']+sy*ratio,3)
        changed.append(dict(index=int(i),asset=prop['assetId'],old=[x,y],new=centers[i].tolist(),
                            scale=scale,clearanceBefore=round(initial,3),clearanceAfter=round(final,3)))
        minimum = min(minimum, final)
    return shifts, dict(checked=len(props), moved=len(changed), minimumClearance=float(minimum),
                        requiredClearance=margin, corrections=changed)
