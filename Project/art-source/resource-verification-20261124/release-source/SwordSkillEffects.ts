import type { Point, PreparedSwordAbility } from './Battle';
import { HERO_ATTACK_KEY_TIMES } from './HeroBasicAttack';

// Grip and a point along the luminous blade, in top-left atlas-cell pixels.
// The opening ring is shared. The remaining cels have distinct pivots in each view.
const KAITIAN_RING = [72,55,72,55] as const;
const KAITIAN_BLADE_AXES = [
    [[164,160,15,185],[158,59,50,178],[59,75,172,11],[116,213,120,45],[20,92,9,8]],
    [[207,105,14,43],[217,63,48,96],[157,52,14,83],[21,208,70,51],[27,59,104,12]],
    [[168,177,28,28],[150,117,24,66],[224,65,14,13],[53,164,169,179],[36,21,163,42]],
    [[116,208,113,12],[79,158,21,55],[119,131,21,54],[144,120,256,178],[36,38,131,110]],
    [[116,208,250,53],[65,120,148,17],[96,183,16,73],[147,187,205,301],[9,9,28,151]],
] as const;
export function kaitianBladeAxis(bank:number,frame:number){
    return frame===0?KAITIAN_RING:KAITIAN_BLADE_AXES[bank][frame-1];
}

// The broad sweep belongs to the descending stroke, before the blade reaches
// its low point on the fourth attack key. All times are animation-track seconds.
const KAITIAN_BLADE_KEYS = [0,.055,.11,HERO_ATTACK_KEY_TIMES[2],.204,HERO_ATTACK_KEY_TIMES[3]];
export function kaitianBladeFrame(trackTime:number){
    let frame=0;
    while(frame+1<KAITIAN_BLADE_KEYS.length&&trackTime>=KAITIAN_BLADE_KEYS[frame+1])frame++;
    return frame;
}

// Magic5 offsets are measured from the catalog origin. The opening ring encloses (24,17).
const CATALOG_OFFSETS = {
    'kaitian-long-blade':[
        [[-47,-37], [-136,-140], [-140,-79], [-14,-135], [-129,-235], [9,-97]],
        [[-47,-37], [-177,-87], [-211,-81], [-106,-86], [30,-217], [39,-72]],
        [[-47,-37], [-145,-159], [-161,-144], [-172,-86], [14,-162], [33,-16]],
        [[-47,-37], [-92,-188], [-74,-191], [-124,-164], [-68,-84], [13,-3]],
        [[-47,-37], [-92,-189], [-62,-153], [-111,-198], [-103,-139], [3,0]],
    ],
    'kaitian-long-wave':[
        [[-29,-194], [-34,-214], [-34,-200], [-34,-209], [-24,-217]],
        [[0,-169], [-14,-200], [-2,-194], [29,-164], [29,-161]],
        [[43,-79], [33,-108], [30,-108], [43,-87], [54,-75]],
        [[27,-35], [24,-63], [24,-48], [27,-19], [39,10]],
        [[-28,0], [-32,-3], [-32,-2], [-33,3], [-37,24]],
    ],
} as const;

export const SWORD_LIGHT = {nativeHeroHeight:74,heroArtHeight:320} as const;
export function swordNativeScale(actorDisplayScale:number){return SWORD_LIGHT.heroArtHeight/SWORD_LIGHT.nativeHeroHeight*actorDisplayScale;}
export const SWORD_LAYERS = {
    'kaitian-long-blade':{frames:6,startSlot:0,frameSeconds:.085,tailSeconds:0,cell:320,columns:7,tiles:26},
    'kaitian-long-wave':{frames:5,startSlot:5,frameSeconds:.085,tailSeconds:0,cell:320,columns:7,tiles:25},
    'zhuri':{frames:6,startSlot:0,frameSeconds:1/15,tailSeconds:.06,cell:768,columns:3,tiles:6},
} as const;
export type SwordLayer = keyof typeof SWORD_LAYERS;
export const SWORD_SKILL_LAYERS:Record<PreparedSwordAbility,readonly SwordLayer[]>={
    kaitian:['kaitian-long-blade','kaitian-long-wave'],zhuri:['zhuri'],
};

// Five native views from north through east to south. West uses their horizontal reflections.
export function kaitianFacing(direction:Point){
    const bank=direction.x||direction.y?Math.round(Math.atan2(Math.abs(direction.x),direction.y)*4/Math.PI):2;
    return {bank,mirror:direction.x<0&&bank>0&&bank<4?-1:1};
}
export function swordTile(layer:SwordLayer,frame:number,bank:number){
    if(layer==='zhuri')return frame;
    // Magic5 reuses the very same opening ring in every direction.
    return layer==='kaitian-long-blade'&&frame===0?0:bank*5+frame;
}
export function swordLayerAnchor(layer:SwordLayer,frame:number,bank:number){
    if(layer==='zhuri')return {x:280/768,y:1-337/768};
    const [x,y]=CATALOG_OFFSETS[layer][bank][frame],cell=SWORD_LAYERS[layer].cell;
    // Two transparent gutter pixels precede the original image in each tile.
    return {x:(2+24-x)/cell,y:1-(2+17-y)/cell};
}
export function swordLayerSeconds(layer:SwordLayer){
    const l=SWORD_LAYERS[layer];return (l.startSlot+l.frames)*l.frameSeconds+l.tailSeconds;
}
export function swordLayerSample(layer:SwordLayer,age:number){
    const l=SWORD_LAYERS[layer],localAge=age+1e-9-l.startSlot*l.frameSeconds;
    const active=localAge>=0&&age+1e-9<swordLayerSeconds(layer);
    const frame=Math.max(0,Math.min(l.frames-1,Math.floor(localAge/l.frameSeconds)));
    const tail=localAge-l.frames*l.frameSeconds;
    const t=l.tailSeconds>0?Math.max(0,Math.min(1,tail/l.tailSeconds)):0;
    return {active,frame,opacity:active?255*(1-t*t*(3-2*t)):0};
}
