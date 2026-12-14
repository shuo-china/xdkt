// Creator 3.8.8 can reach beforePreStart with an empty handler registry even
// though engine-extends is enabled. Without this retry it rewrites images,
// Spine data and scenes as generic "*" files and produces an unusable build.
// Keep the recovery local to this project; do not modify the installed editor.
const path = require('node:path');

exports.methods = {
    async beforePreStart() {
        const worker = require(path.join(Editor.App.path,
            'builtin/asset-db/dist/worker/asset-db-manager'));
        const manager = worker.assetDBManager;
        const handlers = manager.assetHandlerManager;
        // A partially populated registry (for example only the generic handler)
        // is still unusable for this project. Check the handlers we actually need.
        const required = ['image', 'spine-data', 'scene'];
        if (required.every(name => handlers.name2registerInfo[name])) return;
        if (!manager.pluginManager.packageRegisterInfo['engine-extends']?.enable)
            throw new Error('The built-in engine asset package is not enabled.');
        await handlers.init();
        if (!required.every(name => handlers.name2registerInfo[name]))
            throw new Error('Creator failed to register the required Demo asset importers.');
        console.log('[Demo] Recovered built-in image, Spine and scene importers.');
    },
};

// Asset DB global hooks are module exports, unlike package message methods.
// Expose both names for compatibility with Creator's package entry loader.
exports.beforePreStart = exports.methods.beforePreStart;

// Explicit declarations make the recovery package participate even when the
// editor skipped engine-extends registration. Forward the installed editor's
// handlers, keeping its importer implementations and metadata schema intact.
const builtin = require(path.join(Editor.App.path,
    'modules/engine-extensions/extensions/engine-extends/dist/contributions/asset-db-script'));
const registrations = require('./package.json').contributions['asset-db']['asset-handler'];
for (const { handler } of registrations) {
    const forward = (...args) => {
        const implementation = builtin[handler] || builtin.methods?.[handler];
        if (typeof implementation !== 'function')
            throw new Error(`The installed editor has no ${handler} asset handler.`);
        return implementation.apply(builtin, args);
    };
    exports.methods[handler] = forward;
    exports[handler] = forward;
}
