import { BOSS_HOME_ID } from '../../../Project/assets/scripts/core/BossHome';
import { delivered, receivedHit, hitTuple, involves } from './CombatResults';
import { clearDuel } from './PkSync';
import { SPAWN_RETRY_MS } from '../../../Project/assets/scripts/core/BossSpawn';
import {DropIndex} from './DropIndex';
import {
    Battle,
    clamp,
    Point
} from '../../../Project/assets/scripts/core/Battle';
import {
    HealthRecovery
} from '../../../Project/assets/scripts/core/CharacterAttributes';
import type {
    EconomySave
} from '../../../Project/assets/scripts/core/EconomyStore';
import type {
    FieldCombatHitRecord,
    FieldGroundDropSnapshot,
    FieldMonsterSnapshot,
    FieldPlayerSnapshot
} from '../../../Project/assets/scripts/core/FieldPresenceTypes';
import {
    getSpawnRule,
    resolveMonsterRespawnMs,
    tombBossRespawnMs
} from '../../../Project/assets/scripts/core/MapMonsterSpawns';
import {
    canPlayerStandAt,
    HERO_COLLISION_RADIUS,
    resolveNonOverlappingPlayerSpawn,
    segmentFitsGrid
} from '../../../Project/assets/scripts/core/MapTerrain';
import {
    fireDragonCoilObstacles,
    monsterMovementObstacles
} from '../../../Project/assets/scripts/core/MonsterConfig';
import {
    MONSTER_TEMPLATES,
    monsterTemplateForMap,
} from '../../../Project/assets/scripts/core/MonsterTemplates';
import {
    computePkDecay,
    resolvePkNameColor,
    sanitizePkMode,
    sanitizePkPoints
} from '../../../Project/assets/scripts/core/PkRules';
import {
    type BinaryFieldTickData
} from '../../../Project/assets/scripts/core/PresenceBinaryCodec';
import {
    AuthoritativeCombatProfile,
    csprngFloat,
} from '../services/roleValidator';
import { pkRuntimeState } from './pkRuntimeState';
import { disposeMoveBuffer,inputCadence,moveBuffer,pacingWarnings,refillMovement } from './playerPacing';
import { Radar } from './radar';
import { subscribeRoom } from './worldClock';
import { MonsterView,RoomSlots,WorldIndex } from './worldIndex';
import { wsHub } from './wsHub';


import { advanceSwing,beginSwing,canBuffer,cancelSwing,commitPlayerSwing,handleAttack,handleAttackStart,recordSwingInput,resolveSwing } from './fieldCombat';
import { flushPkPoints,handlePickupGroundDrop,handlePlayerDeath,persistVictimDefeat,spawnGroundDrops } from './fieldDefeat';
import { applySkillTogglesToStats,AttackTiming,DEFAULT_HERO_MOVE_SPEED,extractSkillToggles,FieldMapMeta,inFieldEnterAoi,inFieldMonsterAoi,MONSTER_REGEN_SYNC_INTERVAL_MS,originalData,PEER_HP_REGEN_DELTA_RATIO,PEER_HP_REGEN_SETTLE_MS,PEER_HP_REGEN_SYNC_INTERVAL_MS,roundCoord2,sanitizeCoord,sanitizeFacing,sanitizeNickname,SELF_HP_REGEN_SYNC_MS,SERVER_MOVE_COLLISION_TOLERANCE,ServerGroundDrop,ServerMonsterState,ServerPlayerState,toGroundDropSnapshot,toMonsterSnapshot,toPlayerSnapshot } from './fieldModel';
import { moveMonsterToward,pickMonsterRespawnPoint,respawnMonsterAt,stepMonsterAi,triggerMonsterAttack } from './fieldMonsters';
import { applyRandomScrollTeleport,move,pickAndApplyRandomScrollTeleport,pickRandomScrollDestination } from './fieldMovement';
import { collectChangedMonsters,publishTick } from './fieldSync';
import { aoiCellOf,collectMinimapPlayers,isBossMonster,maybeBroadcastMinimapPlayers,nearbyPlayerIds,reconcileAoiForPlayer,sendPeerEnter,sendPeerLeave,syncMinimapMonsters } from './fieldVisibility';

export class FieldRoom {
    private readonly slots=new RoomSlots();
    readonly players = new Map<number, ServerPlayerState>();
    // A gateway pong cannot establish that this particular room is still advancing.
    private readonly confirmations = new Map<number, { player: ServerPlayerState; ts?: number }>();
    readonly awaitingRoomStep = new Set<ServerPlayerState>();

    confirmOnTick(player: ServerPlayerState, ts?: number): void {
        this.confirmations.set(player.userId, { player, ts });
    }
    readonly playerIndex=new WorldIndex<ServerPlayerState>();
    readonly monsters = new Map<number, ServerMonsterState>();
    private tickTimer:(()=>void)|null=null;
    readonly radar=new Radar();
    readonly monsterIndex=new WorldIndex<ServerMonsterState>();
    largestMonster=1;
    nextSpawn=Infinity;
    activeMonsters=new Set<ServerMonsterState>();
    private nextScan=0;
    private lastTickAt = Date.now();
    lastMonsterSyncAt = 0;
    lastMoveBatchSyncAt = 0;
    private lastPeerHpSyncAt = 0;
    nextPlayerRadarAt = 0;

    pendingPlayerAttackStarts: NonNullable<BinaryFieldTickData['as']> = [];
    pendingPlayerAttacks: NonNullable<BinaryFieldTickData['at']> = [];
    pendingTickHits: FieldCombatHitRecord[] = [];
    pendingMonsterAttacks: Array<{
        monsterId: number;
        targetUserId: number;
        x: number;
        y: number;
        facing: 1 | -1;
    }> = [];
    dropCounter = 0;
    readonly groundDrops = new DropIndex();
    readonly coordLimitX: number;
    readonly coordLimitY: number;
    windupFraction!: number;

