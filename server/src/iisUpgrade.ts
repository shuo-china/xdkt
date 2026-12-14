import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import type { RowDataPacket } from 'mysql2/promise';
import { RELEASE, RULESET } from '../../Project/assets/scripts/core/ProtocolV2';
import { serverConfig } from './config';
import { getPool } from './db';
import deployment from './deployment.json';
import { scanHistory } from './historyStorageMaintenance';
import { scanRoleStorage } from './roleStorageMaintenance';
import { GAME_DATA_ROOT, SERVER_ROOT } from './utils/paths';

// The IIS replacement archive targets a populated installation. The regular build
// still supports initial database setup and does not require a previous install.
const checkpoint = 'iis_' + RELEASE + '_' + RULESET;

async function fingerprint() {
    const roles = await scanRoleStorage('verify');
    const history = await scanHistory('verify');
    const hash = createHash('sha256');
    const counts: Record<string, number> = {};
    // Check account bindings and role metadata separately from the hydrated saves.
    // Only digests and counts go to the log.
    for (const [table, columns] of [
        ['game_user', 'id,nickname,status,register_platform,delete_time'],
        ['game_user_auth', 'id,user_id,platform,appid,openid,unionid'],
        ['game_role', 'id,user_id,server_id,role_name,name_set,role_name_key,level,vip,gold,yuanbao,' +
            'experience_milli,weapon_id,outfit_id,map_id,pos_x,pos_y,save_version,save_revision,delete_time'],
        ['game_gift_redemption', 'id,user_id,role_id,code,gold,yuanbao'],
    ]) {
        let cursor = 0;
        counts[table] = 0;
        hash.update(table);
        for (;;) {
            const [rows] = await getPool().query<RowDataPacket[]>(
                'SELECT ' + columns + ' FROM ' + table + ' WHERE id>? ORDER BY id LIMIT 512', [cursor]);
            for (const row of rows) hash.update(JSON.stringify(row) + '\n');
            counts[table] += rows.length;
            if (rows.length < 512) break;
            cursor = rows[rows.length - 1].id;
        }
    }
    return { counts, accountHash: hash.digest('hex'), roles: roles.roles, roleHash: roles.sha256,
        history: history.scanned, historyHash: history.sha256 };
}

export async function prepareIisUpgrade() {
    if (!deployment.overlay) return;
    // Check the actual data root, including GAME_DATA_ROOT installations.
    const dataPrefix = 'Project/assets/resources/data/';
    for (const [name, expected] of Object.entries(deployment.files)) {
        const file = name.startsWith(dataPrefix) ? resolve(GAME_DATA_ROOT, name.slice(dataPrefix.length))
            : resolve(SERVER_ROOT, '..', name);
        if (createHash('sha256').update(readFileSync(file)).digest('hex') !== expected)
            throw Error('IIS upgrade: incomplete or mixed package at ' + name);
    }
    // Fail before touching MySQL if the previous local game service is still listening.
    await new Promise<void>((done, reject) => {
        const probe = createServer(socket => socket.destroy());
        probe.once('error', reject);
        probe.listen(serverConfig.port, serverConfig.host, () => probe.close(err => err ? reject(err) : done()));
    });
    const pool = getPool();
    const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT table_name AS name FROM information_schema.tables WHERE table_schema=DATABASE()');
    const tables = new Set(rows.map(row => row.name));
    for (const name of ['game_user', 'game_user_auth', 'game_role', 'game_role_save_history', 'game_role_save_part',
        'game_version', 'game_monster_reward_receipt', 'game_gift_code', 'game_gift_redemption']) {
        if (!tables.has(name)) throw Error('IIS upgrade: missing ' + name + '. Check the original DB_NAME and backup.');
    }
    if (tables.has('game_role_v2_state') !== tables.has('game_v2_command'))
        throw Error('IIS upgrade: incomplete V2 database');
    const [[present]] = await pool.query<RowDataPacket[]>('SELECT EXISTS(SELECT 1 FROM game_role) AS roles, ' +
        'EXISTS(SELECT 1 FROM game_user) AS users, EXISTS(SELECT 1 FROM game_user_auth) AS bindings');
    if (!present.roles || !present.users || !present.bindings)
        throw Error('IIS upgrade: empty game database. Check the original DB_NAME and backup.');
    if (tables.has('game_storage_migration')) {
        const [done] = await pool.execute<RowDataPacket[]>(
            'SELECT last_id FROM game_storage_migration WHERE migration_key=? AND last_id=1', [checkpoint]);
        if (done.length) return;
    }
    const before = await fingerprint();
    console.info('IIS upgrade: before', before);
    return async () => {
        const after = await fingerprint();
        if (JSON.stringify(before) !== JSON.stringify(after))
            throw Error('IIS upgrade: player data changed. Keep server offline and check the backup.');
        await pool.execute('INSERT INTO game_storage_migration (migration_key,last_id) VALUES (?,1)', [checkpoint]);
        console.info('IIS upgrade: verified', after);
    };
}
