import { appendHit, receivedHit } from './CombatResults';
import {actorPriority} from '../../../Project/assets/scripts/core/ActorSync';
import type {BinaryAttackStartTuple, BinaryAttackTuple, BinaryHitTuple} from '../../../Project/assets/scripts/core/PresenceBinaryCodec';
import type {FieldCombatHitRecord} from '../../../Project/assets/scripts/core/FieldPresenceTypes';
import type {FieldRoom} from './fieldRoom';
import {canHitPlayer, type ServerPlayerState as Player} from './fieldModel';
import {wsHub} from './wsHub';

interface Interest {
    focus: number;
    focusUntil: number;
    nextFocus: number;
    opponent: number;
    until: number;
}

interface Identity { userId:number }
const interests = new WeakMap<Identity, Interest>();
function state(p: Player): Interest {
    let value = interests.get(p);
    if (!value) {
        value = {focus:0,focusUntil:0,nextFocus:0,opponent:0,until:0};
        interests.set(p,value);
    }
    return value;
}

// A hint selects one already visible opponent. It cannot change AOI, combat or ownership.
export function focusOpponent(room: FieldRoom, id: number, targetId: unknown, now = Date.now()) {
    const p = room.players.get(id);
    if (!room.isMultiplayer || !p || p.dead || p.hp <= 0 || typeof targetId !== 'number' || !Number.isSafeInteger(targetId)) return;
    const i = state(p);
    if (!targetId) { i.focus = 0; return; }
    if (now < i.nextFocus) return;
    i.nextFocus = now + 120;
    const target = room.players.get(targetId);
    if (!target || target === p || !p.visiblePeers.has(targetId) || target.dead || target.hp <= 0 || !canHitPlayer(p,target,now)) return;
    i.focus = targetId;
    i.focusUntil = now + 4500;
}

export function forgetOpponent(p: Player | undefined, id: number) {
    const i = p && interests.get(p);
    if (!i) return;
    if (i.opponent === id) i.opponent = 0;
    if (i.focus === id) i.focus = 0;
}

export function clearDuel(room: FieldRoom, p: Player) {
    interests.delete(p);
    for (const id of p.visiblePeers) forgetOpponent(room.players.get(id),p.userId);
}

export function markDuel(a: Player, b: Player, now: number) {
    const first = state(a), second = state(b);
    first.opponent = b.userId;
    second.opponent = a.userId;
    first.until = second.until = now + 3500;
}

function watches(i: Interest | undefined, id: number, now: number) {
    return !!i && ((i.focus === id && i.focusUntil > now) || (i.opponent === id && i.until > now));
}

export function isOpponent(a: Identity, b: Identity | undefined, now: number) {
    if (!b) return false;
    return watches(interests.get(a),b.userId,now) || watches(interests.get(b),a.userId,now);
}

// An observer watching a player fight a monster should see the same action
// timeline as a player watching a duel. Never publish beyond mutual visibility.
type Action = BinaryAttackStartTuple | BinaryAttackTuple;
const actions = new WeakMap<Action,Set<number>>();
function markAction(t:Action,id:number) {
    let recipients=actions.get(t);
    if(!recipients)actions.set(t,recipients=new Set());
    recipients.add(id);
}
export function receivedAction(t:Action,id:number) {
    return actions.get(t)?.has(id)===true;
}
function showVisible(room:FieldRoom,actor:Player,t:Action,release:boolean) {
    const now=Date.now();
    // Share this immutable fragment. Each connection resolves its own slots
    // and may combine the action with pending positions or a direct hit.
    const fragment=release ? {at:[t as BinaryAttackTuple]} : {as:[t as BinaryAttackStartTuple]};
    for(const id of actor.visiblePeers){
        const v=room.players.get(id);
        if(!v || !v.visiblePeers.has(actor.userId) || receivedAction(t,id))continue;
        const dx=v.x-actor.x,dy=v.y-actor.y;
        const priority=actorPriority(dx*dx+dy*dy,v.visiblePeers.size,
            (t[1]===1 && t[2]===id) || isOpponent(actor,v,now));
        if(!wsHub.supportsBinary(id))continue;
        wsHub.sendTick(id,fragment,priority);
        markAction(t,id);
    }
}
export function sendWindup(room: FieldRoom, actor: Player, t: BinaryAttackStartTuple) {
    showVisible(room,actor,t,false);
}

export function sendStrike(room: FieldRoom, actor: Player, t: BinaryAttackTuple, hits: FieldCombatHitRecord[]) {
    const id=t[2],uid=actor.userId;
    const paired=t[1]===1 && actor.visiblePeers.has(id) && room.players.get(id)?.visiblePeers.has(uid)
        && wsHub.supportsBinary(id) && wsHub.supportsBinary(uid);
    const victim:BinaryHitTuple[]=[],attacker:BinaryHitTuple[]=[];
    if(paired){
        // Older area damage to the primary victim must precede this release.
        for(const h of room.pendingTickHits){
            if(h.targetKind!=='player'||h.targetId!==id)continue;
            appendHit(victim,h,id);
            appendHit(attacker,h,uid);
        }
    }
    if(wsHub.supportsBinary(uid)){
        for(const h of hits){
            if(paired && h.targetKind==='player' && h.targetId===id)appendHit(victim,h,id);
            // Include all confirmed hits of the swing in the attacker's reply.
            // If a previous hit on this target is waiting, preserve room ordering
            // instead of forwarding another player's damage outside normal AOI.
            if(h.attackerKind!=='player'||h.attackerId!==uid)continue;
            if(room.pendingTickHits.some(prev=>prev.targetKind===h.targetKind && prev.targetId===h.targetId && !receivedHit(prev,uid)))continue;
            appendHit(attacker,h,uid);
        }
    }
    if(paired){
        wsHub.sendTick(id,{at:[t],ht:victim},0);
        markAction(t,id);
    }
    if(attacker.length)wsHub.sendTick(uid,{ht:attacker},0);
    showVisible(room,actor,t,true);
}
