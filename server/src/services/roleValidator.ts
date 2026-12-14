import { BOSS_HOME_FARE, BOSS_HOME_ID } from '../../../Project/assets/scripts/core/BossHome';
import { hasParalysisRing } from '../../../Project/assets/scripts/core/ParalysisRing';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
    Battle,
    MapConfig,
} from '../../../Project/assets/scripts/core/Battle';
import {
    resolveAttributes,
} from '../../../Project/assets/scripts/core/CharacterAttributes';
import {
    ECONOMY_KEY,
    EconomySave,
    EconomyStore,
    Money,
    sanitizeEconomySaveForClient,
} from '../../../Project/assets/scripts/core/EconomyStore';
import type { FieldCombatStatsPayload } from '../../../Project/assets/scripts/core/FieldPresenceTypes';
import { InventoryStore } from '../../../Project/assets/scripts/core/InventoryStore';
import { applyConfiguredMonsterSpawns } from '../../../Project/assets/scripts/core/MapMonsterSpawns';
import { canPlayerStandAt, HERO_COLLISION_RADIUS } from '../../../Project/assets/scripts/core/MapTerrain';
import { approvedDisplayMap } from '../../../Project/assets/scripts/core/MonsterRoster';
import {
    packPlayerSave,
    PLAYER_SAVE_KEY,
    PlayerSaveError,
    PlayerSaveStorage,
    unpackPlayerSave,
} from '../../../Project/assets/scripts/core/PlayerSaveStorage';
import type { SkillId } from '../../../Project/assets/scripts/core/ProjectUIState';
import {
    crystalAttackIntervalMs,
    restoredWalletExperience,
    WarriorProgression,
    wholeWalletExperience,
} from '../../../Project/assets/scripts/core/WarriorProgression';

import { GAME_DATA_ROOT } from '../utils/paths';

const DATA_ROOT = GAME_DATA_ROOT;

function loadJson(filename: string): any {
    const raw = fs.readFileSync(path.join(DATA_ROOT, filename), 'utf8').replace(/^\uFEFF/, '');
    return JSON.parse(raw);
}

export const economyConfig = loadJson('economy-config.json');
export const backpackCatalog = loadJson('backpack-catalog.json');
export const recoveryStonesCatalog = loadJson('recovery-stones.json');
export const inventoryCatalog = loadJson('inventory-catalog.json');
export const outfitArt = loadJson('outfit-art.json');
export const mapCatalog = loadJson('map-catalog.json');
export const originalCombatData = loadJson('original.json');
export const worldMapCatalog = loadJson('mengzhong-world-map.json');

export const equipmentItems: any[] = backpackCatalog.items || [];
export const recoveryStones: any[] = recoveryStonesCatalog.items || [];
export const inventoryItems: any[] = inventoryCatalog.items || [];
export const defaultOutfitId: string = outfitArt.defaultId || '';

const SKILL_IDS: readonly SkillId[] = ['gongsha', 'cisha', 'liehuo', 'kaitian', 'zhuri'];
const equipmentById = new Map<string, any>(equipmentItems.map(item => [String(item.id), item]));
export const validEquipmentAndStoneIds = new Set<string>(
    [...equipmentItems, ...recoveryStones].map(item => String(item.id))
);

export const validOnlineMapIds = new Set<string>();
const mapConfigsById = new Map<string, MapConfig>();
const templateBattlesByMapId = new Map<string, Battle>();

