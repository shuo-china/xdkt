// Native Magic #3500-3505. Only right art is authored; left mirrors the same cell.
export const LIEHUO_LIGHT = {
    framePixels:640, columns:3, frames:6, frameSeconds:.085, tailSeconds:0,
    nativeCellSize:640, originX:256, originY:256,
    heroArtHeight:320, nativeActorHeight:74,
} as const;
// Catalog hum-3816..3821 and weapon-29016..29021: reviewed right grips/axes.
export const LIEHUO_SEGMENTS = [[25.591,-5.165,28.529,-30.289],[-12.954,-37.995,-44.584,-71.39],[21.324,-38.509,-31.462,-45.445],[33.356,-28.568,58.243,-23.308],[50.962,-7.174,99.599,-0.189],[38.463,-1.106,92.579,10.672]] as const;
export const LIEHUO_FX_SECONDS=LIEHUO_LIGHT.frames*LIEHUO_LIGHT.frameSeconds+LIEHUO_LIGHT.tailSeconds;
export function liehuoSample(age:number){
    const frame=Math.max(0,Math.min(LIEHUO_LIGHT.frames-1,Math.floor(age/LIEHUO_LIGHT.frameSeconds)));
    return {frame,opacity:age<LIEHUO_FX_SECONDS?255:0};
}
