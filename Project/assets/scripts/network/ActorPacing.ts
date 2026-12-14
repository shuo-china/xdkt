import { actorInputPeriod, isTurn } from '../core/ActorSync';
// Presentation priorities only. No local hit, range, damage or cooldown prediction.
export class ActorPacing {
    private focus = 0;
    private refreshAt = 0;
    private lastDx = 0;
    private lastDy = 0;
    private hasVector = false;
    fastUntil = 0;
    nearUntil = 0;
    period(now:number, locked:boolean, moving:boolean, dx:number, dy:number, facingChanged:boolean, observed=false) {
        const priority = locked || now < this.fastUntil ? 0 : now < this.nearUntil ? 1 : 2;
        // Signal a turn early even when the only other players are at the edge
        // of the view. Straight running and solo play retain their normal rates.
        const turn = moving && (facingChanged || this.turn(dx,dy));
        return actorInputPeriod(observed && turn && priority===2 ? 1 : priority,turn);
    }

    reset() {
        this.focus = this.refreshAt = this.fastUntil = this.nearUntil = 0;
        this.hasVector = false;
    }
    track(id:number, now:number, send:(id:number)=>boolean) {
        if (!id && !this.focus) return;
        if (id === this.focus && now < this.refreshAt) return;
        if (id && now < this.refreshAt - 2800) return;
        if (send(id)) {
            this.focus = id;
            this.refreshAt = now + 3000;
        }
    }
    turn(dx:number,dy:number) {
        return this.hasVector && isTurn(this.lastDx,this.lastDy,dx,dy);
    }
    sent(dx:number,dy:number,moving:boolean) {
        const length=Math.hypot(dx,dy);
        this.hasVector=moving && length>=.01;
        if(this.hasVector){this.lastDx=dx/length;this.lastDy=dy/length;}
    }
}
