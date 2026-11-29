/** Approved pillar motion, independent of frame rate. */
const DROP_DURATIONS = {land:.5, wait:1.2, collect:.5};
export const LOOT_TIMING = {...DROP_DURATIONS,
    collectStart:DROP_DURATIONS.land+DROP_DURATIONS.wait,
    finish:DROP_DURATIONS.land+DROP_DURATIONS.wait+DROP_DURATIONS.collect};
export interface LootPoint {x:number;y:number}

export interface LootParticle {id:string;role:string;frame:number;birth:number;life:number;x:number;y:number;width:number;height:number;angle:number;alpha:number}
const random=(s:number)=>{const n=Math.sin(s*12.9898+78.233)*43758.5453;return n-Math.floor(n);};
/** Continuous motes for the approved straight-pillar composition, sampled independently of frame rate. */
export function pillarMotes(time:number,emissionStop=Infinity):LootParticle[]{
    if(time<0)return [];
    const particles:LootParticle[]=[],rate=8;
    for(let i=Math.max(0,Math.ceil((time-2.2)*rate));i<=Math.floor(Math.min(time,emissionStop)*rate);i++){
        const birth=i/rate,life=1.65+random(i+31)*.5,u=(time-birth)/life;
        if(u<0||u>=1)continue;
        const size=40+random(i+17)*20;
        particles.push({id:'pillar:'+i,role:'spark',frame:4,birth,life,x:(random(i+7)-.5)*120+Math.sin(u*5+i)*7,y:20+u*330,width:size,height:size,angle:0,
            alpha:Math.pow(Math.sin(u*Math.PI),.65)*(.72+.28*Math.sin(u*13+i)**2)});
    }
    return particles.slice(-18);
}
/** Points are already world coordinates; scale only the additional authored arc.
 * Default 1 retains the approved 38-world-unit arc, not 38 source pixels.
 */
export function lootMotion(age:number,hold:boolean,start:LootPoint,end:LootPoint,target:LootPoint,relativeScale=1){
    const t=Math.max(0,age), mix=(a:number,b:number,u:number)=>a+(b-a)*u;
    if(t<LOOT_TIMING.land){const u=t/LOOT_TIMING.land;
        return {phase:'fall' as const,x:mix(start.x,end.x,u),y:mix(start.y,end.y,u)+Math.sin(u*Math.PI)*38*relativeScale,scale:1,done:false};
    }
    if(hold||t<LOOT_TIMING.collectStart)return {phase:'ground' as const,x:end.x,y:end.y,scale:1,done:false};
    const u=Math.min(1,(t-LOOT_TIMING.collectStart)/LOOT_TIMING.collect),e=u*u*(3-2*u);
    return {phase:'collect' as const,x:mix(end.x,target.x,e),y:mix(end.y,target.y,e),scale:1-.6*e,done:t>=LOOT_TIMING.finish};
}
