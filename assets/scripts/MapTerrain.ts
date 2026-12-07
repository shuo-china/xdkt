import type { CollisionGrid, MapConfig, Obstacle, Point } from './Battle';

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

/** Test a circular body against the authoritative collision tiles, including the edge of the grid. */
export function circleFitsGrid(grid:CollisionGrid|undefined, x:number, y:number, radius:number):boolean {
    if (!grid) return true;
    const left=Math.floor((x-radius-grid.originX)/grid.cellWidth), right=Math.floor((x+radius-grid.originX)/grid.cellWidth);
    const top=Math.floor((grid.originY-y-radius)/grid.cellHeight), bottom=Math.floor((grid.originY-y+radius)/grid.cellHeight);
    for (let row=top; row<=bottom; row++) for (let col=left; col<=right; col++) {
        if (row>=0 && row<grid.rows && col>=0 && col<grid.columns && grid.passable[row]?.[col]==='1') continue;
        if (radius===0) return false;
        const minX=grid.originX+col*grid.cellWidth, maxY=grid.originY-row*grid.cellHeight;
        const nearX=Math.max(minX,Math.min(x,minX+grid.cellWidth)), nearY=Math.max(maxY-grid.cellHeight,Math.min(y,maxY));
        if ((x-nearX)**2+(y-nearY)**2 < radius*radius-1e-9) return false;
    }
    return true;
}

/** Trace the cells crossed by the segment without skipping thin walls or blocked corners. */
export function segmentFitsGrid(grid:CollisionGrid, from:Point, to:Point):boolean {
    const x=(from.x-grid.originX)/grid.cellWidth, y=(grid.originY-from.y)/grid.cellHeight;
    const endX=(to.x-grid.originX)/grid.cellWidth, endY=(grid.originY-to.y)/grid.cellHeight;
    const dx=endX-x, dy=endY-y, stepX=Math.sign(dx), stepY=Math.sign(dy);
    const lastCol=Math.floor(endX), lastRow=Math.floor(endY);
    const open=(col:number,row:number)=>grid.passable[row]?.[col]==='1';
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
        const line = grid?.passable[r];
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
    return {count, contains, radius, pathTo, area:count*dx*dy, point:(index:number)=>centre(cells[index])};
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

export function fieldSpawnGround(map:MapConfig, ground:ReturnType<typeof reachableGround>, bodyRadius:number) {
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
    const room=interiorDepth(routes,stride,value=>value===2);
    const inland=interiorDepth(exterior,stride,value=>value!==2);
    // Measure from a tile's centre to the exterior, including concave map borders.
    const edgeDistance=(index:number)=>(inland[index]-.5)*step;
    const normalSites:Point[]=[], bossSites:Point[]=[];
    for(let row=0;row<rows;row++) for(let col=0;col<columns;col++){
        const i=(row+1)*stride+col+1;
        const openRadius=(room[i]-.5)*step+approachRadius;
        const clearance=edgeDistance(i);
        if(!room[i] || clearance<5 || openRadius<bodyRadius+1.75) continue;
        const p=point(col,row);
        normalSites.push(p);
        if(clearance>=9 && openRadius>=bodyRadius+3.5) bossSites.push(p);
    }
    const distanceToExterior=(p:Point)=>{
        const col=Math.floor((p.x+map.width/2)/dx),row=Math.floor((map.height/2-p.y)/dy);
        if(col<0||col>=columns||row<0||row>=rows)return 0;
        const centre=point(col,row);
        return Math.max(0,edgeDistance((row+1)*stride+col+1)-Math.max(Math.abs(p.x-centre.x),Math.abs(p.y-centre.y)));
    };
    return {...ground,normalSites,bossSites,distanceToExterior};
}
