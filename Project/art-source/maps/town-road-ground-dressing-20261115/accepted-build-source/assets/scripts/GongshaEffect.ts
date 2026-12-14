// Mir Magic #800-875: eight authored directions, six distinct frames each.
// Columns are directions (up, upper-right, right, lower-right, down,
// lower-left, left, upper-left); rows are time. Native offsets are baked in.
export const GONGSHA_LIGHT = {
    framePixels:512, columns:8, directions:8, frames:6, frameSeconds:.085, tailSeconds:0,
    nativeCellSize:256, sourcePixelsPerWorld:154/3.8,
} as const;
export const GONGSHA_FX_SECONDS=GONGSHA_LIGHT.frames*GONGSHA_LIGHT.frameSeconds+GONGSHA_LIGHT.tailSeconds;

export function gongshaDirection(direction:{x:number;y:number}){
    return direction.x<0?6:2; // Gameplay uses the actor's left/right facing only.
}
export function gongshaAtlasIndex(direction:number,frame:number){return frame*GONGSHA_LIGHT.directions+direction;}
export function gongshaAnchor(_frame:number){return {x:.5,y:.5};}
export function gongshaSample(age:number){
    const frame=Math.max(0,Math.min(GONGSHA_LIGHT.frames-1,Math.floor(age/GONGSHA_LIGHT.frameSeconds)));
    return {frame,opacity:255};
}