    constructor(
        readonly roomKey: string,
        readonly meta: FieldMapMeta,
        readonly isMultiplayer: boolean,
        initialSoloSpawns?: EconomySave['spawns']
    ) {
        this.coordLimitX = meta.config.width / 2;
        this.coordLimitY = meta.config.height / 2;
        this.initializeMonsters(initialSoloSpawns);
        for(const m of this.monsters.values()){
            this.monsterIndex.update(m);
            this.largestMonster=Math.max(m.radius,this.largestMonster);
            if(m.hp<=0)this.nextSpawn=Math.min(this.nextSpawn,Math.max(m.respawnAt,m.spawnRetryAt??0));
        }
    }

    private initializeMonsters(initialSoloSpawns?: EconomySave['spawns']): void {
        const now = Date.now();
        const templateBattle = new Battle(originalData, { ...this.meta.config,
            bossHistory: !this.isMultiplayer && initialSoloSpawns ? {now, spawns:initialSoloSpawns} : undefined,
            monsterSpawnSeed: Math.floor(csprngFloat() * 0x80000000) });
        const { delayTime, reloadTime } = templateBattle.hero.skill;
        this.windupFraction = delayTime / (delayTime + reloadTime);
        for (let i = 1; i < templateBattle.units.length; i++) {
            const u = templateBattle.units[i];
            if (u.kind === 'hero') continue;
            const tpl = monsterTemplateForMap(this.meta.id, u.kind);
            const spawnId =
                u.origin.spawnId || [this.meta.id, u.kind, u.origin.x, u.origin.y].join('|');
            const rule = getSpawnRule(this.meta.id, u.kind, spawnId);
            const delayMs = Number(u.skill?.delayTime) || 300;
            const intervalMs =
                Number(tpl?.attackIntervalMs) || delayMs + (Number(u.skill?.reloadTime) || 700);
            const bulletDmgBps = Number(tpl?.bullet?.dmg) || 10000;
            const soloRespawnMs = Number(rule?.respawn?.delayMs) || 15000;
            const isBoss = (tpl?.category ?? MONSTER_TEMPLATES[u.kind]?.category) === 'boss';
            const respawnMs = this.meta.id === BOSS_HOME_ID
                ? tombBossRespawnMs(u.kind, this.isMultiplayer)
                : resolveMonsterRespawnMs(soloRespawnMs, isBoss, this.isMultiplayer);

            let initialHp = u.hp;
            let initialRespawnAt = u.hp > 0 ? 0 : now;
            let initialDeathPosition: { x: number; y: number } | undefined;

            if (!this.isMultiplayer && initialSoloSpawns && initialSoloSpawns[spawnId]) {
                const saved = initialSoloSpawns[spawnId];
                if (saved.availableAt > now) {
                    initialHp = 0;
                    initialRespawnAt = saved.availableAt;
                    if (saved.deathPosition) {
                        initialDeathPosition = {
                            x: Math.round(saved.deathPosition.x * 1000) / 1000,
                            y: Math.round(saved.deathPosition.y * 1000) / 1000,
                        };
                    } else if (MONSTER_TEMPLATES[u.kind]?.category === 'boss') {
                        const previousCamp = rule?.location ?? u.origin;
                        initialDeathPosition = {
                            x: Math.round(previousCamp.x * 1000) / 1000,
                            y: Math.round(previousCamp.y * 1000) / 1000,
                        };
                    }
                }
            }

            this.monsters.set(u.id, {
                id: u.id,
                spawnId,
                kind: u.kind,
                origin: { x: u.origin.x, y: u.origin.y, spawnId },
                x: u.x,
                y: u.y,
                facing: u.facing < 0 ? -1 : 1,
                state: initialHp > 0 ? 'idle' : 'die',
                hp: initialHp,
                maxHp: u.maxHp,
                radius: u.radius,
                hurtRadius: u.hurtRadius,
                speed: u.speed,
                alert: u.alert,
                chase: u.chase,
                attackRange: u.attackRange
                    ? [u.attackRange[0], u.attackRange[1]]
                    : [u.attrs[3] || 1, u.attrs[3] || 1],
                defenseRange: u.defenseRange
                    ? [u.defenseRange[0], u.defenseRange[1]]
                    : [u.attrs[22] || 0, u.attrs[22] || 0],
                skillRange: (Number(u.skill?.range) || 60) / 100,
                delayMs,
                attackIntervalMs: intervalMs,
                bulletDmgBps,
                respawnMs,
                respawnAt: initialRespawnAt,
                spawnRetryAt: initialHp<=0 && initialRespawnAt<=now ? now+SPAWN_RETRY_MS : undefined,
                lastKillId: '',
                ...(initialDeathPosition ? { deathPosition: initialDeathPosition } : {}),
                targetUserId: 0,
                ownerUserId: 0,
                ownerExpiresAt: 0,
                searchTimerMs: Math.floor(csprngFloat() * 450),
                windupHitAt: 0,
                windupAttack: 0,
                windupTargetUserId: 0,
                nextAttackAt: 0,
                moveReadyAt: 0,
                ...(tpl?.regenPerSecond
                    ? {
                          regeneration: {
                              rateMilli: tpl.regenPerSecond * 1000,
                              clock: new HealthRecovery(),
                          },
                      }
                    : {}),
                dirty: false,
                regenDirty: false,
                lastHpSyncAt: 0,
                lastSyncedX: roundCoord2(u.x),
                lastSyncedY: roundCoord2(u.y),
                lastSyncedFacing: u.facing < 0 ? -1 : 1,
                lastSyncedState: initialHp > 0 ? 'idle' : 'die',
                lastSyncedHp: initialHp,
                lastSyncedOwnerId: 0,
                lastSyncedOwnerName: '',
                forceSyncOwner: false,
            });
        }
    }

    private ensureRunning(): void {
        if (this.tickTimer || this.players.size === 0) return;
        this.lastTickAt = Date.now();
        this.tickTimer = subscribeRoom(()=>this.tick());
    }

