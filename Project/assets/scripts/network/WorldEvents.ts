import { SWORD_SKILL_PRIORITY } from '../core/SkillConfig';
import type { EconomyDeltaPatch,RewardReceipt } from '../core/EconomyStore';
import type { TownPlayerSnapshot, TownServerEvent } from '../core/TownPresenceTypes';
import type { FieldServerEvent,FieldPlayerSnapshot,FieldCombatHitRecord,FieldMonsterSnapshot } from '../core/FieldPresenceTypes';
import { PK_SWITCH_HINT,sanitizePkMode } from '../core/PkRules';
import { BIN_OP_FIELD_TICK, BIN_OP_TOWN_MOVES,RoomStream,decodeTownMovesBinary } from '../core/PresenceBinaryCodec';

/** Decode the trusted server stream without involving session, authentication or transport state. */
export abstract class WorldEvents {
    protected abstract emitFieldEvent(event:FieldServerEvent):void;
    protected abstract emitTownEvent(event:TownServerEvent):void;
    abstract applyAuthoritativeEconomyDelta(delta:EconomyDeltaPatch|undefined,saveRevision?:number):void;
    protected activeTownMapId = 'mengzhong';
    protected activeFieldMapId = '';
    protected readonly townProfileCache = new Map<
        number,
        { nickname: string; level: number; outfitId: string; weaponId: string }
    >();
    protected readonly fieldProfileCache = new Map<
        number,
        { nickname: string; level: number; outfitId: string; weaponId: string }
    >();

