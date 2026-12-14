import type { Battle } from '../core/Battle';

// The tomb's long sloping walls are rasterised into short horizontal and
// vertical steps. Test ahead of a single step to distinguish a glancing
// approach from a head-on impact. Never pick a side at a symmetric corner.
function steerAlongWall(battle:Battle, x:number, y:number){
    const hero=battle.hero;
    const len=Math.hypot(x,y), dx=x/len, dy=y/len;
    const step=hero.speed*battle.stepMs/1000;
    const fits=(sx:number,sy:number)=>battle.canOccupy(hero.x+sx,hero.y+sy,hero.radius);
    if(fits(dx*step,dy*step))return;

    // Probe at ±45°. The longer probe spans two grid steps. The shorter one
    // handles the narrow return at a bend, where the other wall is close.
    const clear=(sx:number,sy:number)=>fits(sx*hero.radius,sy*hero.radius)||
        fits(sx*hero.radius*Math.SQRT1_2,sy*hero.radius*Math.SQRT1_2);
    const left=clear(dx-dy,dy+dx);
    const right=clear(dx+dy,dy-dx);
    if(left===right)return;
    const turn=left?1:-1;
    // Look for the smallest turn that clears the next riser. The normal
    // movement solver still checks monsters, other players and the full body.
    for(const angle of [15,30,45,60,75]){
        const radians=turn*angle*Math.PI/180;
        const c=Math.cos(radians), s=Math.sin(radians);
        const tx=dx*c-dy*s, ty=dy*c+dx*s;
        if(fits(tx*step,ty*step))return {x:tx,y:ty};
    }
}

/** One local keyboard/stick tick. Keep the original intent for the next tick. */
export function stepTombMovement(battle:Battle, x:number, y:number){
    const hero=battle.hero, startX=hero.x, startY=hero.y;
    const slide=steerAlongWall(battle,x,y);
    battle.setInput(slide?.x??x,slide?.y??y);
    battle.step();
    if(hero.state==='run'&&hero.x===startX&&hero.y===startY)hero.state='idle';
}
