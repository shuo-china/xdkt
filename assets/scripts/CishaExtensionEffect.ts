import { GONGSHA_LIGHT } from './GongshaEffect';
import type { Point } from './Battle';
// The pivot is the bright leading edge of each cel in the current right-facing atlas.
export const CISHA_RELEASE_FRAMES = [
    {startMs:255, anchorX:524.123, anchorY:388.824, nativePerPixel:.22556391},
    {startMs:340, anchorX:567.797, anchorY:372.652, nativePerPixel:.16984127},
    {startMs:425, anchorX:622.478, anchorY:364.560, nativePerPixel:.19655172},
] as const;
const fadeStartMs=510, endMs=570;
const openingScale=.38;
export const CISHA_RELEASE_START=CISHA_RELEASE_FRAMES[0].startMs/1000;
export const CISHA_FLIGHT_SECONDS=fadeStartMs/1000-CISHA_RELEASE_START;
// Row 581 is the lower edge of the final cel's bright arc. Lift its center by
// that radius as the wave opens so the lower arc meets the target's ground plane.
const lastCel=CISHA_RELEASE_FRAMES[2];
export const CISHA_WAVE_RADIUS=(581-lastCel.anchorY)*lastCel.nativePerPixel;
export const CISHA_EXTENSION = {framePixels:724,columns:3,frames:CISHA_RELEASE_FRAMES.length,duration:endMs/1000,nativeCellSize:320,displayScale:1,heroArtHeight:320,nativeActorHeights:{2:74,6:74},sourcePixelsPerWorld:GONGSHA_LIGHT.sourcePixelsPerWorld} as const;

// Original three blade segments used by the legacy direction audit.
const BLADE_SEGMENTS = [[33.356,-28.568,58.243,-23.308],[50.962,-7.174,99.599,-0.189],[38.463,-1.106,92.579,10.672]] as const;
export function cishaExtensionSegment(direction:number,frame:number){const [ax,ay,bx,by]=BLADE_SEGMENTS[Math.max(0,Math.min(2,frame))];return direction===6?[-ax,ay,-bx,by]:[ax,ay,bx,by];}

export function cishaTakeoff(origin:Point, aim:Readonly<Point>, castHeight:number, range:number, scale:number){
    const first=CISHA_RELEASE_FRAMES[0];
    // The original opening cel registered x=352.893 at the caster. Its bright arc
    // sits this far down the strike line, even while the current cel grows in size.
    const reach=(first.anchorX-352.893)*first.nativePerPixel*scale;
    const start={x:origin.x+aim.x*reach, y:origin.y+castHeight+aim.y*reach};
    // Preserve the opening speed (half the painted filament) along the locked aim.
    const lead=.5*Math.hypot(first.anchorX-210.5,first.anchorY-279.5)*first.nativePerPixel*openingScale*scale;
    const control={x:start.x+aim.x*lead, y:start.y+aim.y*lead};
    const end={x:origin.x+aim.x*range, y:origin.y+CISHA_WAVE_RADIUS*scale+aim.y*range};
    return {start,control,end,scale};
}

function easedProgress(ms:number,start:number,end:number){
    const t=Math.max(0,Math.min(1,(ms-start)/(end-start)));
    return t*t*(3-2*t);
}

export function cishaExtensionSample(age:number){
    const ms=age*1000+1e-7;
    let frame=0;
    while(frame+1<CISHA_RELEASE_FRAMES.length&&ms>=CISHA_RELEASE_FRAMES[frame+1].startMs)frame++;
    const active=ms>=CISHA_RELEASE_FRAMES[0].startMs&&ms<endMs;
    const t=Math.max(0,Math.min(1,(ms-fadeStartMs)/(endMs-fadeStartMs)));
    const [first,,third]=CISHA_RELEASE_FRAMES;
    const size=openingScale+(1-openingScale)*easedProgress(ms,first.startMs+20,third.startMs);
    return {active,frame,opacity:active?255*(1-t*t*(3-2*t)):0,size};
}
