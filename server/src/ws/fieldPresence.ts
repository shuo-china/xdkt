import { BOSS_HOME_ID } from '../../../Project/assets/scripts/core/BossHome';
import { focusOpponent } from './PkSync';
import {
    Point
} from '../../../Project/assets/scripts/core/Battle';
import type {
    EconomySave
} from '../../../Project/assets/scripts/core/EconomyStore';
import { PARALYSIS_TRAVEL_MESSAGE } from '../../../Project/assets/scripts/core/ParalysisRing';
import { pendingSoloRespawn } from '../services/monsterRewardJournal';
import {
    loadAuthoritativeRoleProfile
} from '../services/roleService';
import {
    AuthoritativeCombatProfile
} from '../services/roleValidator';
import { wsHub } from './wsHub';


import { AttackTiming,extractSkillToggles,fieldMaps,RECENT_HP_TTL_MS } from './fieldModel';
import { FieldRoom } from './fieldRoom';
export { MONSTER_EXP_OWNER_DELAY_MS } from './fieldModel';

class FieldPresenceManager {
    private readonly rooms = new Map<string, FieldRoom>();
    private readonly userRoomKey = new Map<number, string>();
    private readonly enterTickets = new Map<number, number>();
    private readonly recentFieldState = new Map<number, {
        hp: number | null; dead: boolean; at: number; timing: AttackTiming;
        roomKey: string; x: number; y: number;
    }>();

    clearPlayerHpCache(userId: number): void {
        const cached = this.recentFieldState.get(userId);
        if (cached) cached.hp = null;
    }

    assertCanReturnToTown(userId: number): void {
        const roomKey = this.userRoomKey.get(userId);
        const player = roomKey ? this.rooms.get(roomKey)?.players.get(userId) : undefined;
        if (player && (player.dead || player.hp <= 0)) return;
        const until = player ? player.paralyzedUntil : this.recentFieldState.get(userId)?.timing.paralyzedUntil;
        if ((until ?? 0) > Date.now()) throw new Error(PARALYSIS_TRAVEL_MESSAGE.town);
    }

    get count(): number {
        return this.userRoomKey.size;
    }

    /** Read-only room lookup for local chat: both multiplayer and solo field rooms form a local chat room. */
    roomOf(userId: number): { roomId: string; mapId: string; memberIds: number[] } | null {
        const roomKey = this.userRoomKey.get(userId);
        if (!roomKey) return null;
        const room = this.rooms.get(roomKey);
        if (!room || !room.players.has(userId)) return null;
        return {
            roomId: room.isMultiplayer ? `field:${room.meta.id}` : roomKey,
            mapId: room.meta.id,
            memberIds: [...room.players.keys()],
        };
    }

    private getOrCreateRoom(
        roomKey: string,
        cleanMapId: string,
        isMultiplayer: boolean,
        initialSoloSpawns?: EconomySave['spawns']
    ): FieldRoom | null {
        const meta = fieldMaps.get(cleanMapId);
        if (!meta) return null;
        let room = this.rooms.get(roomKey);
        if (!room) {
            room = new FieldRoom(roomKey, meta, isMultiplayer, initialSoloSpawns);
            this.rooms.set(roomKey, room);
        }
        return room;
    }

