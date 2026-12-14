(function () {
    // Cocos's polyfill needs a global binding before it takes its CSP-sensitive fallback.
    if (!('regeneratorRuntime' in window)) window.regeneratorRuntime = undefined;

    // Polyfills for older Android emulator WebViews (Chrome 55-79) not covered by Cocos's polyfills.bundle.
    if (typeof Object.fromEntries !== 'function') {
        Object.fromEntries = function (iterable) {
            var result = {};
            var iter = iterable && iterable[Symbol.iterator] ? iterable[Symbol.iterator]() : null;
            if (!iter) return result;
            for (var step = iter.next(); !step.done; step = iter.next()) {
                var entry = step.value;
                if (entry != null) result[entry[0]] = entry[1];
            }
            return result;
        };
    }
    if (typeof Array.prototype.flat !== 'function') {
        Object.defineProperty(Array.prototype, 'flat', {
            configurable: true,
            writable: true,
            value: function (depth) {
                var maxDepth = depth === undefined ? 1 : Number(depth);
                var result = [];
                (function flatten(list, currentDepth) {
                    for (var i = 0; i < list.length; i++) {
                        if (!(i in list)) continue;
                        var item = list[i];
                        if (Array.isArray(item) && currentDepth > 0) flatten(item, currentDepth - 1);
                        else result.push(item);
                    }
                })(this, isNaN(maxDepth) ? 0 : maxDepth);
                return result;
            },
        });
    }
    if (typeof Array.prototype.flatMap !== 'function') {
        Object.defineProperty(Array.prototype, 'flatMap', {
            configurable: true,
            writable: true,
            value: function (callback, thisArg) {
                return Array.prototype.map.call(this, callback, thisArg).flat(1);
            },
        });
    }
    if (typeof Promise === 'function' && typeof Promise.allSettled !== 'function') {
        Promise.allSettled = function (promises) {
            return Promise.all(Array.from(promises, function (item) {
                return Promise.resolve(item).then(
                    function (value) { return { status: 'fulfilled', value: value }; },
                    function (reason) { return { status: 'rejected', reason: reason }; }
                );
            }));
        };
    }
    if (typeof String.prototype.replaceAll !== 'function') {
        Object.defineProperty(String.prototype, 'replaceAll', {
            configurable: true,
            writable: true,
            value: function (search, replacement) {
                if (search instanceof RegExp) {
                    if (!search.global) throw new TypeError('replaceAll requires a global RegExp');
                    return this.replace(search, replacement);
                }
                return this.split(String(search)).join(String(replacement));
            },
        });
    }
    if (typeof window.AbortController !== 'function') {
        window.AbortController = function AbortController() {
            var listeners = [];
            var signal = {
                aborted: false,
                addEventListener: function (type, fn) { if (type === 'abort' && typeof fn === 'function') listeners.push(fn); },
                removeEventListener: function (type, fn) {
                    if (type !== 'abort') return;
                    var idx = listeners.indexOf(fn);
                    if (idx >= 0) listeners.splice(idx, 1);
                },
            };
            this.signal = signal;
            this.abort = function () {
                if (signal.aborted) return;
                signal.aborted = true;
                var copy = listeners.slice();
                for (var i = 0; i < copy.length; i++) {
                    try { copy[i]({ type: 'abort', target: signal }); } catch (_e) {}
                }
            };
        };
    }

    let phase = 'home';
    let destination = '';
    let message = '正在加载游戏…';
    let percent = 0;
    let failure = '';
    let failureCode = '';
    let slow = false;
    let timer;
    let retryTimer;
    let resumeDownload = null;
    let downloadIssue = '';
    let resourceDetail = '';
    let nextResourceDetail = '';

    function render() {
        const panel = document.getElementById('taptap-startup');
        if (!panel) return;
        panel.hidden = phase === 'hidden';
        if (panel.hidden) return;
        panel.dataset.phase = phase;
        // The real loading stage occupies the tip slot, with higher priority for actionable notices.
        panel.dataset.loadNotice = failure || downloadIssue || slow ||
            message === '网络连接不稳定，正在重试…' ? 'yes' : 'no';
        panel.querySelector('.loading-destination').textContent = destination;
        const status = panel.querySelector('.loading-status');
        const slowNotice = slow ? '加载时间较长，可继续等待或重新加载。' : '';
        const text = failure || downloadIssue || slowNotice || (panel.dataset.loadNotice !== 'yes' && resourceDetail) || message;
        if (status.textContent !== text) status.textContent = text;
        panel.querySelector('progress').value = percent;
        panel.querySelector('.loading-percent').textContent = percent + '%';
        const nonRetryable = failureCode === 'H5-UPDATE' || failureCode === 'H5-MAINT';
        const canRetry = Boolean((failure && !nonRetryable) || slow || resumeDownload);
        panel.dataset.canRetry = canRetry ? 'yes' : 'no';
        const actions = panel.querySelector('.loading-actions');
        const retryBtn = panel.querySelector('.loading-retry');
        if (actions) actions.hidden = !canRetry;
        if (retryBtn) {
            retryBtn.hidden = !canRetry;
            retryBtn.textContent = resumeDownload && !failure ? '继续下载' : '点击重试';
        }
    }
    function watch() {
        clearTimeout(timer);
        slow = false;
        timer = setTimeout(function () { slow = true; render(); }, 35000);
    }
    function fail(code, detail) {
        if (phase === 'hidden' || failure) return;
        failureCode = code || '';
        failure = detail || '游戏加载失败（' + code + '）';
        clearTimeout(timer);
        clearTimeout(retryTimer);
        render();
    }
    function ready() {
        clearTimeout(timer);
        clearTimeout(retryTimer);
        phase = 'hidden';
        render();
    }
    function continueDownload() {
        if (!resumeDownload || failure) return;
        clearTimeout(retryTimer);
        const resume = resumeDownload;
        resumeDownload = null;
        downloadIssue = '';
        resourceDetail = '';
        message = '正在下载游戏资源…';
        watch();
        render();
        resume();
    }
    window.gameLoading = {
        resourceDetail: function (text, immediate) {
            if (immediate) {
                resourceDetail = text;
                if (phase === 'home') render();
            } else nextResourceDetail = text;
        },
        progress: function (value, text) {
            const next = Math.max(percent, Math.min(100, Math.round(value)));
            if (phase !== 'hidden' && !failure && !resumeDownload) watch();
            percent = next;
            resourceDetail = nextResourceDetail;
            nextResourceDetail = '';
            message = text;
            render();
        },
        retryingResources: function () {
            if (phase !== 'home' || failure || resumeDownload) return;
            message = '网络连接不稳定，正在重试…';
            watch();
            render();
        },
        waitForResourceRetry: function (issue) {
            clearTimeout(timer);
            clearTimeout(retryTimer);
            slow = false;
            downloadIssue = issue + '，请检查网络后重试';
            return new Promise(function (resolve) {
                resumeDownload = resolve;
                render();
                retryTimer = setTimeout(continueDownload, 5000);
            });
        },
        travel: function (name) {
            clearTimeout(retryTimer);
            phase = 'travel';
            destination = name;
            message = name === '正在读取角色' ? '正在读取角色…' : (name ? '正在准备前往' + name + '…' : '正在准备传送…');
            resourceDetail = nextResourceDetail = '';
            resumeDownload = null;
            downloadIssue = '';
            percent = 0;
            failure = '';
            failureCode = '';
            watch();
            render();
        },
        ready: ready,
        fail: fail,
    };
    window.addEventListener('error', function (event) {
        if (phase === 'home' && (event.target instanceof HTMLScriptElement || event instanceof ErrorEvent)) fail('H5-SCRIPT');
    }, true);
    window.addEventListener('unhandledrejection', function () { if (phase === 'home') fail('H5-ENGINE'); });
    function reloadFresh() {
        try {
            const url = new URL(window.location.href);
            if (!document.documentElement.hasAttribute('data-taptap-player')) {
                url.pathname = url.pathname.replace(/^\/v\/[0-9a-f]{16}\//, '/');
            }
            url.searchParams.set('_u', String(Date.now()));
            window.location.replace(url.toString());
        } catch (_e) {
            window.location.reload();
        }
    }
    function handleRetryClick(event) {
        if (event) event.stopPropagation();
        if (resumeDownload && !failure) {
            continueDownload();
            return;
        }
        if (failureCode === 'H5-UPDATE' || failureCode === 'H5-MAINT') return;
        if (failure || slow) reloadFresh();
    }
    window.addEventListener('online', continueDownload);
    document.addEventListener('DOMContentLoaded', function () {
        const panel = document.getElementById('taptap-startup');
        if (panel) {
            panel.addEventListener('click', continueDownload);
            const retryBtn = panel.querySelector('.loading-retry');
            if (retryBtn) retryBtn.addEventListener('click', handleRetryClick);
        }
        render();
    });
    watch();
})();
