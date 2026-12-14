import fs from 'node:fs';
import { RowDataPacket } from 'mysql2/promise';
import { getPool, closePool } from './db';
import { nowUnix } from './config';
import { DEFAULT_ANNOUNCEMENT } from './services/announcementService';
import { LATEST_CLIENT_VERSION, MIN_SUPPORTED_CLIENT_VERSION } from './services/versionService';
import { resolveServerPath } from './utils/paths';
import { compareSemver } from './utils/semver';
import { preflightStorageUpgrade } from './roleStorageMaintenance';

async function installLegacyCommandKeys() {
    const db = getPool();
    const [columns] = await db.query<RowDataPacket[]>(
        "SHOW COLUMNS FROM game_v2_command_window WHERE Field IN ('legacy_since','legacy_archived')");
    // Install the key table first. After this ALTER, a missing table must never
    // be silently recreated, even if the service is restarted after a restore.
    if (!columns.length) {
        await db.query(fs.readFileSync(resolveServerPath('sql','007_legacy_command_keys.sql'),'utf8'));
        await db.query('ALTER TABLE game_v2_command_window ADD COLUMN legacy_since INT UNSIGNED NOT NULL DEFAULT 0, ' +
            'ADD COLUMN legacy_archived BIGINT UNSIGNED NOT NULL DEFAULT 0');
    } else if (columns.length !== 2) {
        throw new Error('Incomplete legacy command retention state');
    }
    const [key] = await db.query<RowDataPacket[]>('SHOW COLUMNS FROM game_v2_command_legacy_key');
    if (key.length !== 1 || key[0].Field !== 'command_id' || key[0].Type.toLowerCase() !== 'binary(16)' ||
        key[0].Key !== 'PRI' || key[0].Null !== 'NO') {
        throw new Error('Unexpected legacy command key schema');
    }
    // A crash between DDL and initialization can only extend the grace period.
    await db.query('UPDATE game_v2_command_window SET legacy_since=GREATEST(UNIX_TIMESTAMP(),closed_through+1) ' +
        'WHERE id=1 AND legacy_since=0 AND legacy_archived=0');
    const [[state]] = await db.query<RowDataPacket[]>(
        'SELECT legacy_since,legacy_archived,(SELECT COUNT(*) FROM game_v2_command_legacy_key) AS actual_keys ' +
        'FROM game_v2_command_window WHERE id=1');
    if (!Number.isSafeInteger(state?.legacy_since) || state.legacy_since <= 0 ||
        !Number.isSafeInteger(state.legacy_archived) || state.legacy_archived !== state.actual_keys) {
        throw new Error('Legacy command keys do not match retention state');
    }
}

export async function installV2Tables() {
    const sql = fs.readFileSync(resolveServerPath('sql','003_v2_state.sql'),'utf8');
    for (const stmt of sql.split(';')) if (stmt.trim()) await getPool().query(stmt);
    const [parts]=await getPool().query<RowDataPacket[]>("SHOW COLUMNS FROM game_role_v2_state LIKE 'state_revision'");
    if (!parts.length) await getPool().query(fs.readFileSync(resolveServerPath('sql','004_reward_part_versions.sql'),'utf8'));
    await getPool().query(fs.readFileSync(resolveServerPath('sql','005_storage_migration.sql'),'utf8'));

    // Pre-existing expiry alone never authorizes deletion. NULL on historical
    // rows routes them to the separate, lossless key migration after a grace period.
    const [issued] = await getPool().query<RowDataPacket[]>(
        "SHOW COLUMNS FROM game_v2_command WHERE Field='gc_issued_at'");
    if (!issued.length) {
        await getPool().query(fs.readFileSync(resolveServerPath('sql','006_command_retention.sql'),'utf8'));
        await getPool().query('INSERT INTO game_v2_command_window(id,closed_through) VALUES (1,0) ' +
            'ON DUPLICATE KEY UPDATE id=id');
        // A crash before ALTER leaves the initial value at zero. A nonzero cutoff
        // alongside an older ledger indicates an inconsistent restore.
        const [[initial]] = await getPool().query<RowDataPacket[]>(
            'SELECT closed_through FROM game_v2_command_window WHERE id=1');
        if (initial?.closed_through !== 0) throw new Error('Command retention state does not match ledger');
        await getPool().query('ALTER TABLE game_v2_command ADD COLUMN gc_issued_at INT UNSIGNED NULL DEFAULT NULL, ' +
            'ADD INDEX idx_command_issued (gc_issued_at)');
    } else if (issued[0].Null !== 'YES' || issued[0].Default !== null ||
               !/^int(\(\d+\))? unsigned$/i.test(issued[0].Type)) {
        throw new Error('Unexpected command receipt schema');
    }
    // Never recreate a missing cutoff once deletable receipts have been enabled.
    const [window] = await getPool().query<RowDataPacket[]>('SELECT closed_through FROM game_v2_command_window WHERE id=1');
    if (window.length !== 1 || !Number.isSafeInteger(window[0].closed_through)) {
        throw new Error('Missing command retention state');
    }
    const [index] = await getPool().query<RowDataPacket[]>(
        "SHOW INDEX FROM game_v2_command WHERE Key_name='idx_command_issued'");
    if (index.length !== 1 || index[0].Column_name !== 'gc_issued_at' || !Number(index[0].Non_unique)) {
        throw new Error('Missing command retention index');
    }
    await installLegacyCommandKeys();
    // Remove only the redundant index shipped by the old prerelease.
    const [expiry] = await getPool().query<RowDataPacket[]>(
        "SHOW INDEX FROM game_v2_command WHERE Key_name='idx_expiry'");
    if (expiry.length === 1 && expiry[0].Column_name === 'expires_at' && Number(expiry[0].Non_unique) === 1 &&
        expiry[0].Index_type === 'BTREE' && expiry[0].Sub_part == null) {
        await getPool().query('ALTER TABLE game_v2_command DROP INDEX idx_expiry, ALGORITHM=INPLACE, LOCK=NONE');
    }
}

