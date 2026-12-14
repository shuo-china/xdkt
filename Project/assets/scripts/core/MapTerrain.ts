import type { CollisionGrid, MapConfig, Obstacle, Point } from './Battle';

/** Hero unit 10001 authored body radius (volume 54 -> 0.54 world units). */
export const HERO_COLLISION_RADIUS = 0.54;
export const PLAYER_COLLISION_DIAMETER = HERO_COLLISION_RADIUS * 2;
/** Entry separation keeps arriving players visibly apart without touching colliders. */
export const PLAYER_SPAWN_CLEARANCE = 1.35;

export interface PlayerCollisionBody {
    id?: number;
    x: number;
    y: number;
    radius?: number;
}

const SPAWN_SEARCH_RADII = [
    1.45, 2.0, 2.6, 3.2, 3.8, 4.5, 5.2, 6.0, 7.0, 8.2, 9.5, 11.0, 12.5, 14.5, 16.5,
] as const;

/** Check whether a circular player body fits map bounds, collision grid, map obstacles and extra footprints. */
export function canPlayerStandAt(
    map: Pick<MapConfig, 'width' | 'height' | 'collisionGrid' | 'obstacles'>,
    x: number,
    y: number,
    radius = HERO_COLLISION_RADIUS,
    extraObstacles: ReadonlyArray<{ x: number; y: number; radius: number }> = []
): boolean {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    if (Math.abs(x) + radius > map.width / 2 || Math.abs(y) + radius > map.height / 2) return false;
    if (!circleFitsGrid(map.collisionGrid, x, y, radius)) return false;
    for (const ob of map.obstacles || []) {
        if (Math.hypot(x - ob.x, y - ob.y) + 1e-7 < ob.radius + radius) return false;
    }
    for (const ob of extraObstacles) {
        if (Math.hypot(x - ob.x, y - ob.y) + 1e-7 < ob.radius + radius) return false;
    }
    return true;
}

/** Find a standable map entry position that never stacks onto existing online players. */
export function resolveNonOverlappingPlayerSpawn(
    map: Pick<MapConfig, 'width' | 'height' | 'collisionGrid' | 'obstacles' | 'heroSpawn'>,
    preferred: Point,
    otherPlayers: Iterable<PlayerCollisionBody>,
    options: {
        radius?: number;
        clearance?: number;
        extraObstacles?: ReadonlyArray<{ x: number; y: number; radius: number }>;
    } = {}
): { x: number; y: number; adjusted: boolean } {
    const radius = options.radius ?? HERO_COLLISION_RADIUS;
    const desiredClearance = options.clearance ?? PLAYER_SPAWN_CLEARANCE;
    const extra = options.extraObstacles ?? [];
    const peers = Array.from(otherPlayers).filter(
        p => p && Number.isFinite(p.x) && Number.isFinite(p.y)
    );
    const roundCoord = (v: number) => Math.round(v * 1000) / 1000;

    const clearOfPeers = (x: number, y: number, minGap: number) =>
        peers.every(peer => {
            const peerRadius = peer.radius ?? radius;
            const required = Math.max(minGap, radius + peerRadius + 0.02);
            return Math.hypot(x - peer.x, y - peer.y) + 1e-6 >= required;
        });

    const isFree = (x: number, y: number, minGap: number) =>
        canPlayerStandAt(map, x, y, radius, extra) && clearOfPeers(x, y, minGap);

    const prefX = Number.isFinite(preferred?.x) ? preferred.x : map.heroSpawn.x;
    const prefY = Number.isFinite(preferred?.y) ? preferred.y : map.heroSpawn.y;

    if (isFree(prefX, prefY, desiredClearance)) {
        return { x: roundCoord(prefX), y: roundCoord(prefY), adjusted: false };
    }

    const anchors: Point[] = [{ x: prefX, y: prefY }];
    if (Math.hypot(prefX - map.heroSpawn.x, prefY - map.heroSpawn.y) > 0.5) {
        anchors.push({ x: map.heroSpawn.x, y: map.heroSpawn.y });
    }

    for (const minGap of [desiredClearance, radius * 2 + 0.04]) {
        for (const anchor of anchors) {
            if (
                (anchor.x !== prefX || anchor.y !== prefY) &&
                isFree(anchor.x, anchor.y, minGap)
            ) {
                return { x: roundCoord(anchor.x), y: roundCoord(anchor.y), adjusted: true };
            }
            for (const ringRadius of SPAWN_SEARCH_RADII) {
                // Keep sample count even so 0 and pi (exact left/right side-by-side) are always sampled.
                const steps = Math.max(12, Math.ceil((Math.PI * ringRadius) / 0.65) * 2);
                const candidates: Array<{ x: number; y: number; angle: number }> = [];
                for (let i = 0; i < steps; i++) {
                    const angle = (2 * Math.PI * i) / steps;
                    candidates.push({
                        x: roundCoord(anchor.x + Math.cos(angle) * ringRadius),
                        y: roundCoord(anchor.y + Math.sin(angle) * ringRadius),
                        angle,
                    });
                }
                // Prefer horizontal side-by-side placement first, then open southward plaza angles.
                candidates.sort(
                    (a, b) =>
                        Math.abs(Math.sin(a.angle)) - Math.abs(Math.sin(b.angle)) ||
                        a.y - b.y ||
                        Math.abs(a.x - anchor.x) - Math.abs(b.x - anchor.x)
                );
                for (const candidate of candidates) {
                    if (isFree(candidate.x, candidate.y, minGap)) {
                        return { x: candidate.x, y: candidate.y, adjusted: true };
                    }
                }
            }
        }
    }

    return { x: roundCoord(prefX), y: roundCoord(prefY), adjusted: false };
}

