// Count real HTTP/1.1 responses, including headers and compressed chunk framing.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const zlib = require('node:zlib');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');

const project = path.resolve(__dirname, '..');
const release = process.argv[2];
assert.match(release, /^[a-f0-9]{16}$/);
const root = path.join(project, 'build/mobile-web', release);
const reportDir = path.join(project, 'reports/h5-download-budget', release);
const prefix = '/v/' + release + '/';
const limit = 100_000_000;
const bodyTarget = 95_000_000;
const routesFile = path.join(root, 'content-routes.json');
const routes = fs.existsSync(routesFile) ? JSON.parse(fs.readFileSync(routesFile, 'utf8')) : null;

function playerUrl(file) {
    const name = file.split(path.sep).join('/');
    if (routes && /^assets\/[^/]+\/(?:native|import)\//.test(name))
        return '/v/0000000000000000/' + (routes.overrides[name] || name);
    if (routes && name.startsWith('startup/')) return '/v/0000000000000000/' + name;
    if (routes && name.startsWith('cocos-js/'))
        return '/v/0000000000000000/' + routes.engine + '/' + name.slice('cocos-js/'.length);
    return prefix + (name === 'index.html' ? '' : name);
}

function get(url, encoding, agent) {
    return new Promise((resolve, reject) => {
        let socket, start;
        const req = http.get(url, { headers: { 'Accept-Encoding': encoding }, agent }, res => {
            const chunks = [];
            res.on('data', chunk => chunks.push(chunk));
            res.on('error', reject);
            res.on('end', () => resolve({ body: Buffer.concat(chunks), wire: socket.bytesRead - start,
                headers: res.headers, status: res.statusCode }));
        });
        req.on('socket', connection => { socket = connection; start = socket.bytesRead; });
        req.setTimeout(30000, () => req.destroy(Error('HTTP timeout ' + url)));
        req.on('error', reject);
    });
}

async function sweep(origin, files, encoding) {
    const agent = new http.Agent({ keepAlive: true, maxSockets: 6 });
    const counts = { files: files.length, encodedFiles: 0, diskBytes: 0, bodyBytes: 0, responseBytes: 0 };
    try {
        const entry = await get(origin + '/', encoding, agent);
        assert.equal(entry.status, 302);
        assert.equal(entry.headers.location, prefix);
        counts.responseBytes = entry.wire;
        counts.bodyBytes = entry.body.length;
        const queue = files.values();
        async function worker() {
            for (const file of queue) {
                const route = playerUrl(file).split('/').map(encodeURIComponent).join('/');
                const res = await get(origin + route, encoding, agent);
                assert.equal(res.status, 200, file);
                const original = fs.readFileSync(path.join(root, file));
                const codec = res.headers['content-encoding'];
                if (codec) {
                    assert.equal(codec, encoding, file);
                    counts.encodedFiles++;
                }
                const decoded = codec === 'gzip' ? zlib.gunzipSync(res.body) :
                    codec === 'br' ? zlib.brotliDecompressSync(res.body) : res.body;
                assert(decoded.equals(original), 'Incorrect HTTP representation ' + file);
                assert(res.wire > res.body.length, 'Missing response headers ' + file);
                counts.diskBytes += original.length;
                counts.bodyBytes += res.body.length;
                counts.responseBytes += res.wire;
            }
        }
        await Promise.all(Array.from({ length: 6 }, worker));
        assert(counts.encodedFiles > 0, 'Compression was never negotiated');
        return counts;
    } finally {
        agent.destroy();
    }
}

function run(program, args, env) {
    const result = spawnSync(program, args, { cwd: project, env, stdio: 'inherit', windowsHide: true });
    if (result.error) throw result.error;
    if (result.status !== 0) throw Error(program + ' ' + args.join(' ') + ' failed with ' + result.status);
}

async function main() {
    const env = { ...process.env, DEMO_RELEASE: release, HOST: '127.0.0.1', PORT: '0' };
    delete env.DEMO_BUILD_ROOT;
    const live = process.argv.includes('--live');
    const server = live ? null : spawn(process.execPath, [path.join(__dirname, 'serve.cjs')], { env, windowsHide: true });
    try {
        const origin = live ? 'http://127.0.0.1:9400' : await new Promise((resolve, reject) => {
            server.once('error', reject);
            server.once('exit', code => reject(Error('Candidate server exited ' + code)));
            server.stdout.once('data', line => resolve(new URL(line.toString().trim().split(' ').at(-1)).origin));
        });
        fs.mkdirSync(reportDir, { recursive: true });
        const files = fs.readdirSync(root, { recursive: true }).filter(f => !f.endsWith('.gz') && !f.endsWith('.br') && fs.statSync(path.join(root, f)).isFile());
        const result = { release, origin, limit, bodyTarget };
        for (const encoding of ['gzip', 'br']) {
            const stats = await sweep(origin, files, encoding);
            result[encoding] = stats;
            console.log(encoding, JSON.stringify(stats));
        }
        fs.writeFileSync(path.join(reportDir, live ? 'live-http.json' : 'http.json'), JSON.stringify(result, null, 2));
        if (process.argv.includes('--baseline')) return;
        for (const stats of [result.gzip, result.br]) {
            assert(stats.responseBytes < limit, 'Full H5 download exceeds 100 MB');
            if (routes) assert(stats.bodyBytes <= bodyTarget, 'Download body exceeds 95 MB');
        }
        if (process.argv.includes('--review')) {
            const qa = { ...env, QA_URL: origin + '/', MOBILE_QA_OUTPUT: reportDir,
                EXPECTED_ATLASES: String(files.filter(f => f.endsWith('.atlas')).length) };
            if (routes) {
                run(process.env.PYTHON || 'python', ['-X', 'utf8', 'tools/mobile-player-assets-test.py', root, '--report', reportDir], qa);
                const pointer = path.join(root, '../current.json');
                const previous = fs.existsSync(pointer) ? JSON.parse(fs.readFileSync(pointer,'utf8')).release : null;
                const first = previous && /^[a-f0-9]{16}$/.test(previous) &&
                    fs.existsSync(path.join(root, '..', previous, 'content-routes.json')) ? previous : release;
                run(process.execPath, ['tools/mobile-cross-release-test.cjs', first, release], qa);
                run(process.execPath, ['tools/mobile-startup-recovery-test.cjs'], qa);
            }
            for (const script of ['mobile-loading-test.cjs', 'mobile-streaming-test.cjs']) {
                run(process.execPath, [path.join(__dirname, script)], qa);
            }
            for (const width of ['390', '1280']) {
                for (const reference of [false, true]) {
                    const args = ['tools/mobile-performance-test.cjs', '--budget-review'];
                    if (reference) args.push('--original-art');
                    run(process.execPath, args, { ...qa, QA_WIDTH: width,
                        MOBILE_QA_OUTPUT: path.join(reportDir, reference ? 'original' : 'player') });
                }
            }
            run(process.env.PYTHON || 'python', ['-X', 'utf8', 'tools/mobile-budget-comparison.py', reportDir], qa);
            fs.writeFileSync(path.join(reportDir,'review-passed.json'),JSON.stringify({release, verifiedAt:new Date().toISOString()}));
        }
    } finally {
        if (server && server.exitCode === null && server.pid) {
            const stopped = once(server, 'close');
            server.kill();
            await stopped;
        }
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