    private stopIfEmpty(): void {
        if (this.players.size > 0) return;
        this.pendingPlayerAttackStarts.length = 0;
        this.pendingPlayerAttacks.length = 0;
        this.pendingTickHits.length = 0;
        this.pendingMonsterAttacks.length = 0;
        if (!this.tickTimer) return;
        this.tickTimer();
        this.tickTimer = null;
    }

    resolveValidMonsterOwner(m: ServerMonsterState, now: number): ServerPlayerState | null {
        if (m.hp <= 0 || m.ownerUserId <= 0 || now > m.ownerExpiresAt) return null;
        const owner = this.players.get(m.ownerUserId);
        if (!owner || owner.dead || owner.hp <= 0) return null;
        return owner;
    }

    clearMonsterOwnershipForUser(userId: number): void {
        if (userId <= 0) return;
        for (const m of this.monsters.values()) {
            if (m.ownerUserId === userId) {
                m.ownerUserId = 0;
                m.ownerExpiresAt = 0;
                if (m.hp > 0) {
                    m.forceSyncOwner = true;
                    m.dirty = true;
                }
            }
        }
    }

    snapshotMonster(m: ServerMonsterState, now: number): FieldMonsterSnapshot {
        return toMonsterSnapshot(m, now, this.resolveValidMonsterOwner(m, now));
    }

    private fastForwardRespawns(now: number): void {
        this.nextSpawn = Infinity;
        const due: ServerMonsterState[] = [];
        for (const m of this.monsters.values()) {
            if (m.hp > 0) continue;
            const readyAt = Math.max(m.respawnAt, m.spawnRetryAt ?? 0);
            if (!m.pendingSettlement && now >= readyAt) due.push(m);
            else this.nextSpawn = Math.min(this.nextSpawn, readyAt);
        }
        if (due.length > 1) due.sort((left,right) => Number(this.isBossMonster(right.id)) - Number(this.isBossMonster(left.id)));
        for (const m of due) {
            const pos = this.pickMonsterRespawnPoint(m, now);
            if (pos) this.respawnMonsterAt(m, pos, now);
            else {
                m.spawnRetryAt = now + SPAWN_RETRY_MS;
                this.nextSpawn = Math.min(this.nextSpawn, m.spawnRetryAt);
            }
        }
    }

    clearAttack(from: Point, to: Point): boolean {
        const { collisionGrid, obstacles } = this.meta.config;
        if (collisionGrid && !segmentFitsGrid(collisionGrid, from, to)) return false;
        if (!obstacles?.length) return true;
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const lenSq = dx * dx + dy * dy || 1;
        return obstacles.every(ob => {
            const x = ob.x - from.x;
            const y = ob.y - from.y;
            const t = clamp((x * dx + y * dy) / lenSq, 0, 1);
            return (x - dx * t) ** 2 + (y - dy * t) ** 2 >= ob.radius ** 2;
        });
    }

    otherPlayerBodies(
        excludeUserId?: number,
        near?: { x: number; y: number; maxDist: number }
    ): Array<{ id: number; x: number; y: number; radius: number }> {
        const bodies: Array<{ id: number; x: number; y: number; radius: number }> = [];
        const maxDistSq = near ? near.maxDist * near.maxDist : 0;
        for (const p of (near ? this.playerIndex.near(near.x,near.y,near.maxDist) : this.players.values())) {
            const uid=p.userId;
            if (uid !== excludeUserId && !p.dead && p.hp > 0) {
                if (near) {
                    const dx = p.x - near.x;
                    const dy = p.y - near.y;
                    if (dx * dx + dy * dy > maxDistSq) continue;
                }
                bodies.push({ id: uid, x: p.x, y: p.y, radius: HERO_COLLISION_RADIUS });
            }
        }
        return bodies;
    }

    readonly isBossMonster = isBossMonster;
    readonly aoiCellOf = aoiCellOf;
    readonly sendPeerEnter = sendPeerEnter;
    readonly sendPeerLeave = sendPeerLeave;
    readonly reconcileAoiForPlayer = reconcileAoiForPlayer;
    readonly collectMinimapPlayers = collectMinimapPlayers;
    readonly maybeBroadcastMinimapPlayers = maybeBroadcastMinimapPlayers;
    readonly syncMinimapMonsters = syncMinimapMonsters;
    readonly nearbyPlayerIds = nearbyPlayerIds;

    resolveSafeEntryPosition(preferred: Point, excludeUserId?: number, resume = false): {
        x: number;
        y: number;
        adjusted: boolean;
    } {
        const peers = this.otherPlayerBodies(excludeUserId);
        if (resume && canPlayerStandAt(this.meta.config, preferred.x, preferred.y, HERO_COLLISION_RADIUS)) {
            // Recheck current bodies, allowing for sanitizeCoord's millimetre rounding at contact.
            const clears = (body: Point & { radius: number }, tolerance = 0) =>
                Math.hypot(preferred.x - body.x, preferred.y - body.y) + 0.001 >=
                HERO_COLLISION_RADIUS + body.radius - tolerance;
            const clearOfPeers = peers.every(p => clears(p, SERVER_MOVE_COLLISION_TOLERANCE));
            if (clearOfPeers && Array.from(this.monsters.values()).every(m => m.hp <= 0 ||
                monsterMovementObstacles(m, HERO_COLLISION_RADIUS).every(body => clears(body)))) {
                return { ...preferred, adjusted: false };
            }
        }
        const livingMonsterObstacles: Array<{ x: number; y: number; radius: number }> = [];
        for (const m of this.monsters.values()) {
            if (m.hp > 0) {
                livingMonsterObstacles.push({
                    x: m.x,
                    y: m.y,
                    radius: m.radius + 0.35,
                });
                if (m.kind === 'fireDragonGod') {
                    livingMonsterObstacles.push(...fireDragonCoilObstacles(m,HERO_COLLISION_RADIUS));
                }
            }
        }
        const firstTry = resolveNonOverlappingPlayerSpawn(
            this.meta.config,
            preferred,
            peers,
            {
                radius: HERO_COLLISION_RADIUS,
                extraObstacles: livingMonsterObstacles,
            }
        );
        if (canPlayerStandAt(this.meta.config, firstTry.x, firstTry.y, HERO_COLLISION_RADIUS)) {
            return firstTry;
        }
        return resolveNonOverlappingPlayerSpawn(this.meta.config, preferred, peers, {
            radius: HERO_COLLISION_RADIUS,
        });
    }