/** Slide or clamp a player movement step against terrain, obstacles and other online players. */
export function resolvePlayerMoveCollision(
    map: Pick<MapConfig, 'width' | 'height' | 'collisionGrid' | 'obstacles'>,
    from: Point,
    desired: Point,
    otherPlayers: Iterable<PlayerCollisionBody>,
    options: {
        radius?: number;
        extraObstacles?: ReadonlyArray<{ x: number; y: number; radius: number }>;
        tolerance?: number;
    } = {}
): Point {
    const radius = options.radius ?? HERO_COLLISION_RADIUS;
    const extra = options.extraObstacles ?? [];
    const tolerance = options.tolerance ?? 0;
    const peers = Array.from(otherPlayers).filter(
        p => p && Number.isFinite(p.x) && Number.isFinite(p.y)
    );
    const halfW = map.width / 2 - radius;
    const halfH = map.height / 2 - radius;
    const clampX = (v: number) => Math.max(-halfW, Math.min(halfW, v));
    const clampY = (v: number) => Math.max(-halfH, Math.min(halfH, v));

    let x = clampX(desired.x);
    let y = clampY(desired.y);

    for (const ob of map.obstacles || []) {
        const d = Math.hypot(x - ob.x, y - ob.y);
        const r = ob.radius + radius;
        if (d < r) {
            const nx = d > 1e-5 ? (x - ob.x) / d : 1;
            const ny = d > 1e-5 ? (y - ob.y) / d : 0;
            x = ob.x + nx * r;
            y = ob.y + ny * r;
        }
    }
    for (const ob of extra) {
        const d = Math.hypot(x - ob.x, y - ob.y);
        const r = ob.radius + radius;
        if (d < r) {
            const nx = d > 1e-5 ? (x - ob.x) / d : 1;
            const ny = d > 1e-5 ? (y - ob.y) / d : 0;
            x = ob.x + nx * r;
            y = ob.y + ny * r;
        }
    }
    for (const peer of peers) {
        const peerRadius = peer.radius ?? radius;
        const minR = Math.max(0.1, radius + peerRadius - tolerance);
        const d = Math.hypot(x - peer.x, y - peer.y);
        if (d < minR) {
            const fallbackDx = from.x - peer.x;
            const fallbackDy = from.y - peer.y;
            const fallbackLen = Math.hypot(fallbackDx, fallbackDy);
            const nx = d > 1e-5 ? (x - peer.x) / d : fallbackLen > 1e-5 ? fallbackDx / fallbackLen : 1;
            const ny = d > 1e-5 ? (y - peer.y) / d : fallbackLen > 1e-5 ? fallbackDy / fallbackLen : 0;
            x = peer.x + nx * minR;
            y = peer.y + ny * minR;
        }
    }

    x = clampX(x);
    y = clampY(y);

    const validCandidate = (cx: number, cy: number) => {
        if (!canPlayerStandAt(map, cx, cy, radius, extra)) return false;
        for (const peer of peers) {
            const peerRadius = peer.radius ?? radius;
            const minR = Math.max(0.1, radius + peerRadius - tolerance);
            const curD = Math.hypot(from.x - peer.x, from.y - peer.y);
            const nextD = Math.hypot(cx - peer.x, cy - peer.y);
            if (nextD + 1e-6 < minR && nextD <= curD + 1e-6) return false;
        }
        return true;
    };

    if (!validCandidate(x, y)) {
        const candX = clampX(desired.x);
        const candY = clampY(desired.y);
        if (validCandidate(x, from.y)) {
            y = from.y;
        } else if (validCandidate(from.x, y)) {
            x = from.x;
        } else if (validCandidate(candX, from.y)) {
            x = candX;
            y = from.y;
        } else if (validCandidate(from.x, candY)) {
            x = from.x;
            y = candY;
        } else {
            x = clampX(from.x);
            y = clampY(from.y);
        }
    }

    return { x, y };
}

