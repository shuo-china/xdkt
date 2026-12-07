(function () {
    // Cocos's polyfill needs a global binding before it takes its CSP-sensitive fallback.
    if (!('regeneratorRuntime' in window)) window.regeneratorRuntime = undefined;

    let phase = 'home';
    let destination = '';
    let message = '正在加载游戏…';
    let percent = 0;
    let failure = '';
    let exportSave = null;
    let repairSave = null;
    let slow = false;
    let timer;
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
        const retry = panel.querySelector('.loading-retry');
        retry.textContent = resumeDownload && !failure ? '继续下载' : '重新加载';
        retry.hidden = !failure && !slow && !resumeDownload;
        const saveButton = panel.querySelector('.loading-save-export');
        if (saveButton) saveButton.hidden = !exportSave;
        panel.dataset.saveFailure = exportSave ? 'yes' : 'no';
        panel.querySelector('.loading-save-manage').hidden = !repairSave;
    }
    function watch() {
        clearTimeout(timer);
        slow = false;
        timer = setTimeout(function () { slow = true; render(); }, 35000);
    }
    function fail(code, detail, onExport, onRepair) {
        if (phase === 'hidden' || failure) return;
        repairSave = onRepair || null;
        failure = detail || '游戏加载失败（' + code + '）';
        exportSave = onExport || null;
        clearTimeout(timer);
        render();
    }
    function ready() {
        clearTimeout(timer);
        phase = 'hidden';
        render();
    }
    function continueDownload() {
        if (!resumeDownload || failure) return;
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
            slow = false;
            downloadIssue = issue + '，请检查网络后继续下载';
            return new Promise(function (resolve) { resumeDownload = resolve; render(); });
        },
        travel: function (name) {
            phase = 'travel';
            destination = name;
            message = name === '正在读取角色' ? '正在读取角色…' : (name ? '正在准备前往' + name + '…' : '正在准备传送…');
            resourceDetail = nextResourceDetail = '';
            resumeDownload = null;
            downloadIssue = '';
            percent = 0;
            failure = '';
            exportSave = null;repairSave = null;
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
    window.addEventListener('online', continueDownload);
    document.addEventListener('DOMContentLoaded', function () {
        const panel = document.getElementById('taptap-startup');
        panel.querySelector('.loading-retry').addEventListener('click', function () {
            if (resumeDownload && !failure) continueDownload();
            else location.reload();
        });
        const saveButton = panel.querySelector('.loading-save-export');
        panel.querySelector('.loading-save-manage').addEventListener('click', async function () {
            try { if(repairSave)await repairSave(); }
            catch(e){failure=e instanceof Error?e.message:'云备份暂不可用，请重试。';render();}
        });
        if (saveButton) saveButton.addEventListener('click', function () { if (exportSave) exportSave(); });
        render();
    });
    watch();
})();