    enterWithProfile(
        userId: number,
        nickname: string,
        input: any,
        profile: AuthoritativeCombatProfile,
        options?: {
            authoritativeSpawn?: Point | null;
            resume?: boolean;
            allowClientSpawn?: boolean;
            timing?: AttackTiming;
            persistedHp?: { hp: number; dead: boolean } | null;
        }
    ): void {
        const now = Date.now();
        this.fastForwardRespawns(now);

        const existing = this.players.get(userId);
        if (existing) {
            disposeMoveBuffer(existing.moveBuffer);
            this.cancelSwing(existing);
            clearDuel(this,existing);
        }
        const timing = existing ?? options?.timing;
        const defaultSpawn = this.meta.config.heroSpawn ?? { x: 0, y: 0 };
        const authSpawn = options?.authoritativeSpawn;
        const allowClient = options?.allowClientSpawn === true;
        const reqX = existing
            ? existing.x
            : authSpawn && Number.isFinite(authSpawn.x)
            ? sanitizeCoord(authSpawn.x, this.coordLimitX, defaultSpawn.x)
            : allowClient
            ? sanitizeCoord(input?.x, this.coordLimitX, defaultSpawn.x)
            : defaultSpawn.x;
        const reqY = existing
            ? existing.y
            : authSpawn && Number.isFinite(authSpawn.y)
            ? sanitizeCoord(authSpawn.y, this.coordLimitY, defaultSpawn.y)
            : allowClient
            ? sanitizeCoord(input?.y, this.coordLimitY, defaultSpawn.y)
            : defaultSpawn.y;
        const resume = existing ? !existing.dead && existing.hp > 0 :
            options?.resume === true && !!authSpawn;
        const spawned = this.resolveSafeEntryPosition({ x: reqX, y: reqY }, userId, resume);

        const skillToggles = {
            ...(existing?.skillToggles || {}),
            ...(extractSkillToggles(input) || {}),
        };
        const stats = applySkillTogglesToStats(profile.stats, skillToggles);
        const moveSpeed = profile.moveSpeed || DEFAULT_HERO_MOVE_SPEED;

        // Prevent re-sending field.enter or leave->enter to cheat-heal or cheat-revive!
        const carryState = existing ?? options?.persistedHp ?? null;
        const isDead = carryState ? carryState.dead || carryState.hp <= 0 : false;
        const nextHp = isDead
            ? 0
            : carryState
            ? Math.max(1, Math.min(stats.maxHp, carryState.hp))
            : stats.maxHp;

        const initialPk = existing
            ? {
                  pkPoints: sanitizePkPoints(existing.pkPoints),
                  persistedPkPoints: sanitizePkPoints(existing.persistedPkPoints),
                  lastPkDecayAt: existing.lastPkDecayAt,
              }
            : pkRuntimeState.resolveOnEnter(userId, profile.pkPoints, now);
        const initialGrayUntil = existing
            ? existing.grayUntilMs
            : pkRuntimeState.getActiveGrayUntil(userId, now);

        const state: ServerPlayerState = {
            joinId: Number.isSafeInteger(input?.joinId) && input.joinId > 0 ? input.joinId : undefined,
            slot:existing?.slot??this.slots.allocate(),
            userId,
            nickname: sanitizeNickname(nickname, userId),
            level: profile.level,
            x: sanitizeCoord(spawned.x, this.coordLimitX, defaultSpawn.x),
            y: sanitizeCoord(spawned.y, this.coordLimitY, defaultSpawn.y),
            facing: sanitizeFacing(input?.facing, existing?.facing ?? 1),
            moving: isDead ? false : Boolean(input?.moving),
            outfitId: profile.outfitId,
            weaponId: profile.weaponId,
            hp: nextHp,
            maxHp: stats.maxHp,
            dead: isDead,
            pkMode: this.isMultiplayer
                ? sanitizePkMode(input?.pkMode, existing?.pkMode ?? 'peace')
                : 'peace',
            seq: (existing?.seq ?? 0) + 1,
            lastMoveBroadcastAt: now,
            lastMoveCheckAt: now,
            moveSpeed,
            moveAllowance: 0,
            moveBuffer: moveBuffer(),
            warnings: existing?.warnings ?? pacingWarnings(),
            pendingMoveBroadcast: false,
            aoiCellKey: this.aoiCellOf(
                sanitizeCoord(spawned.x, this.coordLimitX, defaultSpawn.x),
                sanitizeCoord(spawned.y, this.coordLimitY, defaultSpawn.y)
            ),
            visiblePeers: new Set<number>(),
            visibleMonsters: new Set<number>(),
            monsterView: new MonsterView(),
            delayedHealth: new Set<number>(),
            delayedMonsters: new Set<number>(),
            knownProfilePeers: new Set<number>(),
            lastMinimapSyncAt: 0,
            paralyzedUntil: isDead ? 0 : timing?.paralyzedUntil,
            nextStartAt: timing?.nextStartAt ?? 0,
            nextHitAt: timing?.nextHitAt ?? 0,
            pairedAttacks: timing?.pairedAttacks ?? false,
            swings: [],
            awaitingRelease: null,
            attackCadence: inputCadence(),
            swingTimer: null,
            pendingMonsterSwing: null,
            skillCooldownUntil: timing?.skillCooldownUntil ?? { kaitian: 0, zhuri: 0, liehuo: 0 },
            skillToggles,
            stats,
            recovery: existing?.recovery ?? new HealthRecovery(),
            lastSelfHpSyncHp: nextHp,
            lastSelfHpSyncAt: now,
            lastPeerHpBroadcastHp: nextHp,
            lastPeerHpBroadcastAt: now,
            pkPoints: initialPk.pkPoints,
            grayUntilMs: initialGrayUntil,
            lastPkDecayAt: initialPk.lastPkDecayAt,
            pausedPkElapsedMs: this.isMultiplayer
                ? undefined
                : existing?.pausedPkElapsedMs ?? Math.max(0, now - initialPk.lastPkDecayAt),
            persistedPkPoints: initialPk.persistedPkPoints,
            pkEpoch: existing?.pkEpoch ?? 0,
        };

        this.playerIndex.remove(this.players.get(userId));
        this.players.set(userId, state);
        this.playerIndex.update(state);
        this.ensureRunning();

        const otherPlayers: FieldPlayerSnapshot[] = [];
        const visibleNotifyIds: number[] = [];
        if (this.isMultiplayer) {
            for (const [otherId, other] of this.players.entries()) {
                if (otherId === userId) continue;
                if (inFieldEnterAoi(state.x, state.y, other.x, other.y)) {
                    state.visiblePeers.add(otherId);
                    state.knownProfilePeers.add(otherId);
                    otherPlayers.push(toPlayerSnapshot(other));
                    other.visiblePeers.add(userId);
                    other.knownProfilePeers.add(userId);
                    visibleNotifyIds.push(otherId);
                } else {
                    other.knownProfilePeers.delete(userId);
                    if (other.visiblePeers.delete(userId)) {
                        this.sendPeerLeave(otherId, userId);
                    }
                }
            }
        }
        const monsterList: FieldMonsterSnapshot[] = [];
        const far:number[]=[];
        for (const m of this.monsters.values()) {
            if (this.isMultiplayer) state.monsterView.remember(m.id, m.x, m.y);
            if(m.hp<=0 || this.isBossMonster(m.id) || inFieldMonsterAoi(state.x,state.y,m.x,m.y) ||
                m.ownerUserId || (m.paralyzedUntil??0)>now || !wsHub.supportsBinary(userId)) {
                if(m.hp>0&&inFieldMonsterAoi(state.x,state.y,m.x,m.y))state.visibleMonsters.add(m.id);
                monsterList.push(this.snapshotMonster(m,now));
            } else {
                far.push(m.id,Math.round(m.x*100),Math.round(m.y*100),m.hp,m.facing<0?0:1);
            }
        }

        const activeDrops=this.groundDrops.nearby(state,now);

        wsHub.sendToUser(userId, {
            type: 'field.snapshot',
            ...(state.joinId ? { joinId: state.joinId, farCount: far.length / 5 } : {}),
            mapId: this.meta.id,
            mode: this.isMultiplayer ? 'multi' : 'solo',
            self: {
                userId,slot:state.slot,
                paralysisRemainingMs: Math.max(0,(state.paralyzedUntil ?? 0)-now),
                skillCooldownsMs: {
                    kaitian: Math.max(0, state.skillCooldownUntil.kaitian - now),
                    zhuri: Math.max(0, state.skillCooldownUntil.zhuri - now),
                    liehuo: Math.max(0, state.skillCooldownUntil.liehuo - now),
                },
                x: state.x,
                y: state.y,
                hp: state.hp,
                maxHp: state.maxHp,
                dead: state.dead,
                pkMode: state.pkMode,
                pkPoints: state.pkPoints,
                nameColor: resolvePkNameColor(state.pkPoints, state.grayUntilMs, now),
                adjusted:
                    spawned.adjusted ||
                    Math.hypot(state.x - reqX, state.y - reqY) > 0.01,
            },
            players: otherPlayers,
            monsters: monsterList,
            ...(this.isMultiplayer ? { minimapPlayers: this.collectMinimapPlayers(userId) } : {}),
            ...(activeDrops.length > 0 ? { groundDrops: activeDrops } : {}),
        });


        if(far.length)wsHub.sendToUser(userId,{type:'field.summary',mapId:this.meta.id,data:far});
        if (state.joinId) this.confirmOnTick(state);
        if (this.isMultiplayer && visibleNotifyIds.length > 0) {
            wsHub.broadcastToUsers(
                visibleNotifyIds,
                {
                    type: 'field.player.join',
                    mapId: this.meta.id,
                    player: toPlayerSnapshot(state),
                },
                userId
            );
        }
    }