/** The placed town sprite is bottom-pivoted at its feet. Bubbles and sprite height are never blockers. */
export function mengzhongNpcFootprints(map:MapConfig):Obstacle[] {
    const scene=map.scene;
    if(map.id!=='mengzhong'||!Array.isArray(scene?.props)||!(scene.sourceWidth>0)||!(scene.sourceHeight>0))return [];
    const sx=map.width/scene.sourceWidth,sy=map.height/scene.sourceHeight;
    const visible=new Set(scene.visibleTownNpcAssetIds??[]);
    const footprints:Obstacle[]=[];
    for(const prop of scene.props){
        if(prop.role!=='npc'||prop.layer==='rear'||(scene.hideTownNpcs===true&&!visible.has(prop.assetId)))continue;
        const art=scene.assets?.[prop.assetId];
        const width=prop.width??art?.width*prop.scale;
        if(!art||![prop.x,prop.y,width].every(Number.isFinite)||!(width>0))continue;
        footprints.push({kind:'town-npc:'+prop.assetId,x:(prop.x-scene.sourceWidth/2)*sx,
            y:(scene.sourceHeight/2-prop.y)*sy,radius:Math.max(.25,Math.min(.36,width*sx*.30))});
    }
    return footprints;
}

/** Inflate compact build-time RLE passable rows lazily on first access. */
export function ensurePassableRows(grid: CollisionGrid | undefined): string[] {
    if (!grid) return [];
    if (Array.isArray(grid.passable) && grid.passable.length === grid.rows) return grid.passable;
    if (typeof grid.passableRle === 'string') {
        const encoded = grid.passableRle.split(';');
        const fullZero = '0'.repeat(grid.columns);
        const rows: string[] = new Array(grid.rows);
        for (let r = 0; r < grid.rows; r++) {
            const spec = encoded[r];
            if (!spec) {
                rows[r] = fullZero;
                continue;
            }
            const parts = spec.split(',');
            let line = '';
            for (let i = 0; i < parts.length; i++) {
                const count = Number(parts[i]);
                if (count > 0) line += (i & 1 ? '1' : '0').repeat(count);
            }
            rows[r] = line.length < grid.columns ? line + '0'.repeat(grid.columns - line.length) : line;
        }
        grid.passable = rows;
        return rows;
    }
    return grid.passable || [];
}

/** Test a circular body against the authoritative collision tiles, including the edge of the grid. */
export function circleFitsGrid(grid:CollisionGrid|undefined, x:number, y:number, radius:number):boolean {
    if (!grid) return true;
    const passable = ensurePassableRows(grid);
    const left=Math.floor((x-radius-grid.originX)/grid.cellWidth), right=Math.floor((x+radius-grid.originX)/grid.cellWidth);
    const top=Math.floor((grid.originY-y-radius)/grid.cellHeight), bottom=Math.floor((grid.originY-y+radius)/grid.cellHeight);
    for (let row=top; row<=bottom; row++) for (let col=left; col<=right; col++) {
        if (row>=0 && row<grid.rows && col>=0 && col<grid.columns && passable[row]?.[col]==='1') continue;
        if (radius===0) return false;
        const minX=grid.originX+col*grid.cellWidth, maxY=grid.originY-row*grid.cellHeight;
        const nearX=Math.max(minX,Math.min(x,minX+grid.cellWidth)), nearY=Math.max(maxY-grid.cellHeight,Math.min(y,maxY));
        if ((x-nearX)**2+(y-nearY)**2 < radius*radius-1e-9) return false;
    }
    return true;
}

