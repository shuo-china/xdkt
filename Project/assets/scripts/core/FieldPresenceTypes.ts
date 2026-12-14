import type { SwordAbility } from './Battle';
import type { EquipmentInstance, RewardReceipt } from './EconomyStore';
import type { PkMode, PkNameColor } from './PkRules';
import type { SkillId } from './ProjectUIState';

export type { PkMode } from './PkRules';

export const MULTI_MAP_PREFIX = 'multi:';

export function encodeSavedFieldMapId(baseMapId: string, isMulti: boolean): string {
    const clean = (baseMapId || '').trim();
    if (!clean || clean === 'mengzhong') return 'mengzhong';
    return isMulti ? `${MULTI_MAP_PREFIX}${clean}` : clean;
}

export function decodeSavedFieldMapId(rawMapId: string | null | undefined): {
    mapId: string;
    isMulti: boolean;
} {
    const raw = typeof rawMapId === 'string' ? rawMapId.trim() : '';
    if (raw.startsWith(MULTI_MAP_PREFIX)) {
        const base = raw.slice(MULTI_MAP_PREFIX.length).trim();
        if (base && base !== 'mengzhong') {
            return { mapId: base, isMulti: true };
        }
    }
    return { mapId: raw || 'mengzhong', isMulti: false };
}

export interface FieldCombatStatsPayload {
    wearsParalysisRing?: boolean;
    maxHp: number;
    hpRegenMilli: number;
    attackRange: [number, number];
    defenseRange: [number, number];
    attackLuck: number;
    attackIntervalMs: number;
    criticalRateBps: number;
    criticalDamageBps: number;
    monsterDamageBonusBps: number;
    skills: {
        gongsha: number;
        cisha: number;
        liehuo: number;
        kaitian: number;
        zhuri: number;
    };
}

export interface FieldPlayerSnapshot {
    slot?:number;
    paralysisRemainingMs?: number;
    userId: number;
    nickname: string;
    level: number;
    x: number;
    y: number;
    facing: 1 | -1;
    moving: boolean;
    outfitId: string;
    weaponId: string;
    hp: number;
    maxHp: number;
    dead: boolean;
    pkMode: PkMode;
    pkPoints?: number;
    nameColor?: PkNameColor;
}

export interface FieldGroundDropSnapshot {
    dropId: string;
    catalogId: string;
    name: string;
    x: number;
    y: number;
    enhancement: number;
    expiresAtMs: number;
    victimName?: string;
}

export interface FieldDeathDropSummary {
    catalogId: string;
    name: string;
    enhancement: number;
    source: 'equipped' | 'bag';
    grantedToKiller?: boolean;
    instance?: EquipmentInstance;
}

export interface FieldMonsterSnapshot {
    paralysisRemainingMs?: number;
    id: number;
    spawnId: string;
    kind: string;
    x: number;
    y: number;
    facing: 1 | -1;
    state: 'idle' | 'run' | 'attack' | 'die';
    hp: number;
    maxHp: number;
    deathPosition?: { x: number; y: number };
    respawnRemainingMs: number;
    ownerUserId?: number;
    ownerName?: string;
}

export interface FieldEnterPayload {
    mapId: string;
    mode?: 'solo' | 'multi';
    x: number;
    y: number;
    facing: 1 | -1;
    moving: boolean;
    outfitId?: string;
    weaponId?: string;
    level?: number;
    pkMode: PkMode;
    hp?: number;
    skillToggles?: Partial<Record<SkillId, boolean>>;
    stats?: FieldCombatStatsPayload;
}

export interface FieldMovePayload {
    x: number;
    y: number;
    facing: 1 | -1;
    moving: boolean;
    cseq?: number;
}

export interface FieldStatePayload {
    outfitId?: string;
    weaponId?: string;
    level?: number;
    pkMode: PkMode;
    skillToggles?: Partial<Record<SkillId, boolean>>;
    stats?: FieldCombatStatsPayload;
}

export interface FieldAttackStartPayload {
    reqId?: number;
    ability?: SwordAbility;
    swingId?: number;
    targetKind: 'monster' | 'player';
    targetId: number;
    facing: 1 | -1;
    origin: { x: number; y: number };
    direction: { x: number; y: number };
}

export interface FieldAttackPayload {
    targetKind: 'monster' | 'player';
    targetId: number;
    ability: SwordAbility;
    gongshaEnabled: boolean;
    cishaEnabled: boolean;
    origin: { x: number; y: number };
    direction: { x: number; y: number };
}

export interface FieldCombatHitRecord {
    swingId?: number;
    attackerKind: 'player' | 'monster';
    attackerId: number;
    targetKind: 'player' | 'monster';
    targetId: number;
    amount: number;
    critical: boolean;
    targetHp: number;
    targetMaxHp: number;
    ability?: SwordAbility;
    ownerUserId?: number;
    ownerName?: string;
}

export type FieldMinimapPlayerTuple = [number, number, number];