    readonly move = move;
    readonly pickRandomScrollDestination = pickRandomScrollDestination;
    readonly applyRandomScrollTeleport = applyRandomScrollTeleport;
    readonly pickAndApplyRandomScrollTeleport = pickAndApplyRandomScrollTeleport;

    updateAuthoritativeState(
        userId: number,
        profile: AuthoritativeCombatProfile,
        input?: any
    ): void {
        const state = this.players.get(userId);
        if (!state) return;

        const incomingToggles = extractSkillToggles(input);
        if (incomingToggles) {
            state.skillToggles = { ...state.skillToggles, ...incomingToggles };
        }
        if (this.isMultiplayer && input?.pkMode !== undefined) {
            state.pkMode = sanitizePkMode(input.pkMode, state.pkMode);
        }

        const prevMaxHp = state.maxHp;
        const prevLevel = state.level;
        const profileChanged=prevLevel!==profile.level||state.outfitId!==profile.outfitId||state.weaponId!==profile.weaponId;
        state.level = profile.level;
        state.outfitId = profile.outfitId;
        state.weaponId = profile.weaponId;
        refillMovement(state, Date.now());
        state.moveSpeed = profile.moveSpeed || DEFAULT_HERO_MOVE_SPEED;
        state.stats = applySkillTogglesToStats(profile.stats, state.skillToggles);
        state.maxHp = state.stats.maxHp;
        if (!state.dead && state.hp > 0) {
            // Only level-ups grant the added maxHp as heal; equipping/unequipping +maxHp gear must not heal.
            const gain = state.level > prevLevel ? Math.max(0, state.maxHp - prevMaxHp) : 0;
            state.hp = Math.min(state.maxHp, state.hp + gain);
        }

        const now = Date.now();
        state.lastSelfHpSyncHp = state.hp;
        state.lastSelfHpSyncAt = now;
        state.lastPeerHpBroadcastHp = state.hp;
        state.lastPeerHpBroadcastAt = now;

        wsHub.sendToUser(userId, {
            type: 'field.player.hp',
            mapId: this.meta.id,
            userId,
            hp: state.hp,
            maxHp: state.maxHp,
        });
        if (this.isMultiplayer) {
            this.broadcastPlayerUpdate(state,false,false,profileChanged);
        }
    }