/** Trace the cells crossed by the segment without skipping thin walls or blocked corners. */
export function segmentFitsGrid(grid:CollisionGrid, from:Point, to:Point):boolean {
    const passable = ensurePassableRows(grid);
    const x=(from.x-grid.originX)/grid.cellWidth, y=(grid.originY-from.y)/grid.cellHeight;
    const endX=(to.x-grid.originX)/grid.cellWidth, endY=(grid.originY-to.y)/grid.cellHeight;
    const dx=endX-x, dy=endY-y, stepX=Math.sign(dx), stepY=Math.sign(dy);
    const lastCol=Math.floor(endX), lastRow=Math.floor(endY);
    const open=(col:number,row:number)=>passable[row]?.[col]==='1';
    let col=Math.floor(x), row=Math.floor(y);
    while(open(col,row)){
        if(col===lastCol&&row===lastRow)return true;
        const crossX=col===lastCol?Infinity:(col+(stepX>0?1:0)-x)/dx;
        const crossY=row===lastRow?Infinity:(row+(stepY>0?1:0)-y)/dy;
        if(crossX<crossY)col+=stepX;
        else if(crossY<crossX)row+=stepY;
        else{
            if(!open(col+stepX,row)&&!open(col,row+stepY))return false;
            col+=stepX;row+=stepY;
        }
    }
    return false;
}