    async enter(
        userId: number,
        nickname: string,
        input: any,
        isStillValid?: () => boolean
    ): Promise<boolean> {
        const unavailable = () => {
            this.leave(userId);
            if (input?.joinId) wsHub.sendToUser(userId, { type: 'field.unavailable', joinId: input.joinId });
            return false;
        };
        const rawMapId = typeof input?.mapId === 'string' ? input.mapId.trim() : '';
        const cleanMapId = rawMapId.startsWith('multi:') ? rawMapId.slice(6) : rawMapId;
        if (!fieldMaps.has(cleanMapId)) {
            return unavailable();
        }

        const ticket = (this.enterTickets.get(userId) ?? 0) + 1;
        this.enterTickets.set(userId, ticket);

        const authRole = await loadAuthoritativeRoleProfile(userId, extractSkillToggles(input));
        if (this.enterTickets.get(userId) !== ticket || (isStillValid && !isStillValid())) {
            return false;
        }
        if (!authRole) {
            return unavailable();
        }

        // Prevent entering a field room while pendingDefeat is unresolved
        if (authRole.profile.pendingDefeat) {
            this.leave(userId);
            wsHub.sendToUser(userId, {
                type: 'error',
                code: 'PENDING_DEFEAT',
                joinId: input?.joinId,
                message: '角色已阵亡，请先回盟重土城整备',
            });
            return false;
        }

        const authCleanMapId = authRole.mapId.startsWith('multi:')
            ? authRole.mapId.slice(6)
            : authRole.mapId;
        const enforceStrictMap =
            cleanMapId === BOSS_HOME_ID || authCleanMapId === BOSS_HOME_ID ||
            process.env.STRICT_FIELD_ENTRY === 'true' ||
            (process.env.NODE_ENV === 'production' && process.env.STRICT_FIELD_ENTRY !== 'false');
        // Determine solo vs multi room
        const isMultiplayer =
            input?.mode === 'solo'
                ? false
                : input?.mode === 'multi' ||
                  rawMapId.startsWith('multi:') ||
                  (input?.mode === undefined && authRole.mapId === `multi:${cleanMapId}`);

        if (enforceStrictMap && (authCleanMapId !== cleanMapId || isMultiplayer!==authRole.mapId.startsWith('multi:'))) {
            this.leave(userId);
            wsHub.sendToUser(userId, {
                type: 'error',
                code: 'MAP_ACCESS_DENIED',
                joinId: input?.joinId,
                message: '请通过合法传送入口进入该地图',
            });
            return false;
        }

        const roomKey = isMultiplayer ? `multi:${cleanMapId}` : `solo:${userId}:${cleanMapId}`;
        const prevRoomKey = this.userRoomKey.get(userId);
        if (prevRoomKey && prevRoomKey !== roomKey) {
            this.leaveCurrentRoom(userId, prevRoomKey);
        }

        const room = this.getOrCreateRoom(
            roomKey,
            cleanMapId,
            isMultiplayer,
            isMultiplayer ? undefined : pendingSoloRespawn(userId, cleanMapId, authRole.profile.spawns)
        );
        if (!room) {
            return unavailable();
        }

        let cached = this.recentFieldState.get(userId);
        if (cached && Date.now() - cached.at >= RECENT_HP_TTL_MS) {
            this.recentFieldState.delete(userId);
            cached = undefined;
        }
        const useAuthSpawn =
            authCleanMapId === cleanMapId &&
            Number.isFinite(authRole.posX) &&
            Number.isFinite(authRole.posY);
        // Check the server checkpoint at positionWriter's precision. A teleport or
        // a room change must still go through normal arrival placement.
        const resumePosition = useAuthSpawn && cached?.roomKey === roomKey &&
            cached.hp !== null && cached.hp > 0 && !cached.dead &&
            authRole.mapId === (isMultiplayer ? roomKey : cleanMapId) &&
            Math.round(cached.x * 100) === Math.round(authRole.posX * 100) &&
            Math.round(cached.y * 100) === Math.round(authRole.posY * 100)
            ? { x: cached.x, y: cached.y } : null;

        this.userRoomKey.set(userId, roomKey);
        room.enterWithProfile(userId, nickname, input, authRole.profile, {
            authoritativeSpawn: resumePosition ?? (useAuthSpawn ? { x: authRole.posX, y: authRole.posY } : null),
            resume: !!resumePosition,
            allowClientSpawn: !enforceStrictMap && authCleanMapId !== cleanMapId,
            persistedHp: cached && cached.hp !== null ? { hp: cached.hp, dead: cached.dead } : null,
            timing: cached?.timing,
        });
        return true;
    }