export type FieldServerEvent =
    | {type:'summary'; mapId:string; data:number[]}
    | {type:'minimap.delta';mapId:string;full:boolean;updates:number[];remove:number[]}
    | { type: 'paralysis'; mapId: string; targetKind: 'monster' | 'player'; targetId: number; remainingMs: number; x: number; y: number }
    | {
          type: 'snapshot';
          mapId: string;
          self: {
              paralysisRemainingMs?: number;
              skillCooldownsMs?: Partial<Record<Exclude<SwordAbility, 'cisha'>, number>>;
              x: number;
              y: number;
              hp: number;
              maxHp: number;
              dead: boolean;
              pkMode: PkMode;
              pkPoints?: number;
              nameColor?: PkNameColor;
              adjusted?: boolean;
          };
          players: FieldPlayerSnapshot[];
          monsters: FieldMonsterSnapshot[];
          minimapPlayers?: FieldMinimapPlayerTuple[];
          groundDrops?: FieldGroundDropSnapshot[];
      }
    | {
          type: 'minimap.players';
          mapId: string;
          players: FieldMinimapPlayerTuple[];
      }
    | {
          type: 'monsters.reconcile';
          mapId: string;
          mode: 'solo' | 'multi';
          monsters: FieldMonsterSnapshot[];
          rejectedAttack?: { x: number; y: number; cseq: number };
      }
    | { type: 'player.join'; mapId: string; player: FieldPlayerSnapshot }
    | {
          type: 'player.move';
          mapId: string;
          userId: number;
          x: number;
          y: number;
          facing: 1 | -1;
          moving: boolean;
          snap?: boolean;
          seq: number;
      }
    | {
          type: 'position';
          mapId: string;
          x: number;
          y: number;
          seq: number;
          cseq?: number;
      }
    | {
          type: 'player.update';
          mapId: string;
          userId: number;
          nickname: string;
          level: number;
          outfitId: string;
          weaponId: string;
          hp: number;
          maxHp: number;
          dead: boolean;
          pkMode: PkMode;
          pkPoints?: number;
          nameColor?: PkNameColor;
      }
    | {
          type: 'player.hp';
          mapId: string;
          userId: number;
          hp: number;
          maxHp: number;
      }
    | {
          type: 'players.hp';
          mapId: string;
          players: Array<{
              userId: number;
              hp: number;
              maxHp: number;
          }>;
      }
    | {
          type: 'player.attack_start';
          mapId: string;
          userId: number;
          swingId?: number;
          targetKind: 'monster' | 'player';
          targetId: number;
          facing: 1 | -1;
          castSpeedBps: number;
          origin: { x: number; y: number };
          direction: { x: number; y: number };
      }
    | {
          type: 'player.attack';
          swingId?: number;
          swingAgeMs?: number;
          cooldownSkill?: Exclude<SwordAbility, 'cisha'>;
          cooldownRemainingMs?: number;
          castCooldownRemainingMs?: number;
          mapId: string;
          userId: number;
          targetKind: 'monster' | 'player';
          targetId: number;
          facing: 1 | -1;
          ability: SwordAbility;
          gongshaEnabled: boolean;
          cishaEnabled: boolean;
          castSpeedBps: number;
          origin: { x: number; y: number };
          direction: { x: number; y: number };
      }
    | {
          type: 'player.death';
          mapId: string;
          userId: number;
          killerKind: 'player' | 'monster';
          killerId: number;
          killerName: string;
          killerIsBoss?: boolean;
          x?: number;
          y?: number;
          droppedItems?: FieldDeathDropSummary[];
      }
    | {
          type: 'drops.spawn';
          mapId: string;
          drops: FieldGroundDropSnapshot[];
      }
    | {
          type: 'drops.remove';
          mapId: string;
          dropIds: string[];
          pickedByUserId?: number;
          pickedByName?: string;
      }
    | {
          type: 'drop.pickup_result';
          mapId: string;
          dropId: string;
          ok: boolean;
          catalogId?: string;
          name?: string;
          reason?: string;
      }
    | {
          type: 'player.revive';
          mapId: string;
          userId: number;
          x: number;
          y: number;
          hp: number;
          maxHp: number;
      }
    | { type: 'player.leave'; mapId: string; userId: number }
    | {
          type: 'monsters.sync';
          mapId: string;
          monsters: Array<{
              id: number;
              snap?: boolean;
              x: number;
              y: number;
              facing: 1 | -1;
              state: 'idle' | 'run' | 'attack' | 'die';
              hp: number;
              maxHp?: number;
              respawnRemainingMs?: number;
              ownerUserId?: number;
              ownerName?: string;
          }>;
      }
    | {
          type: 'monster.attack';
          mapId: string;
          monsterId: number;
          targetUserId: number;
          x: number;
          y: number;
          facing: 1 | -1;
      }
    | {
          type: 'monster.spawn';
          mapId: string;
          monster: FieldMonsterSnapshot;
      }
    | {
          type: 'monster.death';
          mapId: string;
          monsterId: number;
          spawnId: string;
          kind: string;
          x: number;
          y: number;
          respawnRemainingMs: number;
          killerUserId: number;
          ownerUserId: number;
          killId: string;
          reward?: RewardReceipt | null;
      }
    | {
          type: 'loot.fx';
          mapId: string;
          ownerUserId: number;
          x: number;
          y: number;
          items: string[];
          recycled?: string[];
      }
    | {
          type: 'combat.hit';
          mapId: string;
          hits: FieldCombatHitRecord[];
      }
    | { type: 'pk.windup'; mapId: string; targetId: number; reqId: number }
    | {
          type: 'pk.rejected';
          mapId: string;
          targetId: number;
          reason: 'peace_mode' | 'protected_target' | 'out_of_range' | 'target_dead';
          message: string;
      }
    | { type: 'disconnected' };
