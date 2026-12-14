const assert = require('node:assert/strict');
const {test} = require('node:test');
const {checkBinlog, reportBinlog, startBinlogCheck} = require('../src/binlogCheck');

const variables = "SHOW GLOBAL VARIABLES WHERE Variable_name IN " +
    "('log_bin','expire_logs_days','binlog_expire_logs_seconds','binlog_expire_logs_auto_purge')";
const files = 'SHOW BINARY LOGS';
const denied = new Error('private-database: permission denied');
const logs = [{Log_name: 'private-log.000001', File_size: '1048576'}, {File_size: 524288}];

function mockPool(settings, list = logs) {
    return {
        settings, list, statements: [], released: 0,
        async getConnection() {
            const pool = this;
            return {
                async query(options) {
                    pool.statements.push(options);
                    if (options.sql === variables) {
                        if (pool.settings instanceof Error) throw pool.settings;
                        return [Object.entries(pool.settings).map(([Variable_name, Value]) => ({Variable_name, Value}))];
                    }
                    if (options.sql !== files) throw new Error('unexpected SQL');
                    if (pool.list instanceof Error) throw pool.list;
                    return [pool.list];
                },
                release() { pool.released++; }
            };
        }
    };
}

function logger() {
    const events = [];
    return {
        events,
        info(message) { events.push(['info', message]); },
        warn(message) { events.push(['warn', message]); }
    };
}

async function verify(settings, expected, level, pattern, list = logs) {
    const pool = mockPool(settings, list);
    const report = await checkBinlog(pool);
    assert.deepEqual(report, expected);
    const queries = ['off', 'unknown'].includes(expected.state) ? [variables] : [variables, files];
    assert.deepEqual(pool.statements, queries.map(sql => ({sql, timeout: 3000})));
    assert.equal(pool.released, 1);
    const log = logger();
    reportBinlog(log, report);
    assert.equal(log.events.length, 1);
    assert.equal(log.events[0][0], level);
    assert.match(log.events[0][1], pattern);
    assert.doesNotMatch(log.events[0][1], /private-/);
}

test('disabled binlog never requests the file list', async () => {
    await verify({log_bin: 'OFF', expire_logs_days: '0'}, {state: 'off'}, 'info', /未开启/);
    await verify({LOG_BIN: 0}, {state: 'off'}, 'info', /未开启/);
});

test('5.7 reads days, sums file sizes and warns when retention is unlimited', async () => {
    await verify({log_bin: 'ON', expire_logs_days: '7'},
        {state: 'configured', seconds: 604800, bytes: 1572864}, 'info', /7 天.*1\.50 MiB/);
    await verify({log_bin: 1, expire_logs_days: '0'},
        {state: 'no-expiry', bytes: 1572864}, 'warn', /未设置.*磁盘/);
});

test('8.x uses the active time unit and gives priority to the automatic purge switch', async () => {
    const base = {log_bin: 'ON', binlog_expire_logs_seconds: '7200', binlog_expire_logs_auto_purge: 'ON'};
    for (const settings of [base, {...base, expire_logs_days: 0}]) {
        await verify(settings, {state: 'configured', seconds: 7200, bytes: 1572864}, 'info', /2 小时/);
    }
    await verify({...base, binlog_expire_logs_seconds: 0, expire_logs_days: 3},
        {state: 'configured', seconds: 259200, bytes: 1572864}, 'info', /3 天/);
    await verify({...base, binlog_expire_logs_auto_purge: 'OFF'},
        {state: 'purge-off', bytes: 1572864}, 'warn', /开关已关闭/);
    await verify({...base, binlog_expire_logs_seconds: 0},
        {state: 'no-expiry', bytes: 1572864}, 'warn', /未设置/);
});

test('unknown or unreadable settings never produce an all-clear message', async () => {
    const on = {log_bin: 'ON'};
    for (const value of [denied, {}, on, {...on, expire_logs_days: '-1'},
        {...on, expire_logs_days: 7, binlog_expire_logs_auto_purge: '?'},
        {...on, expire_logs_days: 1, binlog_expire_logs_seconds: 2}]) {
        await verify(value, {state: 'unknown'}, 'warn', /未能确认/);
    }
    assert.deepEqual(await checkBinlog({async getConnection() { throw denied; }}), {state: 'unknown'});
});

test('unavailable sizes preserve the policy without leaking file names or errors', async () => {
    for (const list of [denied, [], [{File_size: null}], [{File_size: Number.MAX_SAFE_INTEGER}, ...logs]]) {
        await verify({log_bin: 'ON', expire_logs_days: 1},
            {state: 'configured', seconds: 86400}, 'warn', /1 天.*未能读取/, list);
    }
    await verify({log_bin: 'ON', expire_logs_days: 0}, {state: 'no-expiry'}, 'warn', /未设置.*未能读取/, denied);
});

test('poll at startup and hourly, report changes, and cancel on shutdown', async t => {
    let timer;
    t.mock.method(global, 'setTimeout', (fn, ms) => {
        timer = {fn, ms, unref() { this.unreferenced = true; }};
        return timer;
    });
    t.mock.method(global, 'clearTimeout', token => { if (token === timer) timer = undefined; });
    const pool = mockPool({log_bin: 'ON', expire_logs_days: 7});
    const log = logger();
    const stop = startBinlogCheck(log, pool);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(timer.ms, 3600000);
    assert.equal(timer.unreferenced, true);
    pool.list = [{File_size: 40}];
    await timer.fn();
    assert.equal(log.events.length, 1);
    pool.settings.expire_logs_days = 0;
    await timer.fn();
    pool.settings = denied;
    await timer.fn();
    pool.settings = {log_bin: 'OFF'};
    await timer.fn();
    assert.deepEqual(log.events.map(([level]) => level), ['info', 'warn', 'warn', 'info']);
    assert.equal(pool.released, 5);
    stop();
    assert.equal(timer, undefined);
});

test('a pending check does not start a new timer or log after shutdown', async () => {
    const pool = mockPool({log_bin: 'OFF'});
    const log = logger();
    const stop = startBinlogCheck(log, pool);
    stop();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(pool.released, 1);
    assert.deepEqual(log.events, []);
});
