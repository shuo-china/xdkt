import type { ItemKind } from './core/ProjectUIState';

/** Edit here, then rebuild/reload: these are not live UI settings.
 * Use positive multipliers with at most one decimal place.
 * Actors updates world characters and their scene effects/drops together.
 * Icons and character preview are independent HUD controls; drop controls are
 * relative to the shared scene scale. Existing nodes read settings at different
 * lifecycle stages (frame, bind, constructor or spawn).
 */
export const DISPLAY_MULTIPLIERS = {
    actors: 1.0,
    equipmentIcons: 1.0,
    characterPreview: 1.0,
    dropEquipment: 1.0,
    dropEffects: 1.0,
};

/** Fixed geometry of the approved Project presentation, not tuning multipliers.
 * Integer source/display extents record exact pixel densities without rounding.
 * Positions, pivots and bone transforms retain their original precision.
 */
export const DISPLAY_GEOMETRY = {
    hero: {sourceExtent: 100, displayExtent: 28},
    monster: {sourceExtent: 100, displayExtent: 28},
    // Body-relative effect offsets were authored at 26 display units per 100 source pixels.
    sceneEffect: {sourceExtent: 325, displayExtent: 128, referenceActorDensity: 0.26},
    characterPreview: {sourceExtent: 100, displayExtent: 58},
    dropEquipment: {sourceExtent: 100, displayExtent: 38},
    // Derived weapon icons use smaller source canvases; calibrated against Demo's visible weapons.
    dropWeapon: {sourceExtent: 100, displayExtent: 46},
    dropEffect: {sourceExtent: 100, displayExtent: 82},
    pillarDisplaySize: 444.4,
} as const;

export function displayMultiplier(name:keyof typeof DISPLAY_MULTIPLIERS){
    const value=DISPLAY_MULTIPLIERS[name];
    if(!Number.isFinite(value)||value<=0||Math.abs(value*10-Math.round(value*10))>1e-8)
        throw new Error('Display multiplier '+name+' must be positive with at most one decimal place');
    return value;
}

const density=(geometry:{sourceExtent:number;displayExtent:number})=>geometry.displayExtent/geometry.sourceExtent;
export function actorPixelDensity(kind='monster'){
    const geometry=kind==='hero'?DISPLAY_GEOMETRY.hero:DISPLAY_GEOMETRY.monster;
    return density(geometry)*displayMultiplier('actors');
}
/** World effects use the shared scale. Attached effects can follow a specific body's density. */
export function sceneEffectDensity(actorDensity?:number){
    const effect=DISPLAY_GEOMETRY.sceneEffect;
    const scale=actorDensity===undefined?displayMultiplier('actors'):actorDensity/effect.referenceActorDensity;
    return density(effect)*scale;
}
/** Relative to the approved scene size: default 1, not the source-pixel density.
 * Use for motion already authored in world units, preserving its default path.
 */
export function relativeSceneScale(sceneDensity:number){return sceneDensity/density(DISPLAY_GEOMETRY.sceneEffect);}
export function previewPixelDensity(){return density(DISPLAY_GEOMETRY.characterPreview)*displayMultiplier('characterPreview');}
export function dropEquipmentPixelDensity(kind:ItemKind){return density(kind==='weapon'?DISPLAY_GEOMETRY.dropWeapon:DISPLAY_GEOMETRY.dropEquipment)*displayMultiplier('dropEquipment');}
export function dropEffectPixelDensity(){return density(DISPLAY_GEOMETRY.dropEffect)*displayMultiplier('dropEffects');}
// Local UI units inside the auxiliary-atlas-scaled effects parent, NOT PNG pixels.
// Parent density cancels this conversion: pillar = 444.4 * dropEffects * scene.
// Motes/burst retain the atlas density (0.82); only dropEffects is a tuning knob.
export const PILLAR_LOCAL_SIZE=DISPLAY_GEOMETRY.pillarDisplaySize/density(DISPLAY_GEOMETRY.dropEffect);