    focus(userId: number, targetId: unknown): void {
        const key = this.userRoomKey.get(userId);
        const room = key && this.rooms.get(key);
        if (room) focusOpponent(room, userId, targetId);
    }

    move(userId: number, input: any): void {
        const roomKey = this.userRoomKey.get(userId);
        if (!roomKey) return;
        this.rooms.get(roomKey)?.move(userId, input);
    }

    getAuthoritativePosition(userId: number, expectedMapId?: string): Point | null {
        const roomKey = this.userRoomKey.get(userId);
        if (!roomKey) return null;
        const room = this.rooms.get(roomKey);
        const state = room?.players.get(userId);
        if (!room || !state) return null;
        if (expectedMapId) {
            const cleanExpected = expectedMapId.startsWith('multi:')
                ? expectedMapId.slice(6)
                : expectedMapId;
            if (room.meta.id !== cleanExpected) return null;
        }
        return { x: state.x, y: state.y };
    }

    pickRandomScrollDestination(userId: number): Point {
        const roomKey = this.userRoomKey.get(userId);
        const room = roomKey ? this.rooms.get(roomKey) : undefined;
        if (!room) {
            throw new Error('当前不在野外战斗地图，无法使用随机卷轴');
        }
        return room.pickRandomScrollDestination(userId);
    }

    applyRandomScrollTeleport(userId: number, destination: Point): Point {
        const roomKey = this.userRoomKey.get(userId);
        const room = roomKey ? this.rooms.get(roomKey) : undefined;
        if (!room) return destination;
        return room.applyRandomScrollTeleport(userId, destination);
    }

    pickAndApplyRandomScrollTeleport(userId: number): Point {
        const destination = this.pickRandomScrollDestination(userId);
        return this.applyRandomScrollTeleport(userId, destination);
    }

    async updateState(userId: number, input: any): Promise<void> {
        if (!this.userRoomKey.has(userId)) return;
        const authRole = await loadAuthoritativeRoleProfile(userId, extractSkillToggles(input));
        if (!authRole) return;
        const latestRoomKey = this.userRoomKey.get(userId);
        const latestRoom = latestRoomKey ? this.rooms.get(latestRoomKey) : undefined;
        if (!latestRoom) return;
        latestRoom.updateAuthoritativeState(userId, authRole.profile, input);
    }

    refreshAuthoritativeProfile(userId: number, profile: AuthoritativeCombatProfile): void {
        const roomKey = this.userRoomKey.get(userId);
        const room = roomKey ? this.rooms.get(roomKey) : undefined;
        if (!room) return;
        room.updateAuthoritativeState(userId, profile);
    }

    updatePkMode(userId: number, pkMode: unknown): void {
        const roomKey = this.userRoomKey.get(userId);
        if (!roomKey) return;
        this.rooms.get(roomKey)?.updatePkMode(userId, pkMode);
    }

    updateNickname(userId: number, nickname: string): void {
        const roomKey = this.userRoomKey.get(userId);
        if (!roomKey) return;
        this.rooms.get(roomKey)?.updateNickname(userId, nickname);
    }

    private combatRoom(userId: number, joinId?: number): FieldRoom | undefined {
        const roomKey = this.userRoomKey.get(userId);
        const room = roomKey ? this.rooms.get(roomKey) : undefined;
        const player = room?.players.get(userId);
        if (player && player.joinId === joinId) return room;
        if (joinId) wsHub.sendToUser(userId, { type: 'field.unavailable', joinId });
        return undefined;
    }

    probe(userId: number, joinId: number, ts: number): void {
        if (!Number.isSafeInteger(joinId) || joinId <= 0 || !Number.isSafeInteger(ts)) return;
        const room = this.combatRoom(userId, joinId);
        const player = room?.players.get(userId);
        if (room && player) room.confirmOnTick(player, ts);
    }