/** Flood only the cell centres where a full body fits, starting at the map entrance. */
export function reachableGround(map:MapConfig, radius:number) {
    const grid = map.collisionGrid;
    const passable = ensurePassableRows(grid);
    const columns = grid?.columns ?? Math.ceil(map.width);
    const rows = grid?.rows ?? Math.ceil(map.height);
    const dx = grid?.cellWidth ?? map.width / columns, dy = grid?.cellHeight ?? map.height / rows;
    const left = grid?.originX ?? -map.width/2, top = grid?.originY ?? map.height/2;
    const xAt = (c:number) => left + (c + .5)*dx;
    const yAt = (r:number) => top - (r + .5)*dy;
    const size = columns*rows, open = new Uint8Array(size);
    // Run lengths let us check the complete circular footprint a row at a time.
    const run = new Uint32Array(size);
    for (let r=0; r<rows; r++) {
        const line = grid ? passable[r] : undefined;
        let free = 0;
        for (let c=columns-1; c>=0; c--) {
            free = !grid || line?.[c] === '1' ? free+1 : 0;
            run[r*columns+c] = free;
        }
    }
    const spans:number[] = [];
    for (let offset=0; ; offset++) {
        const y = Math.max(0, (offset-.5)*dy);
        if (y >= radius) break;
        spans.push(Math.ceil(.5 + Math.sqrt(radius*radius-y*y)/dx)-1);
    }
    const depth = spans.length-1;
    for (let r=depth; r<rows-depth; r++) {
        const y = yAt(r);
        if (Math.abs(y)+radius > map.height/2) continue;
        for (let c=spans[0]; c<columns-spans[0]; c++) {
            const id = r*columns+c;
            if (!run[id] || Math.abs(xAt(c))+radius > map.width/2) continue;
            let fits = true;
            for (let offset=-depth; offset<=depth; offset++) {
                const side = spans[Math.abs(offset)];
                if (run[id+offset*columns-side] < 2*side+1) { fits=false; break; }
            }
            if (fits) open[id]=1;
        }
    }
    for (const rock of map.obstacles) {
        const reach = rock.radius+radius;
        const c0=Math.max(0,Math.floor((rock.x-reach-left)/dx)), c1=Math.min(columns-1,Math.floor((rock.x+reach-left)/dx));
        const r0=Math.max(0,Math.floor((top-rock.y-reach)/dy)), r1=Math.min(rows-1,Math.floor((top-rock.y+reach)/dy));
        for (let r=r0; r<=r1; r++) for (let c=c0; c<=c1; c++) {
            if ((xAt(c)-rock.x)**2+(yAt(r)-rock.y)**2 < reach*reach) open[r*columns+c]=0;
        }
    }
    const cells = new Uint32Array(size);
    let count=0;
    const visit = (id:number) => {
        if (open[id]===1) {open[id]=2; cells[count++]=id;}
    };
    const heroCol=Math.floor((map.heroSpawn.x-left)/dx), heroRow=Math.floor((top-map.heroSpawn.y)/dy);
    // An authored entrance may be off-centre; use its nearest standable neighbour.
    let nearest=Infinity, start=-1;
    for (let r=Math.max(0,heroRow-1); r<=Math.min(rows-1,heroRow+1); r++) {
        for (let c=Math.max(0,heroCol-1); c<=Math.min(columns-1,heroCol+1); c++) {
            const dist=(xAt(c)-map.heroSpawn.x)**2+(yAt(r)-map.heroSpawn.y)**2;
            if (open[r*columns+c] && dist<nearest) {nearest=dist; start=r*columns+c;}
        }
    }
    if (start>=0) visit(start);
    for (let head=0; head<count; head++) {
        const id=cells[head], col=id%columns;
        if (col>0) visit(id-1);
        if (col+1<columns) visit(id+1);
        if (id>=columns) visit(id-columns);
        if (id+columns<size) visit(id+columns);
    }
    const contains = (p:Point, bodyRadius:number) => {
        const col=Math.floor((p.x-left)/dx), row=Math.floor((top-p.y)/dy);
        if (col<0 || col>=columns || row<0 || row>=rows || open[row*columns+col]!==2) return false;
        if (Math.abs(p.x)+bodyRadius>map.width/2 || Math.abs(p.y)+bodyRadius>map.height/2) return false;
        // Authored anchors can be off-centre, even in a reachable cell.
        return circleFitsGrid(grid,p.x,p.y,bodyRadius)
            && map.obstacles.every(rock => (p.x-rock.x)**2+(p.y-rock.y)**2 >= (bodyRadius+rock.radius)**2);
    };
    const centre = (id:number):Point => ({x:xAt(id%columns), y:yAt(Math.floor(id/columns))});
    const nearestCell = (p:Point) => {
        const col=Math.floor((p.x-left)/dx), row=Math.floor((top-p.y)/dy);
        const cell=row*columns+col;
        if (col>=0 && col<columns && row>=0 && row<rows && open[cell]===2) return cell;
        let closest=-1, best=Infinity;
        for (let i=0; i<count; i++) {
            const id=cells[i], d=(xAt(id%columns)-p.x)**2+(yAt(Math.floor(id/columns))-p.y)**2;
            if (d<best) {best=d; closest=id;}
        }
        return closest;
    };
    // A player can tap the far side of the map. Search the cached body-clearance mask
    // once per destination, then keep only turns that cannot be walked in a straight line.
    function pathTo(from:Point, target:Point, clear:(a:Point,b:Point)=>boolean):Point[] {
        if (!count) return [];
        const start=nearestCell(from), goal=nearestCell(target);
        const goalCentre=centre(goal);
        const end=contains(target,radius) && clear(goalCentre,target) ? target : goalCentre;
        if (clear(from,end)) return [end];
        const parent=new Int32Array(size), queue=new Uint32Array(count);
        let tail=1;
        queue[0]=goal; parent[goal]=goal+1;
        const add=(id:number,prev:number) => {
            if (open[id]!==2 || parent[id]) return;
            parent[id]=prev+1; queue[tail++]=id;
        };
        for (let head=0; head<tail && !parent[start]; head++) {
            const id=queue[head], col=id%columns;
            if (col>0) add(id-1,id);
            if (col+1<columns) add(id+1,id);
            if (id>=columns) add(id-columns,id);
            if (id+columns<size) add(id+columns,id);
        }
        if (!parent[start]) return [];
        const corners:Point[]=[centre(start)];
        let previousStep=0;
        for (let id=start; id!==goal;) {
            const next=parent[id]-1, step=next-id;
            if (previousStep && previousStep!==step) corners.push(centre(id));
            previousStep=step; id=next;
        }
        corners.push(goalCentre,end);
        const path:Point[]=[];
        let anchor=from;
        for (let i=0; i<corners.length;) {
            // Try the destination first, including diagonal shortcuts across open terrain.
            let last=corners.length-1;
            while (last>=i && !clear(anchor,corners[last])) last--;
            if (last<i) return [];
            anchor=corners[last]; path.push(anchor); i=last+1;
        }
        return path;
    }
    const cellOf=(point:Point)=>Math.floor((top-point.y)/dy)*columns+Math.floor((point.x-left)/dx);
    const partition=(sites:Point[],requested:number)=>partitionByPath(open,columns,cellOf,sites,requested);
    let marks:Uint8Array, queue:Uint32Array;
    type Circle=Point & {radius:number};
    function preservesPassage(parts:Circle[],existing:Circle[]){
        marks??=new Uint8Array(size);
        queue??=new Uint32Array(size);
        let tail=0;
        const block=(part:Circle)=>{
            const reach=(part.radius+radius)*.82;
            const minCol=Math.max(0,Math.floor((part.x-reach-left)/dx));
            const maxCol=Math.min(columns-1,Math.floor((part.x+reach-left)/dx));
            const minRow=Math.max(0,Math.floor((top-part.y-reach)/dy));
            const maxRow=Math.min(rows-1,Math.floor((top-part.y+reach)/dy));
            for(let row=minRow;row<=maxRow;row++)for(let col=minCol;col<=maxCol;col++){
                const cell=row*columns+col;
                if(open[cell]!==2||marks[cell]||(xAt(col)-part.x)**2+(yAt(row)-part.y)**2>=reach**2)continue;
                marks[cell]=1;
                queue[tail++]=cell;
            }
        };
        for(const part of parts)block(part);
        const removed=tail;
        for(const part of existing)block(part);
        const rim:number[]=[];
        const border=(cell:number)=>{
            if(open[cell]===2&&!marks[cell]){marks[cell]=2;rim.push(cell);}
        };
        for(let index=0;index<removed;index++)neighbors(queue[index],columns,border);
        let remaining=rim.length;
        const visitFree=(cell:number)=>{
            if(open[cell]!==2||marks[cell]===1)return;
            if(marks[cell]===2)remaining--;
            marks[cell]=1;
            queue[tail++]=cell;
        };
        let head=tail;
        if(remaining)visitFree(rim[0]);
        while(remaining&&head<tail)neighbors(queue[head++],columns,visitFree);
        for(let index=0;index<tail;index++)marks[queue[index]]=0;
        for(const cell of rim)marks[cell]=0;
        return remaining===0;
    }
    return {count, contains, radius, pathTo, partition, preservesPassage, area:count*dx*dy, point:(index:number)=>centre(cells[index])};
}

