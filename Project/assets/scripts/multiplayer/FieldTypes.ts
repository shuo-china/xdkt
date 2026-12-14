import type {Avatar,AvatarHost} from '../render/PlayerViews';
import { MotionTrack } from '../network/Motion';
import { ParalysisAppearance } from '../ParalysisAppearance';
import { EffectAsset, Node, Sprite, SpriteFrame, UIOpacity, UITransform } from 'cc';
import type { Battle } from '../core/Battle';
import type { RewardReceipt } from '../core/EconomyStore';
import type { SkillId } from '../core/ProjectUIState';
import type { FieldCombatStatsPayload, FieldDeathDropSummary, FieldGroundDropSnapshot, FieldMonsterSnapshot, PkMode } from '../core/FieldPresenceTypes';
import type { PkNameColor } from '../core/PkRules';
import { SwordEffectRenderer } from '../SwordEffectRenderer';


export const HP_BAR_SCALE = 4;

export interface HdHealthFramesLike {
    bg: SpriteFrame;
    green: SpriteFrame;
    red: SpriteFrame;
}

export interface FieldMultiplayerHost extends AvatarHost {
    readonly mapId: string;
    readonly isMultiplayer: boolean;
    readonly battle: Battle;
    readonly sprites: Record<string, SpriteFrame>;
    readonly swordPalette?: EffectAsset;
    readonly paralysisAppearance: ParalysisAppearance;
    readonly hdHealthFrames: HdHealthFramesLike | null;
    getPkMode(): PkMode;
    getSkillToggles(): Partial<Record<SkillId, boolean>>;
    getLocalAppearance(): {
        outfitId: string;
        weaponId: string;
        level: number;
    };
    getLocalCombatStats(): FieldCombatStatsPayload;
    onLocalHeroHpSync(hp: number, maxHp: number): void;
    onLocalHeroHit(amount: number, critical: boolean): void;
    onLocalHeroKilled(
        killerName: string,
        killerKind: 'player' | 'monster',
        droppedItems?: readonly FieldDeathDropSummary[],
        killerIsBoss?: boolean
    ): void;
    onLocalHeroRevived(x: number, y: number, hp: number, maxHp: number): void;
    onSelfNameColorChanged?(color: PkNameColor): void;
    onSelfPkPointsChanged?(pkPoints: number): void;
    onRemotePlayerKilledDrops?(
        x: number,
        y: number,
        killerIsLocal: boolean,
        droppedItems: readonly FieldDeathDropSummary[],
        killerUserId?: number
    ): void;
    onGroundDropsSpawn?(drops: readonly FieldGroundDropSnapshot[]): void;
    onGroundDropsRemove?(dropIds: readonly string[], pickedByUserId?: number): void;
    onGroundDropPickedUp?(catalogId: string, name: string): void;
    onRemoteLootFx?(
        ownerUserId: number,
        x: number,
        y: number,
        items: readonly string[],
        recycled?: readonly string[]
    ): void;
    onMonsterAttack(unitId: number, x: number, y: number, facing: 1 | -1): void;
    onMonsterHit(unitId: number, amount: number, critical: boolean, attackerIsLocal: boolean): void;
    onMonsterDeath(
        unitId: number,
        spawnId: string,
        kind: string,
        x: number,
        y: number,
        respawnRemainingMs: number,
        ownerIsLocal: boolean,
        killId: string,
        reward?: RewardReceipt | null
    ): void;
    onMonsterSpawn(snapshot: FieldMonsterSnapshot): void;
    spawnRemotePlayerDamage(
        worldX: number,
        worldY: number,
        overheadY: number,
        amount: number,
        critical: boolean
    ): void;
    spawnRemotePlayerHitSpark(worldX: number, worldY: number): void;
    playSound(name: 'hit' | 'swing' | 'hero-die' | 'wolf-die', worldX?: number, worldY?: number): void;
    showWarningToast(message: string): void;
    onSnapshotApplied?(): void;
    onRemotePlayerAttackedLocal?(attacker: {
        userId: number;
        nickname: string;
        level: number;
        hp: number;
        maxHp: number;
        nameColor?: PkNameColor;
    }): void;
    onRemotePlayerStateChanged?(
        userId: number,
        patch: {
            nickname?: string;
            level?: number;
            hp?: number;
            maxHp?: number;
            nameColor?: PkNameColor;
            dead?: boolean;
        }
    ): void;
    onRemotePlayerLeft?(userId: number): void;
}

export interface RemoteFieldPlayerView extends Avatar {
    pkMode:PkMode;
    hp:number;
    maxHp:number;
    deathAge:number;
    hitAge:number;
    pendingAttackRelease: boolean;
    lastWindup?:number;
    lastRelease?:number;
    attackStartAge: number;
    barY: number;
    health: Node;
    bar: Sprite;
    barUi: UITransform;
    rootOpacity: UIOpacity | null;
    lastBarWidth: number;
    hitTinted: boolean;
    paralyzedUntil?: number;
    grayTinted?: boolean;
    culled: boolean;
    swordEffectLayer: Node;
    swordEffects: SwordEffectRenderer;
}

export interface MonsterMotionTarget {
    track:MotionTrack;
    renderX:number;
    renderY:number;
    targetX: number;
    targetY: number;
}