for (const m of mapCatalog.maps || []) {
    if (m && typeof m.id === 'string' && !m.previewOnly && m.enabled !== false) {
        const mapId = String(m.id);
        validOnlineMapIds.add(mapId);
        const relResource = String(m.resource).replace(/^data\//, '');
        const rawMap = loadJson(`${relResource}.json`) as MapConfig;
        const configured =
            m.mode === 'field'
                ? approvedDisplayMap(
                      applyConfiguredMonsterSpawns(
                          { ...rawMap, id: mapId, name: m.sceneName ?? m.name },
                          rawMap.seed
                      )
                  )
                : ({ ...rawMap, id: mapId, name: m.sceneName ?? m.name } as MapConfig);
        mapConfigsById.set(mapId, configured);
        if (m.mode === 'field') {
            validOnlineMapIds.add(`multi:${mapId}`);
        }
    }
}

const worldMapCosts = new Map<string, Money>();
worldMapCosts.set('mengzhong', { gold: 0, yuanbao: 0 });
// The town gate is independent of the seven world-map regions.
if(validOnlineMapIds.has(BOSS_HOME_ID))worldMapCosts.set(BOSS_HOME_ID, BOSS_HOME_FARE);
for (const region of worldMapCatalog.regions || []) {
    if (region && region.enabled && region.visible && typeof region.targetScene === 'string') {
        const target = region.targetScene.trim();
        if (validOnlineMapIds.has(target)) {
            worldMapCosts.set(target, {
                gold: Math.max(0, Math.floor(Number(region.teleportCost?.amount) || 0)),
                yuanbao: Math.max(0, Math.floor(Number(region.teleportCost?.yuanbao) || 0)),
            });
        }
    }
}

function getTemplateBattle(mapId: string): Battle {
    let battle = templateBattlesByMapId.get(mapId);
    if (!battle) {
        const cfg = mapConfigsById.get(mapId);
        if (!cfg) throw new RoleValidationError(`未知地图: ${mapId}`);
        battle = new Battle(originalCombatData, cfg);
        templateBattlesByMapId.set(mapId, battle);
    }
    return battle;
}

const HERO_BASE_SPEED: number = (() => {
    const townCfg = mapConfigsById.get('mengzhong');
    if (!townCfg) return 4.5;
    const b = new Battle(originalCombatData, townCfg);
    const baseAttr5 = Number(b.hero?.attrs?.[5]) || 450;
    return baseAttr5 / 100;
})();

export function csprngFloat(): number {
    return crypto.randomInt(0, 0x100000000) / 4294967296;
}

export interface ExtractedRoleStats {
    saveVersion: number;
    saveChecksum: string;
    normalizedRaw: string;
    clientSafeRaw: string;
    economySnapshot: EconomySave;
    level: number;
    vip: number;
    gold: number;
    yuanbao: number;
    experienceMilli: number;
    weaponId: string;
    outfitId: string;
}

export interface AuthoritativeCombatProfile {
    level: number;
    vip: number;
    outfitId: string;
    weaponId: string;
    moveSpeed: number;
    equipmentDropBonusBps: number;
    pendingDefeat: boolean;
    pkPoints: number;
    randomScrolls: number;
    spawns: EconomySave['spawns'];
    stats: FieldCombatStatsPayload;
}

export class RoleValidationError extends Error {
    constructor(message: string) {
        super(message);
    }
}

export class RoleAssetTamperError extends Error {
    constructor(message = '角色资产与成长数据由服务端权威结算，禁止客户端直接覆盖存档') {
        super(message);
    }
}

export function sanitizeCombatSettingsRecord(rawCombat: string | null | undefined): string | null {
    if (rawCombat === null || rawCombat === undefined) return null;
    let parsed: any;
    try {
        parsed = JSON.parse(rawCombat);
    } catch {
        throw new RoleValidationError('角色战斗设置格式非法');
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new RoleValidationError('角色战斗设置格式非法');
    }
    const enabledRaw = parsed.enabled && typeof parsed.enabled === 'object' ? parsed.enabled : {};
    const sanitizedEnabled: Record<string, boolean> = {};
    for (const id of SKILL_IDS) {
        sanitizedEnabled[id] = enabledRaw[id] !== false;
    }
    const countsRaw = parsed.counts && typeof parsed.counts === 'object' ? parsed.counts : undefined;
    const cleanObj: Record<string, unknown> = { enabled: sanitizedEnabled };
    if (countsRaw) {
        cleanObj.counts = {
            chicken: Math.max(0, Math.min(20, Math.floor(Number(countsRaw.chicken) || 0))),
            deer: Math.max(0, Math.min(20, Math.floor(Number(countsRaw.deer) || 0))),
            redSnake: Math.max(0, Math.min(20, Math.floor(Number(countsRaw.redSnake) || 0))),
        };
    }
    return JSON.stringify(cleanObj);
}

export function readCombatSkillToggles(rawSavePayload: string): Partial<Record<SkillId, boolean>> {
    const unpacked = unpackPlayerSave(rawSavePayload);
    const rawCombat = unpacked?.records?.['project.combat'];
    if (!rawCombat) return {};
    try {
        const parsed = JSON.parse(rawCombat);
        const enabled = parsed?.enabled;
        if (!enabled || typeof enabled !== 'object') return {};
        const out: Partial<Record<SkillId, boolean>> = {};
        for (const id of SKILL_IDS) {
            if (typeof enabled[id] === 'boolean') out[id] = enabled[id];
        }
        return out;
    } catch {
        return {};
    }
}

export function sanitizeSavePayloadForClient(raw: string): string {
    const unpacked = unpackPlayerSave(raw);
    if (!unpacked || !unpacked.records?.[ECONOMY_KEY]) return raw;
    const eco = sanitizeEconomySaveForClient(JSON.parse(unpacked.records[ECONOMY_KEY]));
    const nextRecords: Record<string, string> = {
        ...unpacked.records,
        [ECONOMY_KEY]: JSON.stringify(eco),
    };
    if (nextRecords['project.combat'] !== undefined) {
        const cleanCombat = sanitizeCombatSettingsRecord(nextRecords['project.combat']);
        if (cleanCombat !== null) nextRecords['project.combat'] = cleanCombat;
    }
    return packPlayerSave(nextRecords, Number(unpacked.revision) || 1);
}

function canonicalizeValue(v: any): any {
    if (Array.isArray(v)) return v.map(canonicalizeValue);
    if (v && typeof v === 'object') {
        const sorted: Record<string, any> = {};
        for (const k of Object.keys(v).sort()) {
            if (v[k] !== undefined) sorted[k] = canonicalizeValue(v[k]);
        }
        return sorted;
    }
    return v;
}

function normalizeEconomyForComparison(rawEco: string): string {
    const eco = sanitizeEconomySaveForClient(JSON.parse(rawEco)) as any;
    // Ephemeral wall-clock checkpoints & local transaction counter are non-asset metadata
    delete eco.lastClock;
    delete eco.spawnClockWall;
    delete eco.revision;
    return JSON.stringify(canonicalizeValue(eco));
}

export function extractClientSafeEconomy(rawSave: string): EconomySave {
    const unpacked = unpackPlayerSave(rawSave);
    if (!unpacked || !unpacked.records?.[ECONOMY_KEY]) {
        throw new RoleValidationError('缺少角色经济存档记录');
    }
    return sanitizeEconomySaveForClient(JSON.parse(unpacked.records[ECONOMY_KEY]));
}

export function mergeClientCombatPrefsOnly(
    serverRaw: string,
    combatRaw: string | null | undefined
): ExtractedRoleStats | null {
    const serverUnpacked = unpackPlayerSave(serverRaw);
    if (!serverUnpacked) throw new RoleValidationError('存档校验和无效');
    return mergeCombatRecord(serverUnpacked, combatRaw);
}

function mergeCombatRecord(
    save: NonNullable<ReturnType<typeof unpackPlayerSave>>,
    combatRaw: string | null | undefined
): ExtractedRoleStats | null {
    const combat = sanitizeCombatSettingsRecord(combatRaw);
    if (combat === null || combat === sanitizeCombatSettingsRecord(save.records['project.combat'])) return null;
    const records = { ...save.records, 'project.combat': combat };
    return validateAndExtractRoleSave(packPlayerSave(records, (save.revision || 1) + 1));
}

/**
 * Ensures a client save.push NEVER alters server-owned economy or inventory assets.
 * Preserves server's authoritative economy & inventory records while merging sanitized combat UI toggles.
 */
export function mergeClientPreferencesIntoAuthoritativeSave(
    serverRaw: string,
    clientRaw: string
): ExtractedRoleStats | null {
    const validatedClient = validateAndExtractRoleSave(clientRaw);
    const serverUnpacked = unpackPlayerSave(serverRaw);
    const clientUnpacked = unpackPlayerSave(validatedClient.normalizedRaw);
    if (!serverUnpacked || !clientUnpacked) {
        throw new RoleValidationError('存档校验和无效');
    }

    const serverEcoComparable = normalizeEconomyForComparison(serverUnpacked.records[ECONOMY_KEY]);
    const clientEcoComparable = normalizeEconomyForComparison(clientUnpacked.records[ECONOMY_KEY]);
    if (serverEcoComparable !== clientEcoComparable) {
        throw new RoleAssetTamperError(
            '角色货币、装备与成长数据由服务端权威结算，禁止客户端直接修改存档'
        );
    }

    const serverInv = serverUnpacked.records['project.inventory.v1'] || '{"version":1,"quantities":{}}';
    const clientInv = clientUnpacked.records['project.inventory.v1'] || '{"version":1,"quantities":{}}';
    if (serverInv !== clientInv) {
        throw new RoleAssetTamperError('角色背包道具由服务端权威结算，禁止客户端直接修改存档');
    }

    return mergeCombatRecord(serverUnpacked, clientUnpacked.records['project.combat']);
}

export function extractFromStorage(scratch: PlayerSaveStorage, economy: EconomyStore): ExtractedRoleStats {
    scratch.finishMigration();
    const normalizedRaw = scratch.currentRaw;
    const unpacked: any = unpackPlayerSave(normalizedRaw);
    if (!normalizedRaw || !unpacked) {
        throw new RoleValidationError('角色存档校验和无效');
    }
    const economyRecordRaw = unpacked.records?.[ECONOMY_KEY];
    if (!economyRecordRaw) {
        throw new RoleValidationError('缺少角色经济存档记录');
    }
    const economyData = JSON.parse(economyRecordRaw) as EconomySave;
    const clientSafeEconomy = sanitizeEconomySaveForClient(economyData);
    const records={...unpacked.records,[ECONOMY_KEY]:JSON.stringify(clientSafeEconomy)};
    if(records['project.combat']!==undefined) {
        const sanitized=sanitizeCombatSettingsRecord(records['project.combat']);
        if(sanitized!==null)records['project.combat']=sanitized;
    }
    const clientSafeRaw=packPlayerSave(records,Number(unpacked.revision)||1);
    const clientUnpacked=JSON.parse(clientSafeRaw);
    const walletExp = restoredWalletExperience(economyData);
    const totalExp = wholeWalletExperience(walletExp);
    const progression = new WarriorProgression();
    progression.setTotal(totalExp);

    const equippedWeaponInstanceId = economy.equipped?.weapon;
    const equippedOutfitInstanceId = economy.equipped?.outfit;
    const weaponCatalogItem = equippedWeaponInstanceId
        ? economy.ownedItem(equippedWeaponInstanceId)
        : null;
    const outfitCatalogItem = equippedOutfitInstanceId
        ? economy.ownedItem(equippedOutfitInstanceId)
        : null;

    const weaponId = String(weaponCatalogItem?.equipId || weaponCatalogItem?.id || '');
    const outfitId = String(outfitCatalogItem?.equipId || defaultOutfitId || '');

    const experienceMilli = Number.isSafeInteger(economyData.experienceMilli)
        ? Number(economyData.experienceMilli)
        : Math.max(0, Math.round(totalExp * 1000));

    return {
        saveVersion: Number(clientUnpacked.version) || 1,
        saveChecksum: String(clientUnpacked.checksum || ''),
        normalizedRaw: clientSafeRaw,
        clientSafeRaw,
        economySnapshot: clientSafeEconomy,
        level: progression.level,
        vip: Math.max(0, Number(economyData.vip) || 0),
        gold: Math.max(0, Number(economyData.gold) || 0),
        yuanbao: Math.max(0, Number(economyData.yuanbao) || 0),
        experienceMilli,
        weaponId,
        outfitId,
    };
}

/** Validate an incoming or server-stored save envelope using the shared game stores. */
export function validateAndExtractRoleSave(raw: string): ExtractedRoleStats {
    if (typeof raw !== 'string' || !raw.trim() || raw.length > 4 * 1024 * 1024) {
        throw new RoleValidationError('存档数据为空或超出大小限制');
    }
    const source = unpackPlayerSave(raw);
    if (!source || !source.records?.[ECONOMY_KEY]) {
        throw new RoleValidationError('存档校验不通过或缺少核心角色记录');
    }
    const values = new Map<string, string>([[PLAYER_SAVE_KEY, raw]]);
    let economy: EconomyStore | null = null;
    let inventory: InventoryStore | null = null;
    try {
        const scratch = new PlayerSaveStorage({
            getItem: key => values.get(key) ?? null,
            setItem: (key, value) => {
                values.set(key, value);
            },
        });
        economy = new EconomyStore(economyConfig, equipmentItems, recoveryStones, scratch);
        economy.setExternalRandom(csprngFloat);
        inventory = new InventoryStore(
            inventoryItems,
            validEquipmentAndStoneIds,
            'project.inventory.v1',
            scratch
        );
        const combatRaw = scratch.getItem('project.combat');
        if (combatRaw !== null) {
            const cleanCombat = sanitizeCombatSettingsRecord(combatRaw);
            if (cleanCombat !== null && cleanCombat !== combatRaw) {
                scratch.setItem('project.combat', cleanCombat);
            }
        }
        const snapshot = economy.snapshot;
        if (Array.isArray(snapshot?.instances)) {
            for (const inst of snapshot.instances) {
                if (!equipmentById.has(String(inst?.catalogId))) {
                    throw new RoleValidationError(`存在未知装备配置ID: ${inst?.catalogId}`);
                }
            }
        }
        return extractFromStorage(scratch, economy);
    } catch (error) {
        if (error instanceof RoleValidationError) throw error;
        if (error instanceof PlayerSaveError) throw new RoleValidationError(error.message);
        throw new RoleValidationError(
            error instanceof Error ? `存档校验失败: ${error.message}` : '存档校验失败'
        );
    } finally {
        inventory?.destroy();
        economy?.destroy();
    }
}

/** Mutate an authoritative role save on the server with CSPRNG using EconomyStore. */
export function mutateAuthoritativeRoleSave<T>(
    raw: string,
    mutator: (economy: EconomyStore, scratch: PlayerSaveStorage) => T
): { result: T; extracted: ExtractedRoleStats } {
    const values = new Map<string, string>([[PLAYER_SAVE_KEY, raw]]);
    const scratch = new PlayerSaveStorage({
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => {
            values.set(key, value);
        },
    });
    const economy = new EconomyStore(economyConfig, equipmentItems, recoveryStones, scratch);
    economy.setExternalRandom(csprngFloat);
    const inventory = new InventoryStore(
        inventoryItems,
        validEquipmentAndStoneIds,
        'project.inventory.v1',
        scratch
    );
    try {
        const result = mutator(economy, scratch);
        const extracted = extractFromStorage(scratch, economy);
        return { result, extracted };
    } finally {
        inventory.destroy();
        economy.destroy();
    }
}

/** Derive 100% server-authoritative combat attributes, appearance, speed, and skill levels from save_payload. */
export function computeAuthoritativeCombatProfile(
    raw: string,
    skillToggles?: Partial<Record<SkillId, boolean>>
): AuthoritativeCombatProfile {
    const values = new Map<string, string>([[PLAYER_SAVE_KEY, raw]]);
    const scratch = new PlayerSaveStorage({
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => {
            values.set(key, value);
        },
    });
    const economy = new EconomyStore(economyConfig, equipmentItems, recoveryStones, scratch);
    economy.setExternalRandom(csprngFloat);
    try {
        const savedToggles = readCombatSkillToggles(raw);
        const toggles = { ...savedToggles, ...(skillToggles || {}) };

        const level = economy.characterLevel;
        const vip = economy.vip;
        const equippedItems: any[] = [];
        for (const id of Object.values(economy.equipped)) {
            if (!id) continue;
            const item = economy.ownedItem(id);
            if (item) equippedItems.push(item);
        }
        equippedItems.push(economy.stoneItem);

        const bonus = economy.membershipBonus;
        const value = resolveAttributes(
            equippedItems,
            'legacy',
            level,
            true,
            bonus.attackSpeedBonusBps
        );
        value.attackIntervalMs =
            (crystalAttackIntervalMs(level, value.attackSpeedPoints) * 10000) / value.attackSpeedBps;
        value.attackSpeedBps = 10000000 / value.attackIntervalMs;
        const equipmentDropBonusBps = Math.max(0, Math.floor(value.dropRateBonusBps));
        value.dropRateBonusBps += bonus.equipmentDropBonusBps;
        value.monsterDamageBonusBps += economy.bestiaryBonusBps ?? 0;
        value.moveSpeedBonusBps = bonus.moveSpeedBonusBps;
        value.criticalRateBps = Math.min(10000, value.criticalRateBps + bonus.criticalRateBonusBps);

        const moveSpeed = (HERO_BASE_SPEED * (10000 + value.moveSpeedBonusBps)) / 10000;

        const weaponInstanceId = economy.equipped?.weapon;
        const outfitInstanceId = economy.equipped?.outfit;
        const weaponItem = weaponInstanceId ? economy.ownedItem(weaponInstanceId) : null;
        const outfitItem = outfitInstanceId ? economy.ownedItem(outfitInstanceId) : null;
        const weaponId = String(weaponItem?.equipId || weaponItem?.id || '');
        const outfitId = String(outfitItem?.equipId || defaultOutfitId || '');

        const effectiveSkill = (id: SkillId) =>
            toggles[id] === false ? 0 : Math.max(0, Math.min(4, economy.level(id)));

        return {
            level,
            vip,
            outfitId,
            weaponId,
            moveSpeed,
            equipmentDropBonusBps,
            pendingDefeat: economy.pendingDefeat,
            pkPoints: economy.pkPoints,
            randomScrolls: economy.randomScrolls,
            spawns: economy.snapshot.spawns || {},
            stats: {
                maxHp: Math.max(1, Math.floor(value.maxHp || 60)),
                hpRegenMilli: Math.max(0, Math.floor(value.hpRegenMilli || 0)),
                attackRange: [
                    Math.max(0, Math.floor(value.attackRange[0])),
                    Math.max(0, Math.floor(value.attackRange[1])),
                ],
                defenseRange: [
                    Math.max(0, Math.floor(value.defenseRange[0])),
                    Math.max(0, Math.floor(value.defenseRange[1])),
                ],
                wearsParalysisRing: hasParalysisRing(equippedItems),
                attackLuck: Math.max(0, Math.floor(economy.equippedAttackLuck || 0)),
                attackIntervalMs: Math.max(220, Math.round(value.attackIntervalMs || 900)),
                criticalRateBps: Math.max(0, Math.min(10000, Math.floor(value.criticalRateBps || 0))),
                criticalDamageBps: Math.max(10000, Math.floor(value.criticalDamageBps || 20000)),
                monsterDamageBonusBps: Math.max(0, Math.floor(value.monsterDamageBonusBps || 0)),
                skills: {
                    gongsha: effectiveSkill('gongsha'),
                    cisha: effectiveSkill('cisha'),
                    liehuo: effectiveSkill('liehuo'),
                    kaitian: effectiveSkill('kaitian'),
                    zhuri: effectiveSkill('zhuri'),
                },
            },
        };
    } finally {
        economy.destroy();
    }
}

export function getAuthoritativeWorldMapTravelCost(targetMapId: string): Money {
    const cost = worldMapCosts.get(targetMapId);
    if (!cost) {
        throw new RoleValidationError(`不允许传送到目标地图: ${targetMapId}`);
    }
    return { gold: cost.gold, yuanbao: cost.yuanbao };
}

export function pickServerTravelArrival(
    targetMapId: string,
    rawSavePayload?: string
): { x: number; y: number } {
    const cfg = mapConfigsById.get(targetMapId);
    if (!cfg) {
        throw new RoleValidationError(`未知目标地图: ${targetMapId}`);
    }
    if (targetMapId === 'mengzhong' || targetMapId === BOSS_HOME_ID) {
        const spawn = cfg.heroSpawn ?? { x: 0, y: -1.6 };
        return {
            x: Math.round(spawn.x * 1000) / 1000,
            y: Math.round(spawn.y * 1000) / 1000,
        };
    }
    const templateBattle = getTemplateBattle(targetMapId);
    let economy: EconomyStore | null = null;
    try {
        if (rawSavePayload) {
            const values = new Map<string, string>([[PLAYER_SAVE_KEY, rawSavePayload]]);
            const scratch = new PlayerSaveStorage({
                getItem: key => values.get(key) ?? null,
                setItem: (key, value) => {
                    values.set(key, value);
                },
            });
            economy = new EconomyStore(economyConfig, equipmentItems, recoveryStones, scratch);
        }
        const pt = templateBattle.randomArrivalPoint(csprngFloat, economy);
        return {
            x: Math.round(pt.x * 1000) / 1000,
            y: Math.round(pt.y * 1000) / 1000,
        };
    } finally {
        economy?.destroy();
    }
}

/** Generate a clean server-authoritative Lv.1 starter character save. */
export function createInitialRoleSave(): ExtractedRoleStats {
    const values = new Map<string, string>();
    const scratch = new PlayerSaveStorage({
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => {
            values.set(key, value);
        },
    });
    const economy = new EconomyStore(economyConfig, equipmentItems, recoveryStones, scratch);
    economy.setExternalRandom(csprngFloat);
    const inventory = new InventoryStore(
        inventoryItems,
        validEquipmentAndStoneIds,
        'project.inventory.v1',
        scratch
    );
    try {
        return extractFromStorage(scratch, economy);
    } finally {
        inventory.destroy();
        economy.destroy();
    }
}

export function sanitizeLocation(
    mapId?: string | null,
    posX?: number | null,
    posY?: number | null
): { mapId: string; posX: number; posY: number } {
    const candidateMap =
        typeof mapId === 'string' && validOnlineMapIds.has(mapId) ? mapId : 'mengzhong';
    const baseMapId = candidateMap.startsWith('multi:')
        ? candidateMap.slice('multi:'.length)
        : candidateMap;
    const cfg = mapConfigsById.get(baseMapId);
    const limitX = cfg ? cfg.width / 2 : 500;
    const limitY = cfg ? cfg.height / 2 : 500;
    const defaultSpawn = cfg?.heroSpawn ?? { x: 0, y: 0 };

    const clampCoord = (n: unknown, limit: number, fallback: number) => {
        const num = Number(n);
        if (!Number.isFinite(num)) return fallback;
        return Math.round(Math.max(-limit, Math.min(limit, num)) * 1000) / 1000;
    };
    let x = clampCoord(posX, limitX, defaultSpawn.x);
    let y = clampCoord(posY, limitY, defaultSpawn.y);
    if (cfg && !canPlayerStandAt(cfg, x, y, HERO_COLLISION_RADIUS)) {
        x = Math.round(defaultSpawn.x * 1000) / 1000;
        y = Math.round(defaultSpawn.y * 1000) / 1000;
    }
    return {
        mapId: candidateMap,
        posX: x,
        posY: y,
    };
}