    updatePkMode(userId: number, rawMode: unknown): void {
        if (!this.isMultiplayer) return;
        const state = this.players.get(userId);
        if (!state) return;
        const next = sanitizePkMode(rawMode, state.pkMode);
        if (next === state.pkMode) return;
        state.pkMode = next;
        this.broadcastPlayerUpdate(state);
    }

    updateNickname(userId: number, nickname: string): void {
        const state = this.players.get(userId);
        if (!state) return;
        const clean = sanitizeNickname(nickname, userId);
        if (clean === state.nickname) return;
        state.nickname = clean;
        if (this.isMultiplayer) {
            this.broadcastPlayerUpdate(state,false,false,true);
        }
    }

    assertPlayerDead(userId: number): void {
        const state = this.players.get(userId);
        if (!state || (!state.dead && state.hp > 0)) {
            throw new Error('当前角色未阵亡，无需原地复活');
        }
    }

    /** Server-only paid revival after 65-diamond deduction has succeeded in MySQL. */
    verifyAndApplyPaidRevive(userId: number): { x: number; y: number; hp: number; maxHp: number } {
        this.assertPlayerDead(userId);
        const state = this.players.get(userId)!;
        const safe = this.resolveSafeEntryPosition({ x: state.x, y: state.y }, userId);
        state.x = sanitizeCoord(safe.x, this.coordLimitX, state.x);
        state.y = sanitizeCoord(safe.y, this.coordLimitY, state.y);
        state.maxHp = state.stats.maxHp;
        state.hp = state.maxHp;
        state.paralyzedUntil = 0;
        state.dead = false;
        this.reconcileAoiForPlayer(state,true);
        state.moving = false;
        const revivedAt = Date.now();
        clearDuel(this,state);
        state.pendingMoveBroadcast = false;
        state.recovery.reset();
        state.lastMoveCheckAt = revivedAt;
        state.moveAllowance = 0;
        disposeMoveBuffer(state.moveBuffer);
        state.moveBuffer = moveBuffer();
        this.cancelSwing(state);
        state.lastSelfHpSyncHp = state.hp;
        state.lastSelfHpSyncAt = revivedAt;
        state.lastPeerHpBroadcastHp = state.hp;
        state.lastPeerHpBroadcastAt = revivedAt;
        state.seq += 1;

        wsHub.broadcastToUsers(this.nearbyPlayerIds(state.x,state.y,[userId]), {
            type: 'field.player.revive',
            mapId: this.meta.id,
            userId,
            x: state.x,
            y: state.y,
            hp: state.hp,
            maxHp: state.maxHp,
        });

        return {
            x: state.x,
            y: state.y,
            hp: state.hp,
            maxHp: state.maxHp,
        };
    }

    readonly cancelSwing = cancelSwing;
    readonly advanceSwing = advanceSwing;
    readonly recordSwingInput = recordSwingInput;
    readonly canBuffer = canBuffer;
    readonly handleAttackStart = handleAttackStart;
    readonly beginSwing = beginSwing;
    readonly handleAttack = handleAttack;
    readonly resolveSwing = resolveSwing;
    readonly commitPlayerSwing = commitPlayerSwing;

    flushHits(hits:FieldCombatHitRecord[]) {
        if(this.players.size<=4 && !hits.some(delivered)){
            wsHub.broadcastToUsers(this.players.keys(), {type:'field.combat.hit',mapId:this.meta.id,hits});
            return;
        }
        // A lethal event must flush the old HP first, even when the batch contains unrelated targets.
        const recipients=new Map<number,FieldCombatHitRecord[]>();
        for(const hit of hits){
            const target=hit.targetKind==='player'?this.players.get(hit.targetId):this.monsters.get(hit.targetId);
            if(!target)continue;
            const include=[hit.attackerKind==='player'?hit.attackerId:0,hit.targetKind==='player'?hit.targetId:0,hit.ownerUserId||0];
            for(const id of this.nearbyPlayerIds(target.x,target.y,include)){
                if(receivedHit(hit,id))continue;
                let batch=recipients.get(id);
                if(!batch)recipients.set(id,batch=[]);
                batch.push(hit);
            }
        }
        for(const [uid,records] of recipients){
            if(wsHub.supportsBinary(uid)){
                const ht=records.map(hitTuple);
                wsHub.sendTick(uid,{ht},records.some(h=>involves(h,uid))?0:1);
            }else wsHub.sendToUser(uid,{type:'field.combat.hit',mapId:this.meta.id,hits:records});
        }
    }

    readonly handlePlayerDeath = handlePlayerDeath;
    readonly spawnGroundDrops = spawnGroundDrops;
    readonly handlePickupGroundDrop = handlePickupGroundDrop;
    readonly flushPkPoints = flushPkPoints;
    readonly persistVictimDefeat = persistVictimDefeat;

