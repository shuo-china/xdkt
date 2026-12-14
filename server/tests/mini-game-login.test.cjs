// Run with node --require tsx/cjs tests/mini-game-login.test.cjs from server/.
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const Module = require('node:module');
const mysql = require('mysql2/promise');
const fastify = require('fastify');
const { serverConfig } = require('../src/config.ts');
const { getPool, closePool } = require('../src/db.ts');
const { registerRoutes } = require('../src/routes.ts');
const { runMigrations } = require('../src/migrate.ts');
const { PROD_SERVER_HTTP_ORIGIN } = require('../../Project/assets/scripts/OnlineConfig.ts');

const load = Module._load;
let OnlineSaveSession;
try {
    // The session imports the Cocos announcement renderer. This test needs only its data reader.
    Module._load = function(id, ...args) { return id === 'cc' ? {} : load.call(this, id, ...args); };
    ({ OnlineSaveSession } = require('../../Project/assets/scripts/OnlineSaveSession.ts'));
} finally { Module._load = load; }

async function run() {
    assert.ok(['localhost', '127.0.0.1', '::1'].includes(serverConfig.db.host), 'local test database required');
    const schema = 'mini_login_test_' + randomBytes(8).toString('hex');
    const admin = await mysql.createConnection(serverConfig.db);
    const app = fastify();
    let created = false;
    try {
        await admin.query('CREATE DATABASE ?? CHARACTER SET utf8mb4', [schema]);
        created = true;
        serverConfig.db.database = schema;
        await runMigrations();
        await registerRoutes(app);
        Object.assign(serverConfig.wechatMini, { appId: 'test-wechat', secret: 'test-wx-secret' });
        Object.assign(serverConfig.douyinMini, { appId: 'test-douyin', secret: 'test-tt-secret' });
        Object.assign(serverConfig.tap, { miniAppId: 'test-tap', miniAppSecret: 'test-tap-secret' });
        const codes = new Map();
        let sequence = 0;
        let account = 'first';
        let rejectCode = false;
        const realNow = Date.now;
        let simulateFastDevice = false;
        global.fetch = async (url, init) => {
            if (typeof url === 'string') {
                const target = new URL(url);
                assert.equal(target.origin, PROD_SERVER_HTTP_ORIGIN);
                const res = await app.inject({ method: init.method, url: target.pathname, payload: init.body, headers: init.headers });
                // Advance only the client clock, after the login response was built.
                if (simulateFastDevice && target.pathname.endsWith('/auth/login')) {
                    Date.now = () => realNow() + 2 * 86400000;
                }
                return new Response(res.payload, { status: res.statusCode });
            }
            if (url.origin === 'https://cloud-miniapp.tapapis.cn') {
                const code = url.searchParams.get('js_code');
                const openid = codes.get(code);
                assert.ok(codes.delete(code), 'TapTap must exchange the current login code');
                return Response.json(rejectCode ? { errcode: 1 } : { data: { openid } });
            }
            const wx = url.origin === 'https://api.weixin.qq.com';
            assert.equal(url.href.split('?')[0], wx ? 'https://api.weixin.qq.com/sns/jscode2session'
                : 'https://minigame.zijieapi.com/mgplatform/api/apps/jscode2session');
            assert.equal(init.method, 'GET');
            assert.equal(url.searchParams.get('appid'), wx ? 'test-wechat' : 'test-douyin');
            assert.equal(url.searchParams.get('secret'), wx ? 'test-wx-secret' : 'test-tt-secret');
            if (wx) assert.equal(url.searchParams.get('grant_type'), 'authorization_code');
            const code = url.searchParams.get(wx ? 'js_code' : 'code');
            const openid = codes.get(code);
            assert.ok(codes.delete(code), 'single-use platform code');
            return Response.json(rejectCode ? { errcode: 40029 } :
                { error: 0, openid, unionid: openid, session_key: 'private-session-key' });
        };
        const host = {
            login({ success }) {
                const code = 'temporary-' + (++sequence);
                codes.set(code, account);
                success({ code });
            },
            request({ url, method, data, header, success, fail, complete }) {
                const target = new URL(url);
                assert.equal(target.origin, PROD_SERVER_HTTP_ORIGIN);
                void app.inject({ method, url: target.pathname, payload: data, headers: header })
                    .then(res => {
                        assert.doesNotMatch(res.body, /private-session-key|test-wx-secret|test-tt-secret/);
                        success({ statusCode: res.statusCode, data: res.body });
                    }).catch(fail).finally(complete);
                return { abort() {} };
            },
        };
        const browser = {
            getItem() { throw new Error('must not resume a device-wide login token'); },
            setItem() { assert.fail('unexpected token persistence'); },
        };
        async function open() {
            const session = new OnlineSaveSession({ browser, validate: JSON.parse });
            await session.open();
            return session;
        }
        global.wx = host;
        const first = await open();
        assert.equal(first.platform, 'wechat_mini');
        assert.equal(first.needsRoleName, true);
        await first.submitRoleName('微信玩家');
        const returning = await open();
        assert.equal(returning.userId, first.userId);
        assert.equal(returning.nickname, '微信玩家');
        assert.equal(returning.needsRoleName, false);
        account = 'second';
        assert.notEqual((await open()).userId, first.userId);
        account = 'first';
        rejectCode = true;
        await assert.rejects(open, /微信登录凭证校验失败/);
        rejectCode = false;
        delete global.wx;
        global.tt = host;
        const douyin = await open();
        assert.equal(douyin.platform, 'douyin_mini');
        assert.notEqual(douyin.userId, first.userId);
        assert.equal((await open()).userId, douyin.userId);
        delete global.tt;
        global.tap = host;
        global.window = { location: new URL(PROD_SERVER_HTTP_ORIGIN) };
        const tapFirst = await open();
        await tapFirst.submitRoleName('登录玩家');
        const legacyResume = await app.inject({ method: 'POST', url: '/api/v1/auth/login',
            payload: { platform: 'taptap_mini', token: tapFirst.token, clientVersion: tapFirst.clientVersion } });
        assert.equal(legacyResume.statusCode, 401);
        assert.equal(legacyResume.json().errorCode, 'PLATFORM_LOGIN_REQUIRED');
        account = 'second';
        const tapSecond = await open();
        assert.notEqual(tapSecond.userId, tapFirst.userId);
        account = 'first';
        await getPool().query("INSERT INTO game_gift_code(code,gold,yuanbao) VALUES('clockqa',91,7)");
        try {
            simulateFastDevice = true;
            const tapReturn = await open();
            assert.equal(tapReturn.userId, tapFirst.userId);
            assert.equal(tapReturn.nickname, '登录玩家');
            assert.ok(Math.abs(tapReturn.commandTimeOffsetMs + 2 * 86400000) < 10000);
            const calls = [];
            // Lose the ACK after a real commit, then use the normal client HTTP fallback.
            const send = async (...args) => {
                Date.now = realNow;
                const response = await tapReturn.sendActionViaHttp(...args);
                calls.push({id:args[2], replayed:!!response.replayed, gold:response.gold});
                return response;
            };
            const client = Object.assign(Object.create(tapReturn), {
                ws:{readyState:1}, sendActionViaHttp:send,
                async sendActionViaWebSocket(...args) { await send(...args); throw Error('lost ACK'); },
            });
            await client.executeRoleAction('redeem_gift_code', {code:'clockqa'});
            assert.equal(calls.length,2);
            assert.deepEqual(calls.map(r=>r.replayed),[false,true]);
            assert.equal(calls[0].id,calls[1].id);
            assert.equal(calls[0].gold,calls[1].gold);
            assert.equal((await getPool().query('SELECT COUNT(*) n FROM game_gift_redemption'))[0][0].n,1);
            console.log('PASS TapTap two-day device skew, lost ACK and one gift after HTTP fallback');
        } finally { Date.now = realNow; simulateFastDevice = false; }
        rejectCode = true;
        await assert.rejects(open, /TapTap 登录凭证校验失败/);
        assert.equal(codes.size, 0);
        console.log('PASS: TapTap A/B/A switch, returning role and rejected live credential');
        console.log('PASS: WeChat first login, naming, returning role, account switch, rejected code, and Douyin account isolation');
    } finally {
        await app.close();
        await closePool();
        if (created) await admin.query('DROP DATABASE ??', [schema]);
        await admin.end();
    }
}

run().catch(err => { console.error(err); process.exitCode = 1; });