    private readonly townStream=new RoomStream();
    private readonly fieldStream=new RoomStream();
    protected receiveWorldEvent(msg:any):void {
        (msg.type.startsWith('town.')?this.townStream:this.fieldStream).observe(msg);
        if (msg.type === 'town.snapshot' && Array.isArray(msg.players)) {
            const selfPos =
                msg.self &&
                Number.isFinite(Number(msg.self.x)) &&
                Number.isFinite(Number(msg.self.y))
                    ? {
                          x: Number(msg.self.x),
                          y: Number(msg.self.y),
                          adjusted: Boolean(msg.self.adjusted),
                      }
                    : undefined;
            const mapId = String(msg.mapId || 'mengzhong');
            this.activeTownMapId = mapId;
            this.townProfileCache.clear();
            for (const p of msg.players as TownPlayerSnapshot[]) {
                this.townProfileCache.set(p.userId, {
                    nickname: p.nickname,
                    level: p.level,
                    outfitId: p.outfitId,
                    weaponId: p.weaponId,
                });
            }
            this.emitTownEvent({
                type: 'snapshot',
                mapId,
                self: selfPos
                    ? {
                          ...selfPos,
                          ...(msg.self?.pkPoints !== undefined
                              ? { pkPoints: Number(msg.self.pkPoints) || 0 }
                              : {}),
                          ...(msg.self?.nameColor ? { nameColor: msg.self.nameColor } : {}),
                      }
                    : undefined,
                players: msg.players as TownPlayerSnapshot[],
            });
            return;
        }

        if (msg.type === 'town.position') {
            if (Number.isFinite(Number(msg.x)) && Number.isFinite(Number(msg.y))) {
                this.emitTownEvent({
                    type: 'position',
                    mapId: String(msg.mapId || 'mengzhong'),
                    x: Number(msg.x),
                    y: Number(msg.y),
                    seq: Number(msg.seq) || 0,
                    ...(msg.cseq !== undefined ? { cseq: Number(msg.cseq) || 0 } : {}),
                });
            }
            return;
        }

        if (msg.type === 'town.player.join' && msg.player) {
            const p = msg.player as TownPlayerSnapshot;
            this.townProfileCache.set(p.userId, {
                nickname: p.nickname,
                level: p.level,
                outfitId: p.outfitId,
                weaponId: p.weaponId,
            });
            this.emitTownEvent({
                type: 'join',
                mapId: String(msg.mapId || this.activeTownMapId || 'mengzhong'),
                player: p,
            });
            return;
        }

        if (msg.type === 'town.peer.in') {
            const uid = Number(msg.u) || 0;
            const cached = this.townProfileCache.get(uid);
            if (cached) {
                this.emitTownEvent({
                    type: 'join',
                    mapId: this.activeTownMapId || 'mengzhong',
                    player: {
                        userId: uid,
                        nickname: cached.nickname,
                        level: cached.level,
                        outfitId: cached.outfitId,
                        weaponId: cached.weaponId,
                        x: Number(msg.x) || 0,
                        y: Number(msg.y) || 0,
                        facing: Number(msg.f) < 0 ? -1 : 1,
                        moving: Boolean(msg.m),
                        ...(msg.nc ? { nameColor: msg.nc } : {}),
                    },
                });
            }
            return;
        }

        if (msg.type === 'town.player.move') {
            this.emitTownEvent({
                type: 'move',
                mapId: String(msg.mapId || 'mengzhong'),
                userId: Number(msg.userId) || 0,
                x: Number(msg.x) || 0,
                y: Number(msg.y) || 0,
                facing: Number(msg.facing) < 0 ? -1 : 1,
                moving: Boolean(msg.moving),
                seq: Number(msg.seq) || 0,
            });
            return;
        }

        if (msg.type === 'town.player.update') {
            const uid = Number(msg.userId) || 0;
            const nickname = String(msg.nickname || '');
            const level = Number(msg.level) || 1;
            const outfitId = String(msg.outfitId || '');
            const weaponId = String(msg.weaponId || '');
            this.townProfileCache.set(uid, { nickname, level, outfitId, weaponId });
            this.emitTownEvent({
                type: 'update',
                mapId: String(msg.mapId || 'mengzhong'),
                userId: uid,
                nickname,
                level,
                outfitId,
                weaponId,
                ...(msg.pkPoints !== undefined ? { pkPoints: Number(msg.pkPoints) || 0 } : {}),
                ...(msg.nameColor ? { nameColor: msg.nameColor } : {}),
            });
            return;
        }

        if (msg.type === 'town.player.leave') {
            this.emitTownEvent({
                type: 'leave',
                mapId: String(msg.mapId || 'mengzhong'),
                userId: Number(msg.userId) || 0,
            });
            return;
        }

        if (msg.type === 'field.snapshot' && Array.isArray(msg.players) && Array.isArray(msg.monsters)) {
            const mapId = String(msg.mapId || '');
            const skillCooldownsMs: Extract<FieldServerEvent, { type: 'snapshot' }>['self']['skillCooldownsMs'] = {};
            for (const skill of SWORD_SKILL_PRIORITY) {
                const remaining = msg.self?.skillCooldownsMs?.[skill];
                if (typeof remaining === 'number' && Number.isFinite(remaining) && remaining >= 0) {
                    skillCooldownsMs[skill] = remaining;
                }
            }
            this.activeFieldMapId = mapId;
            this.fieldProfileCache.clear();
            for (const p of msg.players as FieldPlayerSnapshot[]) {
                this.fieldProfileCache.set(p.userId, {
                    nickname: p.nickname,
                    level: p.level,
                    outfitId: p.outfitId,
                    weaponId: p.weaponId,
                });
            }
            this.emitFieldEvent({
                type: 'snapshot',
                mapId,
                self: {
                    x: Number(msg.self?.x) || 0,
                    y: Number(msg.self?.y) || 0,
                    hp: Number.isFinite(msg.self?.hp) ? msg.self.hp : 1,
                    maxHp: Number(msg.self?.maxHp) || 1,
                    dead: Boolean(msg.self?.dead),
                    paralysisRemainingMs: Number(msg.self?.paralysisRemainingMs) || 0,
                    skillCooldownsMs,
                    pkMode: sanitizePkMode(msg.self?.pkMode),
                    ...(msg.self?.pkPoints !== undefined
                        ? { pkPoints: Number(msg.self.pkPoints) || 0 }
                        : {}),
                    ...(msg.self?.nameColor ? { nameColor: msg.self.nameColor } : {}),
                    adjusted: Boolean(msg.self?.adjusted),
                },
                players: msg.players as FieldPlayerSnapshot[],
                monsters: msg.monsters as FieldMonsterSnapshot[],
                ...(Array.isArray(msg.minimapPlayers)
                    ? { minimapPlayers: msg.minimapPlayers }
                    : {}),
                ...(Array.isArray(msg.groundDrops) ? { groundDrops: msg.groundDrops } : {}),
            });
            return;
        }

        if(msg.type==='field.summary' && msg.mapId===this.activeFieldMapId){
            this.emitFieldEvent({type:'summary',mapId:msg.mapId,data:msg.data});return;
        }
        if(msg.type==='mini.update' && msg.mapId===this.activeFieldMapId){
            this.emitFieldEvent({type:'minimap.delta',mapId:msg.mapId,full:msg.full,remove:msg.remove,updates:msg.updates});return;
        }
        if (msg.type === 'field.minimap.players' && Array.isArray(msg.players)) {
            const list: Array<[number, number, number]> = [];
            for (const t of msg.players) {
                if (!Array.isArray(t) || t.length < 3) continue;
                const uid = Number(t[0]) || 0;
                if (uid <= 0) continue;
                list.push([uid, Number(t[1]) || 0, Number(t[2]) || 0]);
            }
            this.emitFieldEvent({
                type: 'minimap.players',
                mapId: String(msg.mapId || ''),
                players: list,
            });
            return;
        }

        if (msg.type === 'field.position') {
            if (Number.isFinite(Number(msg.x)) && Number.isFinite(Number(msg.y))) {
                this.emitFieldEvent({
                    type: 'position',
                    mapId: String(msg.mapId || ''),
                    x: Number(msg.x),
                    y: Number(msg.y),
                    seq: Number(msg.seq) || 0,
                    ...(msg.cseq !== undefined ? { cseq: Number(msg.cseq) || 0 } : {}),
                });
            }
            return;
        }

        if (msg.type === 'field.player.join' && msg.player) {
            const p = msg.player as FieldPlayerSnapshot;
            this.fieldProfileCache.set(p.userId, {
                nickname: p.nickname,
                level: p.level,
                outfitId: p.outfitId,
                weaponId: p.weaponId,
            });
            this.emitFieldEvent({
                type: 'player.join',
                mapId: String(msg.mapId || this.activeFieldMapId || ''),
                player: p,
            });
            return;
        }

        if (msg.type === 'field.peer.in') {
            const uid = Number(msg.u) || 0;
            const cached = this.fieldProfileCache.get(uid);
            if (cached) {
                this.emitFieldEvent({
                    type: 'player.join',
                    mapId: this.activeFieldMapId || '',
                    player: {
                        userId: uid,
                        nickname: cached.nickname,
                        level: cached.level,
                        outfitId: cached.outfitId,
                        weaponId: cached.weaponId,
                        x: Number(msg.x) || 0,
                        y: Number(msg.y) || 0,
                        facing: Number(msg.f) < 0 ? -1 : 1,
                        moving: Boolean(msg.m),
                        hp: Number(msg.hp) || 0,
                        maxHp: Number(msg.mhp) || 1,
                        dead: Boolean(msg.d),
                        pkMode: Number(msg.pk) === 2 ? 'justice' : Number(msg.pk) === 1 ? 'all' : 'peace',
                        ...(msg.nc ? { nameColor: msg.nc } : {}),
                    },
                });
            }
            return;
        }

        if (msg.type === 'field.player.move') {
            this.emitFieldEvent({
                type: 'player.move',
                mapId: String(msg.mapId || ''),
                userId: Number(msg.userId) || 0,
                x: Number(msg.x) || 0,
                y: Number(msg.y) || 0,
                facing: Number(msg.facing) < 0 ? -1 : 1,
                moving: Boolean(msg.moving),
                snap: Boolean(msg.snap),
                seq: Number(msg.seq) || 0,
            });
            return;
        }

        if (msg.type === 'field.player.update') {
            const uid = Number(msg.userId) || 0;
            if(msg.mapId!==this.activeFieldMapId)return;
            const cached=this.fieldProfileCache.get(uid);
            if(msg.nickname===undefined&&!cached)return;
            const nickname=String(msg.nickname??cached?.nickname??'');
            const level=Number(msg.level??cached?.level)||1;
            const outfitId=String(msg.outfitId??cached?.outfitId??'');
            const weaponId=String(msg.weaponId??cached?.weaponId??'');
            if(msg.nickname!==undefined)this.fieldProfileCache.set(uid,{nickname,level,outfitId,weaponId});
            this.emitFieldEvent({
                type: 'player.update',
                mapId: String(msg.mapId || ''),
                userId: uid,
                nickname,
                level,
                outfitId,
                weaponId,
                hp: Number(msg.hp) ?? 1,
                maxHp: Number(msg.maxHp) || 1,
                dead: Boolean(msg.dead),
                pkMode: sanitizePkMode(msg.pkMode),
                ...(msg.pkPoints !== undefined ? { pkPoints: Number(msg.pkPoints) || 0 } : {}),
                ...(msg.nameColor ? { nameColor: msg.nameColor } : {}),
            });
            return;
        }

        if (msg.type === 'field.player.hp') {
            this.emitFieldEvent({
                type: 'player.hp',
                mapId: String(msg.mapId || ''),
                userId: Number(msg.userId) || 0,
                hp: Number(msg.hp) ?? 0,
                maxHp: Number(msg.maxHp) || 1,
            });
            return;
        }

        if (msg.type === 'field.players.hp' && Array.isArray(msg.players)) {
            this.emitFieldEvent({
                type: 'players.hp',
                mapId: String(msg.mapId || ''),
                players: msg.players.map((p: any) => ({
                    userId: Number(p?.userId) || 0,
                    hp: Number(p?.hp) ?? 0,
                    maxHp: Number(p?.maxHp) || 1,
                })),
            });
            return;
        }

        if (msg.type === 'field.player.attack_start') {
            this.emitFieldEvent({
                type: 'player.attack_start',
                mapId: String(msg.mapId || ''),
                userId: Number(msg.userId) || 0,
                swingId: Number(msg.swingId) || undefined,
                targetKind: msg.targetKind === 'player' ? 'player' : 'monster',
                targetId: Number(msg.targetId) || 0,
                facing: Number(msg.facing) < 0 ? -1 : 1,
                castSpeedBps: Number(msg.castSpeedBps) || 10000,
                origin: { x: Number(msg.origin?.x) || 0, y: Number(msg.origin?.y) || 0 },
                direction: { x: Number(msg.direction?.x ?? 1), y: Number(msg.direction?.y) || 0 },
            });
            return;
        }

        if (msg.type === 'field.player.attack') {
            this.emitFieldEvent({
                type: 'player.attack',
                swingId: Number(msg.swingId) || undefined,
                swingAgeMs: Number(msg.swingAgeMs) || 0,
                ...((msg.cooldownSkill === 'liehuo' || msg.cooldownSkill === 'kaitian' || msg.cooldownSkill === 'zhuri') &&
                    Number.isFinite(msg.cooldownRemainingMs) ? { cooldownSkill: msg.cooldownSkill,
                        cooldownRemainingMs: Math.max(0, msg.cooldownRemainingMs) } : {}),
                ...(Number.isFinite(msg.castCooldownRemainingMs)
                    ? { castCooldownRemainingMs: Math.max(0, msg.castCooldownRemainingMs) } : {}),
                mapId: String(msg.mapId || ''),
                userId: Number(msg.userId) || 0,
                targetKind: msg.targetKind === 'player' ? 'player' : 'monster',
                targetId: Number(msg.targetId) || 0,
                facing: Number(msg.facing) < 0 ? -1 : 1,
                ability: msg.ability || 'cisha',
                gongshaEnabled: Boolean(msg.gongshaEnabled),
                cishaEnabled: Boolean(msg.cishaEnabled),
                castSpeedBps: Number(msg.castSpeedBps) || 10000,
                origin: { x: Number(msg.origin?.x) || 0, y: Number(msg.origin?.y) || 0 },
                direction: { x: Number(msg.direction?.x ?? 1), y: Number(msg.direction?.y) || 0 },
            });
            return;
        }

        if (msg.type === 'field.player.death') {
            this.emitFieldEvent({
                type: 'player.death',
                mapId: String(msg.mapId || ''),
                userId: Number(msg.userId) || 0,
                killerKind: msg.killerKind === 'player' ? 'player' : 'monster',
                killerId: Number(msg.killerId) || 0,
                killerName: String(msg.killerName || ''),
                ...(msg.killerIsBoss === true ? { killerIsBoss: true } : {}),
                ...(msg.x !== undefined ? { x: Number(msg.x) } : {}),
                ...(msg.y !== undefined ? { y: Number(msg.y) } : {}),
                ...(Array.isArray(msg.droppedItems) ? { droppedItems: msg.droppedItems } : {}),
            });
            return;
        }

        if (msg.type === 'field.drops.spawn' && Array.isArray(msg.drops)) {
            this.emitFieldEvent({
                type: 'drops.spawn',
                mapId: String(msg.mapId || ''),
                drops: msg.drops,
            });
            return;
        }

        if (msg.type === 'field.drops.remove' && Array.isArray(msg.dropIds)) {
            this.emitFieldEvent({
                type: 'drops.remove',
                mapId: String(msg.mapId || ''),
                dropIds: msg.dropIds.map((id: unknown) => String(id || '')).filter(Boolean),
                ...(msg.pickedByUserId !== undefined
                    ? { pickedByUserId: Number(msg.pickedByUserId) || 0 }
                    : {}),
                ...(msg.pickedByName ? { pickedByName: String(msg.pickedByName) } : {}),
            });
            return;
        }

        if (msg.type === 'field.drop.pickup_result') {
            this.emitFieldEvent({
                type: 'drop.pickup_result',
                mapId: String(msg.mapId || ''),
                dropId: String(msg.dropId || ''),
                ok: Boolean(msg.ok),
                ...(msg.catalogId ? { catalogId: String(msg.catalogId) } : {}),
                ...(msg.name ? { name: String(msg.name) } : {}),
                ...(msg.reason ? { reason: String(msg.reason) } : {}),
            });
            return;
        }

        if (msg.type === 'field.player.revive') {
            this.emitFieldEvent({
                type: 'player.revive',
                mapId: String(msg.mapId || ''),
                userId: Number(msg.userId) || 0,
                x: Number(msg.x) || 0,
                y: Number(msg.y) || 0,
                hp: Number(msg.hp) || 1,
                maxHp: Number(msg.maxHp) || 1,
            });
            return;
        }

        if (msg.type === 'field.player.leave') {
            this.emitFieldEvent({
                type: 'player.leave',
                mapId: String(msg.mapId || ''),
                userId: Number(msg.userId) || 0,
            });
            return;
        }

        if (msg.type === 'field.monsters.reconcile' && Array.isArray(msg.monsters)) {
            if (msg.mode !== 'solo' && msg.mode !== 'multi') return;
            this.emitFieldEvent({
                type: 'monsters.reconcile',
                mapId: String(msg.mapId || ''),
                mode: msg.mode,
                monsters: msg.monsters as FieldMonsterSnapshot[],
                rejectedAttack: msg.rejectedAttack,
            });
            return;
        }

        if (msg.type === 'field.monsters.sync' && Array.isArray(msg.monsters)) {
            this.emitFieldEvent({
                type: 'monsters.sync',
                mapId: String(msg.mapId || ''),
                monsters: msg.monsters,
            });
            return;
        }

        if (msg.type === 'field.monster.attack') {
            this.emitFieldEvent({
                type: 'monster.attack',
                mapId: String(msg.mapId || ''),
                monsterId: Number(msg.monsterId) || 0,
                targetUserId: Number(msg.targetUserId) || 0,
                x: Number(msg.x) || 0,
                y: Number(msg.y) || 0,
                facing: Number(msg.facing) < 0 ? -1 : 1,
            });
            return;
        }

        if (msg.type === 'field.monsters.attack' && Array.isArray(msg.attacks)) {
            const mapId = String(msg.mapId || '');
            for (const atk of msg.attacks) {
                this.emitFieldEvent({
                    type: 'monster.attack',
                    mapId,
                    monsterId: Number(atk?.monsterId) || 0,
                    targetUserId: Number(atk?.targetUserId) || 0,
                    x: Number(atk?.x) || 0,
                    y: Number(atk?.y) || 0,
                    facing: Number(atk?.facing) < 0 ? -1 : 1,
                });
            }
            return;
        }

        if (msg.type === 'field.paralysis') {
            this.emitFieldEvent({type:'paralysis',mapId:String(msg.mapId),targetKind:msg.targetKind,
                targetId:Number(msg.targetId),remainingMs:Number(msg.remainingMs),x:Number(msg.x),y:Number(msg.y)});
            return;
        }
        if (msg.type === 'field.monster.spawn' && msg.monster) {
            this.emitFieldEvent({
                type: 'monster.spawn',
                mapId: String(msg.mapId || ''),
                monster: msg.monster as FieldMonsterSnapshot,
            });
            return;
        }

        if (msg.type === 'field.monster.death') {
            if (msg.economyDelta) {
                this.applyAuthoritativeEconomyDelta(
                    msg.economyDelta as EconomyDeltaPatch,
                    Number(msg.saveRevision)
                );
            }
            const killerUserId = Number(msg.killerUserId) || 0;
            const ownerUserId = Number(msg.ownerUserId) || killerUserId;
            this.emitFieldEvent({
                type: 'monster.death',
                mapId: String(msg.mapId || ''),
                monsterId: Number(msg.monsterId) || 0,
                spawnId: String(msg.spawnId || ''),
                kind: String(msg.kind || ''),
                x: Number(msg.x) || 0,
                y: Number(msg.y) || 0,
                respawnRemainingMs: Number(msg.respawnRemainingMs) || 0,
                killerUserId,
                ownerUserId,
                killId: String(msg.killId || ''),
                reward: (msg.reward as RewardReceipt | null | undefined) ?? undefined,
            });
            return;
        }

        if (msg.type === 'field.loot.fx') {
            const items = Array.isArray(msg.items)
                ? msg.items.map((id: unknown) => String(id || '')).filter(Boolean)
                : [];
            const recycled = Array.isArray(msg.recycled)
                ? msg.recycled.map((id: unknown) => String(id || '')).filter(Boolean)
                : [];
            if (items.length > 0 || recycled.length > 0) {
                this.emitFieldEvent({
                    type: 'loot.fx',
                    mapId: String(msg.mapId || ''),
                    ownerUserId: Number(msg.ownerUserId) || 0,
                    x: Number(msg.x) || 0,
                    y: Number(msg.y) || 0,
                    items,
                    ...(recycled.length > 0 ? { recycled } : {}),
                });
            }
            return;
        }

        if (msg.type === 'field.combat.hit' && Array.isArray(msg.hits)) {
            this.emitFieldEvent({
                type: 'combat.hit',
                mapId: String(msg.mapId || ''),
                hits: msg.hits as FieldCombatHitRecord[],
            });
            return;
        }

        if (msg.type === 'field.pk.windup') {
            this.emitFieldEvent({ type: 'pk.windup', mapId: msg.mapId, targetId: msg.targetId, reqId: msg.reqId });
            return;
        }

        if (msg.type === 'field.pk.rejected') {
            this.emitFieldEvent({
                type: 'pk.rejected',
                mapId: String(msg.mapId || ''),
                targetId: Number(msg.targetId),
                reason: msg.reason || 'peace_mode',
                message: String(msg.message || PK_SWITCH_HINT),
            });
            return;
        }
    }