    private tick(): void {
        if (this.players.size === 0) {
            this.stopIfEmpty();
            return;
        }
        const now = Date.now();
        const dtMs = Math.min(150, Math.max(10, now - this.lastTickAt));
        this.lastTickAt = now;

        // 1. Player natural regeneration, gray-name expiration, and PK decay
        for (const p of this.players.values()) {
            let colorDirty = false;
            let pkPointsDirty = false;
            if (p.grayUntilMs > 0 && now >= p.grayUntilMs) {
                const prevColor = resolvePkNameColor(p.pkPoints, p.grayUntilMs, p.grayUntilMs - 1);
                p.grayUntilMs = 0;
                pkRuntimeState.clearGray(p.userId);
                const nextColor = resolvePkNameColor(p.pkPoints, 0, now);
                if (nextColor !== prevColor) colorDirty = true;
            }
            if (this.isMultiplayer && p.pkPoints > 0) {
                const prevColor = resolvePkNameColor(p.pkPoints, p.grayUntilMs, now);
                const decayed = computePkDecay(p.pkPoints, p.lastPkDecayAt, now);
                if (decayed.decayed > 0) {
                    p.pkPoints = decayed.pkPoints;
                    p.lastPkDecayAt = decayed.lastDecayAt;
                    pkPointsDirty = true;
                    const nextColor = resolvePkNameColor(p.pkPoints, p.grayUntilMs, now);
                    if (nextColor !== prevColor) colorDirty = true;
                    if (
                        nextColor !== prevColor ||
                        p.pkPoints === 0 ||
                        p.persistedPkPoints - p.pkPoints >= 10
                    ) {
                        this.flushPkPoints(p);
                    }
                }
            }
            if (colorDirty) {
                this.broadcastPlayerUpdate(p, true);
            } else if (pkPointsDirty) {
                this.broadcastPlayerUpdate(p, true, true);
            }
            if (p.dead || p.hp <= 0 || p.hp >= p.maxHp || p.stats.hpRegenMilli <= 0) continue;
            p.hp = p.recovery.update(p.hp, p.maxHp, p.stats.hpRegenMilli, dtMs);
        }

        const expiredDropIds=this.groundDrops.expire(now);
        if(expiredDropIds?.length)wsHub.broadcastToUsers(this.players.keys(), {
            type:'field.drops.remove',mapId:this.meta.id,dropIds:expiredDropIds
        });

        if (
            this.isMultiplayer &&
            this.players.size > 1 &&
            now - this.lastPeerHpSyncAt >= PEER_HP_REGEN_SYNC_INTERVAL_MS
        ) {
            this.lastPeerHpSyncAt = now;
            const peerBatch: Array<{ userId: number; hp: number; maxHp: number }> = [];
            for (const p of this.players.values()) {
                if (p.dead || p.hp <= 0 || p.hp === p.lastPeerHpBroadcastHp) continue;
                const delta = Math.abs(p.hp - p.lastPeerHpBroadcastHp);
                const threshold = Math.max(2, Math.ceil(p.maxHp * PEER_HP_REGEN_DELTA_RATIO));
                const reachedFull = p.hp >= p.maxHp;
                const settledDue = now - p.lastPeerHpBroadcastAt >= PEER_HP_REGEN_SETTLE_MS;
                if (reachedFull || delta >= threshold || settledDue) {
                    p.lastPeerHpBroadcastHp = p.hp;
                    p.lastPeerHpBroadcastAt = now;
                    p.lastSelfHpSyncHp = p.hp;
                    p.lastSelfHpSyncAt = now;
                    peerBatch.push({ userId: p.userId, hp: p.hp, maxHp: p.maxHp });
                }
            }
            for(const viewer of this.players.values()){
                if(!peerBatch.length&&!viewer.delayedHealth.size)continue;
                const players=peerBatch.filter(p=>p.userId===viewer.userId||viewer.visiblePeers.has(p.userId));
                for(const id of viewer.delayedHealth){
                    const target=this.players.get(id);
                    if(!target||target.dead||!viewer.visiblePeers.has(id)||players.some(p=>p.userId===id))continue;
                    players.push({userId:id,hp:target.hp,maxHp:target.maxHp});
                }
                viewer.delayedHealth.clear();
                if(players.length) wsHub.sendToUser(viewer.userId,{type:'field.players.hp',mapId:this.meta.id,players});
            }
        }

        for (const p of this.players.values()) {
            if (p.dead || p.hp <= 0 || p.hp === p.lastSelfHpSyncHp) continue;
            if (p.hp >= p.maxHp || now - p.lastSelfHpSyncAt >= SELF_HP_REGEN_SYNC_MS) {
                p.lastSelfHpSyncHp = p.hp;
                p.lastSelfHpSyncAt = now;
                if (!this.isMultiplayer || this.players.size <= 1) {
                    p.lastPeerHpBroadcastHp = p.hp;
                    p.lastPeerHpBroadcastAt = now;
                }
                wsHub.sendToUser(p.userId, {
                    type: 'field.player.hp',
                    mapId: this.meta.id,
                    userId: p.userId,
                    hp: p.hp,
                    maxHp: p.maxHp,
                });
            }
        }

        // Idle enemies only search at their authored 500 ms cadence. Active enemies still step at 20 Hz.
        const scan=this.monsters.size<=32 || now>=this.nextScan || now>=this.nextSpawn;
        if(scan){
            this.nextScan=now+500;
            this.fastForwardRespawns(now);
        }
        for (const m of (scan?this.monsters.values():this.activeMonsters)) {
            if(this.monsters.size>32&&scan&&!this.activeMonsters.has(m))m.searchTimerMs=500-dtMs;
            if (m.hp <= 0) {
                this.activeMonsters.delete(m);
                continue;
            }

            if (m.ownerUserId > 0 && !this.resolveValidMonsterOwner(m, now)) {
                m.ownerUserId = 0;
                m.ownerExpiresAt = 0;
                m.forceSyncOwner = true;
                m.dirty = true;
            }

            if (m.regeneration && m.hp < m.maxHp) {
                const prev = m.hp;
                m.hp = m.regeneration.clock.update(m.hp, m.maxHp, m.regeneration.rateMilli, dtMs);
                if (m.hp !== prev) {
                    if (m.hp >= m.maxHp || now - m.lastHpSyncAt >= MONSTER_REGEN_SYNC_INTERVAL_MS) {
                        m.dirty = true;
                    } else {
                        m.regenDirty = true;
                    }
                }
            } else if (m.regenDirty && now - m.lastHpSyncAt >= MONSTER_REGEN_SYNC_INTERVAL_MS) {
                m.dirty = true;
            }

            this.stepMonsterAi(m, dtMs, now);
            if(m.targetUserId||m.windupHitAt||m.ownerUserId||m.state!=='idle'||m.hp<m.maxHp||m.regenDirty)
                this.activeMonsters.add(m);
            else this.activeMonsters.delete(m);
        }

        this.publishTick(now);
        // A release may have arrived in the same network burst as the start. It must
        // not deal damage on the socket callback alone while the world is stalled.
        if (this.awaitingRoomStep.size) {
            const waiting = Array.from(this.awaitingRoomStep);
            this.awaitingRoomStep.clear();
            for (const player of waiting) {
                if (this.players.get(player.userId) === player && player.swings[0]?.release) {
                    this.advanceSwing(player, now);
                }
            }
        }
        for (const [uid, { player, ts }] of this.confirmations) {
            if (this.players.get(uid) === player) {
                // Never overtake a buffered strike or a hit waiting for the next batch.
                if (ts !== undefined && (player.swings.some(s => s.release && s.expiresAt >= now) ||
                    this.pendingTickHits.some(h => h.attackerKind === 'player' && h.attackerId === uid))) continue;
                // Exercise the same ordered binary stream that carries combat hits before admission.
                if (ts === undefined) wsHub.sendToUser(uid, {
                    type: 'field.player.hp', mapId: this.meta.id, userId: uid, hp: player.hp, maxHp: player.maxHp,
                });
                wsHub.sendToUser(uid, {
                    type: ts === undefined ? 'field.ready' : 'field.pong',
                    joinId: player.joinId, mapId: this.meta.id, ...(ts === undefined ? {} : { ts }),
                });
            }
            this.confirmations.delete(uid);
        }
    }

