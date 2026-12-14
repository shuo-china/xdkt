import { PreparedSwordAbility } from './Battle';

// Catalog-native geometry: one pixel density and fixed ground registration.
export const SWORD_LIGHT = {
    framePixels:768, columns:3, nativeCellSize:768,
    nativeHeroHeight:74, heroArtHeight:320, footX:280, footY:337,
    frameSeconds:1/15,
} as const;
export function swordNativeScale(actorDisplayScale:number){return SWORD_LIGHT.heroArtHeight/SWORD_LIGHT.nativeHeroHeight*actorDisplayScale;}
export const SWORD_LAYERS = {
    'kaitian-long-blade':{frames:6,startSlot:0,tailSeconds:0},
    // Magic5 570..574 are EMPTY. Visible frames 575..579 begin five slots later.
    'kaitian-long-wave':{frames:5,startSlot:5,tailSeconds:.06},
    'zhuri':{frames:6,startSlot:0,tailSeconds:.06},
} as const;
export type SwordLayer = keyof typeof SWORD_LAYERS;
// Same original foot registration for all three layers and every time slot.
export const SWORD_PIVOTS:Record<SwordLayer,readonly (readonly [number,number])[]>={
    'kaitian-long-blade':[[280,337]],'kaitian-long-wave':[[280,337]],'zhuri':[[280,337]],
};
export function swordLayerAnchor(_layer:SwordLayer,_frame:number){
    return {x:SWORD_LIGHT.footX/SWORD_LIGHT.framePixels,y:1-SWORD_LIGHT.footY/SWORD_LIGHT.framePixels};
}
export function swordLayerHeight(_layer:SwordLayer,_frame:number){return 0;}
export const SWORD_SKILL_LAYERS:Record<PreparedSwordAbility,readonly SwordLayer[]>={
    kaitian:['kaitian-long-blade','kaitian-long-wave'],zhuri:['zhuri'],
};
export function swordLayerSeconds(layer:SwordLayer){
    const l=SWORD_LAYERS[layer];return (l.startSlot+l.frames)*SWORD_LIGHT.frameSeconds+l.tailSeconds;
}
export function swordLayerSample(layer:SwordLayer,age:number){
    const l=SWORD_LAYERS[layer],localAge=age-l.startSlot*SWORD_LIGHT.frameSeconds;
    const active=localAge>=0&&age<swordLayerSeconds(layer);
    const frame=Math.max(0,Math.min(l.frames-1,Math.floor(localAge/SWORD_LIGHT.frameSeconds)));
    const tail=localAge-l.frames*SWORD_LIGHT.frameSeconds;
    const t=l.tailSeconds>0?Math.max(0,Math.min(1,tail/l.tailSeconds)):0;
    return {active,frame,opacity:active?255*(1-t*t*(3-2*t)):0};
}
