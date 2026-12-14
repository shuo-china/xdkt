import { GONGSHA_LIGHT } from './GongshaEffect';
import type { Point } from './Battle';
// The pivot is the bright leading edge of each cel in the current right-facing atlas.
export const CISHA_RELEASE_FRAMES = [
    {startMs:255, anchorX:524.123, anchorY:388.824, nativePerPixel:.22556391},
    {startMs:340, anchorX:567.797, anchorY:372.652, nativePerPixel:.16984127},
    {startMs:425, anchorX:622.478, anchorY:364.560, nativePerPixel:.19655172},
] as const;
const fadeStartMs=510, endMs=570;
// First connected blue filament in the opening cel, before the bright crescent.
const tail={x:210.5,y:279.5};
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

export function cishaTakeoff(tip:Point,blade:Point,aim:Readonly<Point>,end:Point,scale:number,mirror:number,aimAngle:number){
    const cel=CISHA_RELEASE_FRAMES[0];
    const dx=mirror*(cel.anchorX-tail.x),dy=tail.y-cel.anchorY;
    const bladeAngle=Math.atan2(blade.y,blade.x);
    const rotation=bladeAngle-Math.atan2(dy,dx)-aimAngle*Math.PI/180;
    const turn=Math.atan2(Math.sin(rotation),Math.cos(rotation))*180/Math.PI;
    const length=Math.hypot(dx,dy)*cel.nativePerPixel*scale*openingScale;
    const ux=Math.cos(bladeAngle),uy=Math.sin(bladeAngle);
    const start={x:tip.x+ux*length,y:tip.y+uy*length};
    // Long blades may already reach the nominal endpoint. Keep the detached
    // light moving forward even in that case.
    const ahead=(end.x-start.x)*aim.x+(end.y-start.y)*aim.y;
    const lead=length*.5,extension=Math.max(0,lead-ahead);
    // Leave along the blade before bending into the hit line. When the sprite
    // swings across the target, discard only its backwards component.
    const backwards=Math.min(0,ux*aim.x+uy*aim.y);
    const control={x:start.x+lead*(ux-backwards*aim.x),y:start.y+lead*(uy-backwards*aim.y)};
    return {start,control,end:{x:end.x+extension*aim.x,y:end.y+extension*aim.y},turn,aimAngle,scale};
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
    const [first,second,third]=CISHA_RELEASE_FRAMES;
    const bladeWeight=1-easedProgress(ms,first.startMs,second.startMs);
    const size=openingScale+(1-openingScale)*easedProgress(ms,first.startMs+20,third.startMs);
    return {active,frame,opacity:active?255*(1-t*t*(3-2*t)):0,bladeWeight,size};
}