function neighbors(cell:number,stride:number,visit:(index:number)=>void){
    const column=cell%stride;
    if(column>0)visit(cell-1);
    if(column+1<stride)visit(cell+1);
    visit(cell-stride);
    visit(cell+stride);
}

function partitionByPath(open:Uint8Array,stride:number,cellOf:(point:Point)=>number,sites:Point[],requested:number){
    const cells=sites.map(cellOf);
    const distances=new Int32Array(open.length).fill(0x7fffffff);
    const owner=new Uint16Array(open.length),queue=new Uint32Array(open.length);
    const regions:Point[][]=[];
    let seed=cells[Math.floor(cells.length/2)];
    while(seed!==undefined&&regions.length<requested){
        const index=regions.length;
        regions.push([]);
        let tail=1,next=0;
        queue[0]=seed; distances[seed]=0; owner[seed]=index;
        const expand=(other:number)=>{
            if(open[other]!==2||distances[other]<=next)return;
            distances[other]=next;owner[other]=index;queue[tail++]=other;
        };
        for(let head=0;head<tail;head++){
            const cell=queue[head];
            next=distances[cell]+1;
            neighbors(cell,stride,expand);
        }
        for(const cell of cells)if(distances[cell]>distances[seed])seed=cell;
        if(!distances[seed])break;
    }
    if(regions.length)sites.forEach((site,index)=>regions[owner[cells[index]]].push(site));
    return {regions,regionOf:(point:Point)=>owner[cellOf(point)]};
}

/** Keep a padded rim around both masks so the floods cannot cross a row boundary. */
function flood(mask:Uint8Array, stride:number, starts:number[]) {
    const queue=new Uint32Array(mask.length);
    let end=0;
    const visit=(i:number)=>{
        if(mask[i]===1){mask[i]=2;queue[end++]=i;}
    };
    for(const i of starts) visit(i);
    for(let head=0;head<end;head++){
        const i=queue[head];
        visit(i-1); visit(i+1); visit(i-stride); visit(i+stride);
    }
}

