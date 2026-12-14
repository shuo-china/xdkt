import type { BinaryHitTuple } from '../../../Project/assets/scripts/core/PresenceBinaryCodec';
import type { FieldCombatHitRecord as Hit } from '../../../Project/assets/scripts/core/FieldPresenceTypes';

export function hitTuple(h:Hit):BinaryHitTuple {
    return [h.attackerKind==='player'?1:0,h.attackerId,h.targetKind==='player'?1:0,h.targetId,
        h.amount,h.critical?1:0,h.targetHp,h.targetMaxHp,h.ability||'',h.ownerUserId??-1,h.ownerName||'',h.swingId];
}

export function involves(h:Hit,viewer:number|undefined){
    return (h.targetKind==='player'&&h.targetId===viewer)||(h.attackerKind==='player'&&h.attackerId===viewer);
}

// One record can be seen immediately by the attacker and the primary victim,
// then by other observers during the room tick. Membership can change in between.
const sent=new WeakMap<Hit,Set<number>>();
export function delivered(hit:Hit){return sent.has(hit);}
export function receivedHit(hit:Hit,id:number){return sent.get(hit)?.has(id)===true;}
export function appendHit(batch:BinaryHitTuple[],hit:Hit,viewer:number){
    let ids=sent.get(hit);
    if(ids?.has(viewer))return;
    if(!ids)sent.set(hit,ids=new Set());
    ids.add(viewer);
    batch.push(hitTuple(hit));
}
