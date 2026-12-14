import { Point } from './Battle';

// The same torso-height casting point already used by the passive sword light.
// Character x/y is a foot position, not the center of the visible character.
export const SWORD_CAST_HEIGHT = 27;

/** Orient the texture's forward (+X) axis to the actual, locked attack vector.
 * Retain horizontal mirroring on the left hemisphere so a left-facing overhead
 * swing is not turned upside down. The residual rotation also handles up/down.
 */
export function swordOrientation(direction:Point){
    const length=Math.hypot(direction.x,direction.y);
    const x=length>1e-6?direction.x/length:1,y=length>1e-6?direction.y/length:0;
    const mirror=x<0?-1:1;
    let angle=Math.atan2(y,x)*180/Math.PI-(mirror<0?180:0);
    if(angle<-180)angle+=360;
    return {mirror,angle};
}
