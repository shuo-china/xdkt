// Injected into Creator's player after SystemJS, before the first import.
function configurePlayerContent(routes, importMapPath, importMap) {
    const releaseBase = new URL('./', document.baseURI);
    const shared = Boolean(routes.engine) && /^\/v\/[0-9a-f]{16}\/$/.test(releaseBase.pathname);
    const contentBase = '/v/0000000000000000/';
    const importBase = new URL(importMapPath, releaseBase);
    for (const [key, value] of Object.entries(importMap.imports)) {
        const local = new URL(value, importBase);
        if (shared && key === 'cc') {
            const engineBase = new URL('cocos-js/', releaseBase);
            if (!local.href.startsWith(engineBase.href)) throw Error('Unexpected engine entry');
            importMap.imports[key] = contentBase + routes.engine + '/' + local.href.slice(engineBase.href.length);
        } else {
            importMap.imports[key] = local.href;
        }
    }
    if (shared) {
        // Creator resolves script packages relative to the engine's module URL.
        // Keep application chunks and bundle scripts pinned to the page's release.
        const engineBase = new URL(contentBase + routes.engine + '/', location.origin);
        for (const folder of ['src/', 'assets/']) {
            const moduleBase = new URL('../' + folder, engineBase).href;
            importMap.imports[moduleBase] = new URL(folder, releaseBase).href;
        }
    }
    const element = document.createElement('script');
    element.type = 'systemjs-importmap';
    element.textContent = JSON.stringify(importMap);
    document.head.appendChild(element);

    return async function startPlayer(entry) {
        const engine = await System.import('cc');
        const imports = new Map();
        const files = new Map();
        const localUrls = new Map();
        function contentUrl(path) {
            return new URL(shared ? contentBase + (routes.overrides[path] || path) : path, releaseBase).href;
        }
        function localUrl(path) {
            if (!localUrls.has(path)) {
                const blob = files.get(path) || new Blob([imports.get(path)], {type: 'application/json'});
                // Creator uses the original basename for font families and media extensions.
                const url = URL.createObjectURL(blob) + '#/' + encodeURIComponent(path.slice(path.lastIndexOf('/') + 1));
                localUrls.set(path, url);
                imports.delete(path);
                files.delete(path);
            }
            return localUrls.get(path);
        }
        // Some WebViews leave storage operations or even a response body pending forever.
        // Network readers renew the deadline whenever bytes arrive.
        function withDeadline(ms, operation, onTimeout) {
            let timer, active = true;
            return new Promise((resolve, reject) => {
                function finish(callback, value) {
                    if (!active) return;
                    active = false;
                    clearTimeout(timer);
                    callback(value);
                }
                function touch(delay = ms) {
                    if (!active) return false;
                    clearTimeout(timer);
                    timer = setTimeout(() => {
                        finish(reject, Error('Startup operation timed out'));
                        if (onTimeout) onTimeout();
                    }, delay);
                    return true;
                }
                touch();
                Promise.resolve().then(() => operation(touch)).then(
                    value => finish(resolve, value), error => finish(reject, error));
            });
        }
        async function fetchBlob(url, cacheMode, onBytes) {
            const controller = typeof AbortController === 'function' ? new AbortController() : null;
            let reader;
            function abort() {
                if (controller) controller.abort();
                if (reader) reader.cancel().catch(() => {});
            }
            try {
                return await withDeadline(15000, async touch => {
                    const fetchOptions = {cache: cacheMode};
                    if (controller) fetchOptions.signal = controller.signal;
                    const response = await fetch(url, fetchOptions);
                    if (!touch()) throw Error('Expired game resource request');
                    if (!response.ok) throw Error('Game resource ' + response.status + ': ' + url);
                    if (!response.body || typeof response.body.getReader !== 'function' || typeof ReadableStream !== 'function') {
                        touch(60000);
                        return response.blob();
                    }
                    reader = response.body.getReader();
                    let size = 0;
                    // Let the browser spool the body to blob storage. Holding every chunk in JS
                    // and building a Blob from them can exhaust a mobile renderer's blob quota.
                    const stream = new ReadableStream({
                        async pull(output) {
                            const chunk = await reader.read();
                            if (chunk.done) { output.close(); return; }
                            if (chunk.value && chunk.value.byteLength) {
                                if (!touch()) throw Error('Expired game resource response');
                                size += chunk.value.byteLength;
                                onBytes(size);
                            }
                            output.enqueue(chunk.value);
                        },
                        cancel: reason => reader.cancel(reason),
                    });
                    return new Response(stream, {headers: {'Content-Type': response.headers.get('Content-Type') || ''}}).blob();
                }, abort);
            } catch (error) {
                abort();
                throw error;
            }
        }
        async function retry(operation) {
            for (let attempt = 0; ; attempt++) {
                try { return await operation(); }
                catch (error) {
                    if (attempt === 2) throw error;
                    if (window.gameLoading && window.gameLoading.retryingResources) window.gameLoading.retryingResources();
                    await new Promise(resolve => setTimeout(resolve, attempt === 0 ? 400 : 1200));
                }
            }
        }
        async function prepare(progress) {
            let percent = -1, lastReport = 0;
            const bypass = new Set();
            function report(value, detail) {
                const next = Math.floor(value);
                const now = Date.now();
                if (next > percent || now - lastReport >= 5000) {
                    lastReport = now;
                    if (window.gameLoading && window.gameLoading.resourceDetail) window.gameLoading.resourceDetail(detail || '');
                    progress(percent = Math.max(next, percent));
                }
            }
            async function fetchAndRead(url, onBytes, read) {
                return retry(async () => {
                    try {
                        const blob = await fetchBlob(url, bypass.has(url) ? 'reload' : 'force-cache', onBytes);
                        return await read(blob);
                    } catch (error) {
                        bypass.add(url);
                        throw error;
                    }
                });
            }
            async function waitForPlayer(message, error) {
                if (!window.gameLoading || !window.gameLoading.waitForResourceRetry) throw error;
                await window.gameLoading.waitForResourceRetry(message);
            }
            const manifestDetail = '正在加载资源清单…';
            report(0, manifestDetail);
            let index;
            while (!index) {
                try {
                    index = await fetchAndRead(new URL(routes.startup, releaseBase).href,
                        bytes => report(Math.min(2, Math.ceil(2 * bytes / routes.startupBytes)), manifestDetail),
                        async blob => {
                            const data = await new Response(blob).json();
                            if (!data || !data.files || !data.packs) throw Error('Invalid startup index');
                            return data;
                        });
                } catch (error) { await waitForPlayer('资源清单下载失败', error); }
            }
            report(2, '正在检查本地资源缓存…');
            let cache;
            async function optionalCache(operation) {
                try { return await withDeadline(2000, operation); }
                catch (_cacheError) { cache = null; }
            }
            const stored = await optionalCache(async () => {
                if (!window.caches || typeof window.caches.open !== 'function') return null;
                const store = await window.caches.open('project-game-assets:' + (shared ? contentBase : releaseBase.pathname));
                return {store, urls: new Set((await store.keys()).map(request => request.url))};
            });
            cache = stored ? stored.store : null;
            const entries = Object.entries(index.packs).concat(Object.entries(index.files));
            const total = entries.reduce((sum, [, size]) => sum + size, 0);
            const completed = new Set();
            const received = new Map();
            let bytes = 0;
            async function load(path, size) {
                const url = contentUrl(path);
                // A public manifest key, not the resolved request URL or its query string.
                const basename = path.split('/').pop();
                const shortName = basename.length > 28 ? basename.slice(0, 12) + '…' + basename.slice(-11) : basename;
                const detail = /^[a-zA-Z0-9_.-]{1,72}$/.test(basename)
                    ? '正在读取：' + shortName : '正在读取游戏资源…';
                function count(value) {
                    const previous = received.get(path) || 0;
                    if (value > size) throw Error('Unexpected game resource size: ' + path);
                    if (value > previous) {
                        received.set(path, value);
                        bytes += value - previous;
                    }
                    report(2 + 96 * bytes / total, detail);
                }
                async function install(blob) {
                    if (blob.size !== size) throw Error('Incomplete game resource: ' + path);
                    if (path in index.packs) {
                        const pack = await new Response(blob).json();
                        for (const [key, json] of Object.entries(pack)) imports.set(key, json);
                    } else {
                        files.set(path, blob);
                    }
                    return blob;
                }
                let blob;
                if (cache && stored.urls.has(url)) {
                    blob = await optionalCache(async () => {
                        const hit = await cache.match(url);
                        return hit ? hit.blob() : null;
                    });
                    if (blob) {
                        try { await install(blob); }
                        catch (_installError) { blob = null; bypass.add(url); }
                    }
                }
                if (!blob) {
                    blob = await fetchAndRead(url, count, install);
                    if (cache) await optionalCache(() => cache.put(url, new Response(blob)));
                }
                count(size);
                completed.add(path);
            }
            while (completed.size < entries.length) {
                // Let the other workers finish their current files before offering a retry.
                const queue = entries.filter(([path]) => !completed.has(path)).values();
                let failure;
                async function worker() {
                    while (!failure) {
                        const next = queue.next();
                        if (next.done) return;
                        try { await load(...next.value); }
                        catch (error) { failure = error; }
                    }
                }
                await Promise.all(Array.from({length: 12}, worker));
                if (failure) await waitForPlayer('部分游戏资源下载失败', failure);
            }
            const bundles = new Set();
            const mapBundles = window.__mapTextureBundles || {};
            for (const key of Object.keys(mapBundles)) {
                const list = mapBundles[key];
                if (Array.isArray(list)) {
                    for (const name of list) bundles.add(name);
                }
            }
            if (window.gameLoading && window.gameLoading.resourceDetail) window.gameLoading.resourceDetail('正在初始化地图资源…', true);
            function loadBundle(name) {
                return retry(() => withDeadline(20000, () => new Promise((resolve, reject) => {
                    engine.assetManager.loadBundle(name, {xhrTimeout: 15000, maxRetryCount: 0},
                        error => error ? reject(error) : resolve());
                })));
            }
            try {
                await Promise.all(Array.from(bundles, loadBundle));
            } catch (error) {
                if (window.gameLoading && window.gameLoading.fail) window.gameLoading.fail('H5-MAP');
                throw error;
            }
            report(100, '地图资源加载完成。');
            if (cache) {
                const current = new Set(entries.map(([path]) => contentUrl(path)));
                const expired = Array.from(stored.urls).filter(url => !current.has(url));
                if (expired.length) void optionalCache(() => Promise.all(expired.map(url => cache.delete(url))));
            }
        }
        let preparation;
        window.prepareGameResources = progress => {
            if (!preparation) preparation = prepare(progress).catch(error => { preparation = null; throw error; });
            return preparation;
        };
        async function readMapImport(path) {
            const text = imports.get(path);
            if (text !== undefined) return JSON.parse(text);
            const blob = files.get(path);
            const decode = source => withDeadline(6000, () => new Response(source).json());
            try {
                return await decode(blob);
            } catch (_decodeError) {
                const fresh = await fetchBlob(contentUrl(path), 'reload', () => {});
                if (fresh.size !== blob.size) throw Error('Incomplete map resource: ' + path);
                const data = await decode(fresh);
                files.set(path, fresh);
                return data;
            }
        }
        // WebViews can leave XHR to a blob: URL pending on a second visit to a map.
        // Feed the prefetched import to Creator directly. Its deserializer mutates the JSON,
        // so every load must receive a fresh parse of the original bytes.
        engine.assetManager.downloader.register('.preloaded-map', (_url, options, done) => {
            readMapImport(options.mapImportPath).then(data => done(null, data), error => done(error));
        });
        engine.assetManager.transformPipeline.append(task => {
            task.output = task.input;
            for (const item of task.input) {
                if (!item.url) continue;
                const url = new URL(item.url, releaseBase);
                if (url.origin !== releaseBase.origin || !url.pathname.startsWith(releaseBase.pathname)) continue;
                const relative = url.pathname.slice(releaseBase.pathname.length);
                if (!/^assets\/[^/]+\/(?:native|import)\//.test(relative)) continue;
                const canonical = routes.aliases[relative] || relative;
                if (!item.isNative && item.ext === '.json' && !(item.info && item.info.packs && item.info.packs.length) &&
                    item.info && typeof item.info.path === 'string' && item.info.path.startsWith('data/maps/') &&
                    (imports.has(canonical) || files.has(canonical))) {
                    item.ext = '.preloaded-map';
                    item.options.mapImportPath = canonical;
                    continue;
                }
                if (localUrls.has(canonical) || imports.has(canonical) || files.has(canonical))
                    item.url = localUrl(canonical);
                else if (shared || canonical !== relative) item.url = contentUrl(canonical);
            }
        });
        return System.import(entry);
    };
}