    protected handleBinaryWsMessage(bytes: Uint8Array): void {
        if (bytes.byteLength === 0) return;
        const op = bytes[0];
        if (op === BIN_OP_TOWN_MOVES) {
            const mv = decodeTownMovesBinary(bytes,this.townStream.ids,this.townStream.history);
            const mapId = this.activeTownMapId || 'mengzhong';
            for (const t of mv) {
                this.emitTownEvent({
                    type: 'move',
                    mapId,
                    userId: t[0],
                    x: t[1],
                    y: t[2],
                    facing: t[3],
                    moving: t[4] === 1,
                    seq: t[5],
                });
            }
            return;
        }
        if (op === BIN_OP_FIELD_TICK) {
            const tick = this.fieldStream.decode(bytes);
            if (!tick) throw new Error('FIELD_STREAM_DESYNC');
            const mapId = this.activeFieldMapId || '';
            if(tick.hp?.length){
                this.emitFieldEvent({type:'players.hp',mapId,players:tick.hp.map(([userId,hp,maxHp])=>({userId,hp,maxHp}))});
            }
            if (tick.mv) {
                for (const t of tick.mv) {
                    this.emitFieldEvent({
                        type: 'player.move',
                        mapId,
                        userId: t[0],
                        x: t[1],
                        y: t[2],
                        facing: t[3],
                        moving: t[4] === 1,
                        snap: false,
                        seq: t[5],
                    });
                }
            }
            if (tick.as) {
                for (const t of tick.as) {
                    this.emitFieldEvent({
                        type: 'player.attack_start',
                        mapId,
                        userId: t[0],
                        swingId: t[9],
                        targetKind: t[1] === 1 ? 'player' : 'monster',
                        targetId: t[2],
                        facing: t[3],
                        castSpeedBps: t[4] || 10000,
                        origin: { x: t[5], y: t[6] },
                        direction: { x: t[7], y: t[8] },
                    });
                }
            }
            if (tick.at) {
                for (const t of tick.at) {
                    this.emitFieldEvent({
                        type: 'player.attack',
                        mapId,
                        userId: t[0],
                        swingId: t[12],
                        swingAgeMs: t[13],
                        targetKind: t[1] === 1 ? 'player' : 'monster',
                        targetId: t[2],
                        facing: t[3],
                        ability: (t[4] || 'cisha') as any,
                        gongshaEnabled: t[5] === 1,
                        cishaEnabled: t[6] === 1,
                        castSpeedBps: t[7] || 10000,
                        origin: { x: t[8], y: t[9] },
                        direction: { x: t[10], y: t[11] },
                    });
                }
            }
            if (tick.ma) {
                for (const t of tick.ma) {
                    this.emitFieldEvent({
                        type: 'monster.attack',
                        mapId,
                        monsterId: t[0],
                        targetUserId: t[1],
                        x: t[2],
                        y: t[3],
                        facing: t[4],
                    });
                }
            }
            if (tick.ht) {
                const hits: FieldCombatHitRecord[] = [];
                for (const t of tick.ht) {
                    const rec: FieldCombatHitRecord = {
                        attackerKind: t[0] === 1 ? 'player' : 'monster',
                        attackerId: t[1],
                        targetKind: t[2] === 1 ? 'player' : 'monster',
                        targetId: t[3],
                        amount: t[4],
                        critical: t[5] === 1,
                        targetHp: t[6],
                        targetMaxHp: t[7] || 1,
                        swingId: t[11],
                    };
                    if (t[8]) rec.ability = t[8] as any;
                    if (t[9] >= 0) {
                        rec.ownerUserId = t[9];
                        rec.ownerName = t[10] || '';
                    }
                    hits.push(rec);
                }
                if (hits.length > 0) {
                    this.emitFieldEvent({
                        type: 'combat.hit',
                        mapId,
                        hits,
                    });
                }
            }
            if (tick.ms && tick.ms.length > 0) {
                const monsters = tick.ms.map(t => ({
                    id: t[0],
                    ...(t[8] ? { snap: true } : {}),
                    x: t[1],
                    y: t[2],
                    facing: t[3],
                    state: t[4],
                    hp: t[5],
                    ...(t.length >= 7
                        ? {
                              ownerUserId: t[6]!,
                              ownerName: t[7] || '',
                          }
                        : {}),
                }));
                this.emitFieldEvent({
                    type: 'monsters.sync',
                    mapId,
                    monsters,
                });
            }
        }
    }
}
