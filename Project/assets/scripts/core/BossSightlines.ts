import type { MapConfig, Point } from './Battle';
import { HERO_COLLISION_RADIUS } from './MapTerrain';

type Foreground = {left:number; right:number; top:number; bottom:number; depth:number};
type Scene = {
    sourceWidth:number; sourceHeight:number;
    props:ReadonlyArray<{assetId:string; x:number; y:number; depth:number; layer:string; width?:number; height?:number;
        pivot:[number,number]; scale:number; rotation?:number; flipX?:boolean}>;
    assets:Record<string,{width:number; height:number}>;
};

const CELL = 8;
const indexes = new WeakMap<Scene, ReturnType<typeof indexForeground>>();

function indexForeground(scene:Scene, map:MapConfig) {
    const columns = Math.ceil(map.width / CELL);
    const rows = Math.ceil(map.height / CELL);
    const cells:Foreground[][] = new Array(rows * columns);
    const column = (x:number) => Math.min(columns - 1, Math.max(0, Math.floor((x + map.width / 2) / CELL)));
    const row = (y:number) => Math.min(rows - 1, Math.max(0, Math.floor((y + map.height / 2) / CELL)));
    const scaleX = map.width / scene.sourceWidth, scaleY = map.height / scene.sourceHeight;
    for (const prop of scene.props) {
        const asset = scene.assets[prop.assetId];
        if (prop.layer === 'rear' || !asset || !Number.isFinite(prop.depth)) continue;
        const width = prop.width ?? asset.width * prop.scale, height = prop.height ?? asset.height * prop.scale;
        const angle = (prop.rotation ?? 0) * Math.PI / 180;
        const cos = Math.cos(angle), sin = Math.sin(angle);
        const offsetX = (.5 - prop.pivot[0]) * width * (prop.flipX ? -1 : 1);
        const offsetY = (prop.pivot[1] - .5) * height;
        const x = (prop.x + offsetX * cos - offsetY * sin) * scaleX - map.width / 2;
        const y = map.height / 2 - (prop.y - offsetX * sin - offsetY * cos) * scaleY;
        const halfW = (Math.abs(width * cos) + Math.abs(height * sin)) * scaleX / 2;
        const halfH = (Math.abs(height * cos) + Math.abs(width * sin)) * scaleY / 2;
        if (halfH < .8) continue;
        const bounds = {left:x-halfW, right:x+halfW, top:y+halfH, bottom:y-halfH, depth:map.height/2 - prop.depth*scaleY};
        for (let cy = row(bounds.bottom); cy <= row(bounds.top); cy++) {
            for (let cx = column(bounds.left); cx <= column(bounds.right); cx++) {
                (cells[cy*columns+cx] ??= []).push(bounds);
            }
        }
    }
    return (point:Point, radius:number, depth:number) => {
        const left = point.x - radius, right = point.x + radius;
        const bottom = point.y - radius, top = point.y + radius;
        for (let cy = row(bottom); cy <= row(top); cy++) {
            for (let cx = column(left); cx <= column(right); cx++) {
                const nearby = cells[cy*columns+cx];
                if (!nearby) continue;
                for (const item of nearby) {
                    if (item.depth < depth && item.top > bottom && item.bottom < top && item.left < right && item.right > left) return true;
                }
            }
        }
        return false;
    };
}

export function bossViewObstructed(map:MapConfig, parts:ReadonlyArray<Point & {radius:number}>, stance:Point) {
    const scene:Scene = map.scene;
    if (!scene?.props?.length || !scene.assets || !scene.sourceWidth || !scene.sourceHeight) return false;
    let overlaps = indexes.get(scene);
    if (!overlaps) {
        overlaps = indexForeground(scene, map);
        indexes.set(scene, overlaps);
    }
    return parts.some(part => overlaps(part, part.radius, parts[0].y)) || overlaps(stance, HERO_COLLISION_RADIUS, stance.y);
}