    attackStart(userId: number, input: any): void {
        if (input?.checkOnly === true) return this.probe(userId, input.joinId, input.ts);
        this.combatRoom(userId, input?.joinId)?.handleAttackStart(userId, input);
    }

    attack(userId: number, input: any): void {
        if (input?.checkOnly === true) return this.probe(userId, input.joinId, input.ts);
        this.combatRoom(userId, input?.joinId)?.handleAttack(userId, input);
    }

    pickupGroundDrop(userId: number, dropId: unknown): void {
        const roomKey = this.userRoomKey.get(userId);
        if (!roomKey) return;
        this.rooms.get(roomKey)?.handlePickupGroundDrop(userId, dropId);
    }

    assertPlayerDead(userId: number): void {
        const roomKey = this.userRoomKey.get(userId);
        const room = roomKey ? this.rooms.get(roomKey) : undefined;
        if (!room) {
            throw new Error('当前不在野外战斗地图，无法原地复活');
        }
        room.assertPlayerDead(userId);
    }

    verifyAndApplyPaidRevive(
        userId: number,
        fallback?: { x: number; y: number; maxHp: number }
    ): { x: number; y: number; hp: number; maxHp: number } {
        this.clearPlayerHpCache(userId);
        const roomKey = this.userRoomKey.get(userId);
        const room = roomKey ? this.rooms.get(roomKey) : undefined;
        if (!room || !room.players.has(userId)) {
            if (fallback) {
                return {
                    x: fallback.x,
                    y: fallback.y,
                    hp: Math.max(1, fallback.maxHp),
                    maxHp: Math.max(1, fallback.maxHp),
                };
            }
            throw new Error('当前不在野外战斗地图，无法原地复活');
        }
        return room.verifyAndApplyPaidRevive(userId);
    }

    private pruneExpiredHpCache(now: number): void {
        if (this.recentFieldState.size <= 64) return;
        for (const [uid, entry] of this.recentFieldState.entries()) {
            if (now - entry.at >= RECENT_HP_TTL_MS) {
                this.recentFieldState.delete(uid);
            }
        }
    }

    private leaveCurrentRoom(userId: number, roomKey: string): void {
        const room = this.rooms.get(roomKey);
        if (room) {
            const p = room.players.get(userId);
            if (p) {
                const now = Date.now();
                this.recentFieldState.set(userId, {
                    roomKey, x: p.x, y: p.y,
                    hp: p.hp,
                    dead: p.dead,
                    at: now,
                    timing: {
                        paralyzedUntil: p.dead ? 0 : p.paralyzedUntil,
                        nextStartAt: p.nextStartAt, nextHitAt: p.nextHitAt,
                        pairedAttacks: p.pairedAttacks, skillCooldownUntil: p.skillCooldownUntil,
                    },
                });
                this.pruneExpiredHpCache(now);
            }
            room.leave(userId);
            if (!room.isMultiplayer && room.players.size === 0) {
                room.destroy();
                this.rooms.delete(roomKey);
            }
        }
        if (this.userRoomKey.get(userId) === roomKey) {
            this.userRoomKey.delete(userId);
        }
    }

    leave(userId: number): void {
        this.enterTickets.delete(userId);
        const roomKey = this.userRoomKey.get(userId);
        if (!roomKey) return;
        this.leaveCurrentRoom(userId, roomKey);
    }

    syncMinimapMonsters(userId: number): void {
        const roomKey = this.userRoomKey.get(userId);
        if (!roomKey) return;
        this.rooms.get(roomKey)?.syncMinimapMonsters(userId);
    }

    clear(): void {
        for (const room of this.rooms.values()) {
            room.destroy();
        }
        this.rooms.clear();
        this.userRoomKey.clear();
        this.enterTickets.clear();
        this.recentFieldState.clear();
    }
}

export const fieldPresence = new FieldPresenceManager();