/** Number of eight-neighbour layers inside the selected region, including its edge layer. */
function interiorDepth(mask:Uint8Array, stride:number, selected:(value:number)=>boolean) {
    const depth=new Uint16Array(mask.length);
    for(let i=stride+1;i<depth.length-stride-1;i++){
        if(i%stride===0 || i%stride===stride-1 || !selected(mask[i])) continue;
        depth[i]=1+Math.min(depth[i-1],depth[i-stride-1],depth[i-stride],depth[i-stride+1]);
    }
    for(let i=depth.length-stride-2;i>stride;i--){
        if(depth[i]) depth[i]=Math.min(depth[i],1+Math.min(depth[i+1],depth[i+stride-1],depth[i+stride],depth[i+stride+1]));
    }
    return depth;
}

export function fieldSpawnGround(map:MapConfig, ground:ReturnType<typeof reachableGround>, bodyRadius:number, bossRadius=bodyRadius, bossCount=0) {
    const columns=Math.ceil(map.width), rows=Math.ceil(map.height), stride=columns+2;
    const dx=map.width/columns, dy=map.height/rows, step=Math.min(dx,dy);
    const approachRadius=Math.max(1.25,bodyRadius);
    // A clear centre plus the half diagonal guarantees clearance throughout the tile.
    const tileRadius=approachRadius+Math.hypot(dx,dy)/2;
    const point=(col:number,row:number)=>({x:(col+.5)*dx-map.width/2,y:map.height/2-(row+.5)*dy});
    const routes=new Uint8Array(stride*(rows+2)), exterior=new Uint8Array(routes.length);
    const boundary:number[]=[];
    for(let row=0;row<rows;row++) for(let col=0;col<columns;col++){
        const i=(row+1)*stride+col+1, p=point(col,row);
        if(ground.contains(p,tileRadius)) routes[i]=1;
        else if(!ground.contains(p,0)){
            exterior[i]=1;
            if(!col || !row || col===columns-1 || row===rows-1) boundary.push(i);
        }
    }
    // Ground points are in walking distance order from the entrance. Start the wide route
    // on that side of a choke even when the authored entrance is close to a wall.
    for(let n=0;n<ground.count;n++){
        const p=ground.point(n);
        const col=Math.floor((p.x+map.width/2)/dx), row=Math.floor((map.height/2-p.y)/dy);
        const i=(row+1)*stride+col+1;
        if(routes[i]){flood(routes,stride,[i]);break;}
    }
    flood(exterior,stride,boundary);
    const inland=interiorDepth(exterior,stride,value=>value!==2);
    // Measure from a tile's centre to the exterior, including concave map borders.
    const edgeDistance=(index:number)=>(inland[index]-.5)*step;
    const normalSites:Point[]=[], bossSites:Point[]=[];
    const heroGround=bossCount&&ground.radius!==HERO_COLLISION_RADIUS?reachableGround(map,HERO_COLLISION_RADIUS):ground;
    for(let row=0;row<rows;row++) for(let col=0;col<columns;col++){
        const i=(row+1)*stride+col+1;
        const p=point(col,row);
        if(bossCount&&heroGround.contains(p,bossRadius))bossSites.push(p);
        if(routes[i]!==2)continue;
        const borderClearance=Math.min(map.width/2-Math.abs(p.x),map.height/2-Math.abs(p.y));
        const clearance=edgeDistance(i);
        // Keep the 5-unit outer map border setback and full fighting space, while using a 2.5-unit
        // coastline setback and exact fighting-space check so narrow canyon/cave corridors still spawn.
        if(borderClearance<5 || clearance<2.5 || !ground.contains(p,bodyRadius+1.75)) continue;
        normalSites.push(p);
    }
    const distanceToExterior=(p:Point)=>{
        const col=Math.floor((p.x+map.width/2)/dx),row=Math.floor((map.height/2-p.y)/dy);
        if(col<0||col>=columns||row<0||row>=rows)return 0;
        const centre=point(col,row);
        return Math.max(0,edgeDistance((row+1)*stride+col+1)-Math.max(Math.abs(p.x-centre.x),Math.abs(p.y-centre.y)));
    };
    function partitionSites(sites:Point[], count:number):Point[][] {
        if(!sites.length || !count)return [];
        const cellOf=(p:Point)=>(1+Math.floor((map.height/2-p.y)/dy))*stride+1+Math.floor((p.x+map.width/2)/dx);
        return partitionByPath(routes,stride,cellOf,sites,count).regions;
    }
    const bossGap=Math.max(16,Math.min(32,Math.round(.4*Math.sqrt(ground.area/Math.max(1,bossCount)))));
    return {...ground,normalSites,bossSites,bossCount,bossGap,heroGround,distanceToExterior,partitionSites};
}