    readonly publishTick = publishTick;
    readonly collectChangedMonsters = collectChangedMonsters;

    readonly stepMonsterAi = stepMonsterAi;
    readonly triggerMonsterAttack = triggerMonsterAttack;
    readonly moveMonsterToward = moveMonsterToward;
    readonly pickMonsterRespawnPoint = pickMonsterRespawnPoint;
    readonly respawnMonsterAt = respawnMonsterAt;

    leave(userId: number): boolean {
        this.confirmations.delete(userId);
        const leaving = this.players.get(userId);
        if (!leaving) return false;
        clearDuel(this,leaving);
        disposeMoveBuffer(leaving.moveBuffer);
        this.cancelSwing(leaving);
        pkRuntimeState.rememberOnLeave(
            leaving.userId,
            leaving.pkPoints,
            leaving.persistedPkPoints,
            leaving.lastPkDecayAt,
            Date.now(),
            leaving.pausedPkElapsedMs
        );
        this.flushPkPoints(leaving);
        this.playerIndex.remove(this.players.get(userId));
        this.slots.release(this.players.get(userId)?.slot);
        this.players.delete(userId);
        this.clearMonsterOwnershipForUser(userId);
        for (const m of this.monsters.values()) {
            if (m.targetUserId === userId) {
                m.targetUserId = 0;
            }
        }
        if (this.players.size > 0) {
            if (this.isMultiplayer) {
                const notifyIds: number[] = [];
                for (const [otherId, other] of this.players.entries()) {
                    other.knownProfilePeers.delete(userId);
                    if (other.visiblePeers.delete(userId)) {
                        notifyIds.push(otherId);
                    }
                }
                if (notifyIds.length > 0) {
                    wsHub.broadcastToUsers(
                        notifyIds,
                        {
                            type: 'field.player.leave',
                            mapId: this.meta.id,
                            userId,
                        },
                        userId
                    );
                }
            }
        } else {
            this.stopIfEmpty();
        }
        return true;
    }

    broadcastPlayerUpdate(state: ServerPlayerState, includeSelf = false, selfOnly = false, profileChanged = false): void {
        const now = Date.now();
        const payload = {
            type: 'field.player.update',
            mapId: this.meta.id,
            userId: state.userId,
            nickname: state.nickname,
            level: state.level,
            outfitId: state.outfitId,
            weaponId: state.weaponId,
            hp: state.hp,
            maxHp: state.maxHp,
            dead: state.dead,
            pkMode: state.pkMode,
            pkPoints: state.pkPoints,
            nameColor: resolvePkNameColor(state.pkPoints, state.grayUntilMs, now),
        };
        if (includeSelf || selfOnly) {
            wsHub.sendToUser(state.userId, payload);
        }
        if (selfOnly || !this.isMultiplayer) return;
        const notifyIds: number[] = [];
        for (const [otherId, other] of this.players.entries()) {
            if (otherId === state.userId) continue;
            if (other.visiblePeers.has(state.userId)) {
                notifyIds.push(otherId);
            } else {
                other.knownProfilePeers.delete(state.userId);
            }
        }
        if (notifyIds.length === 0) return;
        // Existing viewers have the profile from snapshot, join or last appearance change.
        // Inactive viewers were invalidated above and receive a full join when they return.
        const update=profileChanged?payload:{
            type:payload.type,mapId:payload.mapId,userId:state.userId,hp:state.hp,maxHp:state.maxHp,
            dead:state.dead,pkMode:state.pkMode,pkPoints:state.pkPoints,nameColor:payload.nameColor
        };
        wsHub.broadcastToUsers(notifyIds,update,state.userId);
    }

    destroy(): void {
        if (this.tickTimer) {
            this.tickTimer();
            this.tickTimer = null;
        }
        for (const player of this.players.values()) {
            disposeMoveBuffer(player.moveBuffer);
            this.cancelSwing(player);
        }
        this.playerIndex.clear();
        this.slots.reset();
        this.players.clear();
    }
}