const DEFAULT_PLATFORMS = ['all', 'taptap_mini', 'wechat_mini', 'douyin_mini', 'dev'] as const;

export async function runMigrations(verifyStorage?: () => Promise<void>): Promise<void> {
    await preflightStorageUpgrade();
    const sqlFile = resolveServerPath('sql', '001_init_game_tables.sql');
    const rawSql = fs.readFileSync(sqlFile, 'utf8');
    const cleaned = rawSql
        .split(/\r?\n/)
        .filter(line => !line.trim().startsWith('--'))
        .join('\n');
    const statements = cleaned
        .split(/;\s*(?:\n|$)/)
        .map(s => s.trim())
        .filter(Boolean);

    const pool = getPool();
    for (const stmt of statements) {
        await pool.query(stmt);
    }
    await pool.query(fs.readFileSync(resolveServerPath('sql', '002_role_save_parts.sql'), 'utf8'));

    await installV2Tables();
    // Evolve existing game_role tables so old accounts keep name_set=1 while new accounts require naming
    const [roleCols] = await pool.query<RowDataPacket[]>(`SHOW COLUMNS FROM \`game_role\``);
    const roleColNames = new Set(roleCols.map(c => String(c.Field)));
    if (!roleColNames.has('name_set')) {
        await pool.query(
            `ALTER TABLE \`game_role\`
             ADD COLUMN \`name_set\` tinyint(3) unsigned NOT NULL DEFAULT '0' COMMENT '是否已完成角色取名 1：已取名 0：待取名'
             AFTER \`role_name\``
        );
        await pool.query(
            `UPDATE \`game_role\` SET \`name_set\` = 1 WHERE \`delete_time\` IS NULL AND \`role_name\` <> ''`
        );
    }
    if (!roleColNames.has('role_name_key')) {
        await pool.query(
            `ALTER TABLE \`game_role\`
             ADD COLUMN \`role_name_key\` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '全服唯一角色名索引键（未取名或已删除为NULL）'
             AFTER \`name_set\``
        );
        await pool.query(
            `UPDATE \`game_role\`
             SET \`role_name_key\` = \`role_name\`
             WHERE \`delete_time\` IS NULL AND \`name_set\` = 1 AND \`role_name\` <> ''`
        );
    }
    const [roleIndexes] = await pool.query<RowDataPacket[]>(
        `SHOW INDEX FROM \`game_role\` WHERE \`Key_name\` = 'uk_server_role_name_key'`
    );
    if (!roleIndexes.length) {
        // Safely clear duplicate role_name_key on any legacy rows (keeping earliest id) before adding unique index
        await pool.query(
            `UPDATE \`game_role\` r
             INNER JOIN (
                 SELECT \`server_id\`, \`role_name_key\`, MIN(\`id\`) AS \`keep_id\`
                 FROM \`game_role\`
                 WHERE \`role_name_key\` IS NOT NULL
                 GROUP BY \`server_id\`, \`role_name_key\`
                 HAVING COUNT(*) > 1
             ) dup ON r.\`server_id\` = dup.\`server_id\`
                  AND r.\`role_name_key\` = dup.\`role_name_key\`
                  AND r.\`id\` <> dup.\`keep_id\`
             SET r.\`role_name_key\` = NULL, r.\`name_set\` = 0`
        );
        await pool.query(
            `ALTER TABLE \`game_role\` ADD UNIQUE KEY \`uk_server_role_name_key\` (\`server_id\`, \`role_name_key\`)`
        );
    }

    const [historyIndexes] = await pool.query<RowDataPacket[]>(
        `SHOW INDEX FROM \`game_role_save_history\` WHERE \`Key_name\` = 'idx_role_id'`
    );
    if (!historyIndexes.length) {
        await pool.query(
            `ALTER TABLE \`game_role_save_history\` ADD KEY \`idx_role_id\` (\`role_id\`, \`id\`)`
        );
    }

    // Publish a new minimum version only after the startup storage conversion has succeeded.
    await verifyStorage?.();
    const now = nowUnix();
    for (const platform of DEFAULT_PLATFORMS) {
        await pool.execute(
            `INSERT IGNORE INTO \`game_version\`
             (\`platform\`, \`latest_version\`, \`min_version\`, \`build_hash\`, \`update_title\`, \`update_content\`,
              \`maintenance_status\`, \`maintenance_msg\`, \`status\`, \`create_time\`, \`update_time\`)
             VALUES (?, ?, ?, '', '版本更新提示', '游戏已更新版本，请重启游戏完成更新。',
                     0, '服务器正在维护升级，请稍后进入。', 1, ?, ?)`,
            [platform, LATEST_CLIENT_VERSION, MIN_SUPPORTED_CLIENT_VERSION, now, now]
        );
    }

    await pool.execute(
        `UPDATE \`game_version\`
         SET \`update_content\` = '游戏已更新版本，请重启游戏完成更新。', \`update_time\` = ?
         WHERE \`update_content\` IN ('游戏已发布新版本，请重新加载以继续游玩。', '游戏已更新新版本，请重启游戏完成更新。')`,
        [now]
    );

    // Automatically raise existing game_version rows below the server's required minimum version
    // (never downgrades rows already set to a higher version by operators).
    const [versionRows] = await pool.query<RowDataPacket[]>(
        `SELECT \`id\`, \`latest_version\`, \`min_version\` FROM \`game_version\``
    );
    for (const row of versionRows) {
        const curLatest = String(row.latest_version || '');
        const curMin = String(row.min_version || '');
        const nextLatest =
            compareSemver(curLatest, LATEST_CLIENT_VERSION) === -1 || !curLatest
                ? LATEST_CLIENT_VERSION
                : curLatest;
        const nextMin =
            compareSemver(curMin, MIN_SUPPORTED_CLIENT_VERSION) === -1 || !curMin
                ? MIN_SUPPORTED_CLIENT_VERSION
                : curMin;
        if (nextLatest !== curLatest || nextMin !== curMin) {
            await pool.execute(
                `UPDATE \`game_version\`
                 SET \`latest_version\` = ?, \`min_version\` = ?, \`update_time\` = ?
                 WHERE \`id\` = ?`,
                [nextLatest, nextMin, now, Number(row.id)]
            );
        }
    }

    const [annRows] = await pool.query<RowDataPacket[]>(
        `SELECT id FROM game_announcement ORDER BY status DESC, id DESC LIMIT 1`
    );
    if (!annRows.length) {
        await pool.execute(
            `INSERT INTO \`game_announcement\`
             (\`date_label\`, \`title\`, \`body\`, \`qq_group\`, \`status\`, \`create_time\`, \`update_time\`)
             VALUES (?, ?, ?, ?, 1, ?, ?)`,
            [
                DEFAULT_ANNOUNCEMENT.date,
                DEFAULT_ANNOUNCEMENT.title,
                DEFAULT_ANNOUNCEMENT.body,
                DEFAULT_ANNOUNCEMENT.qqGroup,
                now,
                now,
            ]
        );
    } else if (DEFAULT_ANNOUNCEMENT.date) {
        // Only replace stock notices. Preserve any custom announcement or disabled row.
        await pool.execute(
            `UPDATE game_announcement SET date_label = ?, title = ?, body = ?, qq_group = ?, update_time = ?
             WHERE id = ? AND status = 1 AND qq_group = '497397224' AND (
                (date_label = '12 月 8 日' AND title = '《小刀开天》第二轮测试开启'
                 AND SHA2(REPLACE(body, CHAR(13,10), CHAR(10)), 256) IN (?, ?))
                OR (date_label = '12 月 11 日' AND title = '《小刀开天》更新公告'
                 AND SHA2(REPLACE(body, CHAR(13,10), CHAR(10)), 256) = ?))`,
            [DEFAULT_ANNOUNCEMENT.date, DEFAULT_ANNOUNCEMENT.title, DEFAULT_ANNOUNCEMENT.body,
             DEFAULT_ANNOUNCEMENT.qqGroup, now, annRows[0].id,
             '7c02e6cfcafbed98399201dbda061f3f9d32ac0863bf396f95b6dc5b776c8ec3',
             '34d0c960bed1177c29bf82e0760200b2d4f6c563b019d40e1908c127bc00611a',
             '6f09ea7d058a5a29586cbc5fc1d8871c9074ffa4b3dfdb0cc499374b9cfb1ee5']
        );
    }
}

if (require.main === module) {
    runMigrations()
        .then(async () => {
            console.log('MySQL xdkt game_* tables initialized successfully.');
            await closePool();
        })
        .catch(async err => {
            console.error('Migration failed:', err);
            await closePool();
            process.exit(1);
        });
}
