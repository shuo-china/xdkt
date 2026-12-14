import type { Pool, RowDataPacket } from 'mysql2/promise';
import { closePool, getPool } from './db';

// The binary log belongs to the whole MySQL instance, including other applications.
// Both statements are read-only. Never request a privilege change or print file names.
const SETTINGS = "SHOW GLOBAL VARIABLES WHERE Variable_name IN " +
    "('log_bin','expire_logs_days','binlog_expire_logs_seconds','binlog_expire_logs_auto_purge')";
const HOUR = 60 * 60 * 1000;
const DAY_SECONDS = 86400;
type Logger = Pick<Console, 'info' | 'warn'>;
type State = 'off' | 'configured' | 'no-expiry' | 'purge-off' | 'unknown';
type Report = { state: State; seconds?: number; bytes?: number };

function nonnegative(value: unknown): number | undefined {
    if (!/^\d+$/.test(String(value))) return undefined;
    const n = Number(value);
    return Number.isSafeInteger(n) ? n : undefined;
}

function policy(rows: RowDataPacket[]): Report {
    const vars = new Map(rows.map(row => [String(row.Variable_name).toLowerCase(), String(row.Value)]));
    const logging = vars.get('log_bin')?.toUpperCase();
    if (logging === 'OFF' || logging === '0') return {state: 'off'};
    if (logging !== 'ON' && logging !== '1') return {state: 'unknown'};
    const purge = vars.get('binlog_expire_logs_auto_purge')?.toUpperCase();
    if (purge === 'OFF' || purge === '0') return {state: 'purge-off'};
    if (purge !== undefined && purge !== 'ON' && purge !== '1') return {state: 'unknown'};

    // MySQL 5.7 reports days, 8.0 may expose both variables, 8.4 reports seconds.
    const days = nonnegative(vars.get('expire_logs_days'));
    const seconds = nonnegative(vars.get('binlog_expire_logs_seconds'));
    if ((days === undefined && seconds === undefined) ||
        (vars.has('expire_logs_days') && days === undefined) ||
        (vars.has('binlog_expire_logs_seconds') && seconds === undefined) ||
        (days && seconds && days * DAY_SECONDS !== seconds)) return {state: 'unknown'};
    const lifetime = seconds || (days ?? 0) * DAY_SECONDS;
    if (!Number.isSafeInteger(lifetime)) return {state: 'unknown'};
    return lifetime ? {state: 'configured', seconds: lifetime} : {state: 'no-expiry'};
}

export async function checkBinlog(pool?: Pick<Pool, 'getConnection'>): Promise<Report> {
    try {
        const connection = await (pool ?? getPool()).getConnection();
        try {
            const [rows] = await connection.query<RowDataPacket[]>({sql: SETTINGS, timeout: 3000});
            const report = policy(rows);
            if (report.state === 'off' || report.state === 'unknown') return report;
            try {
                const [files] = await connection.query<RowDataPacket[]>({sql: 'SHOW BINARY LOGS', timeout: 3000});
                let total = 0;
                for (const file of files) {
                    const bytes = nonnegative(file.File_size);
                    if (bytes === undefined || !Number.isSafeInteger(total + bytes)) return report;
                    total += bytes;
                }
                if (files.length) report.bytes = total;
            } catch {
                // An account may read variables without permission to list log files.
            }
            return report;
        } finally {
            connection.release();
        }
    } catch {
        return {state: 'unknown'};
    }
}

function duration(seconds: number): string {
    if (seconds % DAY_SECONDS === 0) return (seconds / DAY_SECONDS) + ' 天';
    if (seconds % 3600 === 0) return (seconds / 3600) + ' 小时';
    return seconds + ' 秒';
}

export function reportBinlog(log: Logger, report: Report): void {
    const prefix = '[MySQL binlog 只读检查] ';
    if (report.state === 'unknown') {
        log.warn(prefix + '未能确认日志保留设置，请核对数据库连接和读取权限。');
        return;
    }
    if (report.state === 'off') {
        log.info(prefix + '当前实例未开启二进制日志，无新增 binlog。请确认备份能满足恢复需求。');
        return;
    }
    const size = report.bytes === undefined ? '未能读取 binlog 总大小，可能没有查看日志列表的权限。'
        : '整个实例的 binlog 共 ' + (report.bytes / 1048576).toFixed(2) + ' MiB。';
    if (report.state === 'configured' && report.seconds) {
        const message = prefix + '已设置自动过期，保留期为 ' + duration(report.seconds) + '。' + size;
        if (report.bytes === undefined) log.warn(message);
        else log.info(message);
        return;
    }
    const reason = report.state === 'purge-off' ? '自动清理开关已关闭' : '未设置自动过期时间';
    log.warn(prefix + '二进制日志已开启，' + reason + '，日志可能持续占用磁盘。' + size +
        '请核对其他业务的备份、同步和清理安排。');
}

// Never hold up service startup. Recheck after a database restart or policy change.
export function startBinlogCheck(log: Logger, pool?: Pick<Pool, 'getConnection'>): () => void {
    let stopped = false;
    let timer: NodeJS.Timeout | undefined;
    let previous: string | undefined;
    async function poll() {
        const report = await checkBinlog(pool);
        if (stopped) return;
        const key = [report.state, report.seconds, report.bytes !== undefined].join('/');
        if (key !== previous) reportBinlog(log, report);
        previous = key;
        timer = setTimeout(poll, HOUR);
        timer.unref();
    }
    void poll();
    return () => {
        stopped = true;
        clearTimeout(timer);
    };
}

// A one-off check must not start the game, run schema migrations or open a listener.
if (require.main === module) {
    checkBinlog().then(report => {
        reportBinlog(console, report);
        if (report.state === 'unknown') process.exitCode = 1;
    }).finally(closePool);
}
