/** Fixed-canvas PNG poses share one ground anchor; timings are in milliseconds. */
export interface MapSpriteAnimation {
    texture:string;
    frameWidth:number; frameHeight:number;
    anchor:[number,number]; pixelScale:number; offset:[number,number];
    frames:{x:number;y:number;durationMs:number}[];
}

export function mapAnimationFrame(durations:readonly number[],elapsedMs:number):number {
    if(!Number.isFinite(elapsedMs))throw new Error('Invalid map animation time');
    const total=durations.reduce((a,b)=>a+b,0);
    if(!durations.length||!Number.isFinite(total)||durations.some(d=>!Number.isFinite(d)||d<=0))throw new Error('Invalid map animation durations');
    let phase=((elapsedMs%total)+total)%total;
    for(let i=0;i<durations.length;i++){if(phase<durations[i])return i;phase-=durations[i];}
    return 0;
}
