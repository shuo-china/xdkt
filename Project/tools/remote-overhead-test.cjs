const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
const path = require('node:path');

function source(module, deps = {}) {
    const filename = path.join(__dirname, '../assets/scripts', module + '.ts');
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    });
    const api = {};
    require('node:vm').runInNewContext(outputText, { exports: api, require: id => deps[id] || {} }, { filename });
    return api;
}

const actors = source('render/RemoteActorManager');
const views = source('render/PlayerViews', { cc: { Color: class {} }, './RemoteActorManager': actors });
const dependencies = { './render/PlayerViews': views, './render/RemoteActorManager': actors };
const { FieldMultiplayerController } = source('FieldMultiplayerController', dependencies);
const { TownRemotePlayers } = source('TownRemotePlayers', dependencies);
const noop = () => {};
function node(y) {
    return { active: true, position: { x: 0, y }, scale: { y: 1 }, writes: 0,
        setPosition(x, y) { this.position = { x, y }; this.writes++; } };
}

// Exercise the actual scene updates with no network, locomotion or Cocos renderer.
for (const field of [true, false]) {
    const controller = Object.create((field ? FieldMultiplayerController : TownRemotePlayers).prototype);
    const peers = new Map();
    Object.assign(controller, {
        host: { battle: { fieldSynchronized: true }, getLocalHeroState: () => ({ x: 0, y: 0 }), heroDisplayScale: () => 1 },
        remoteActors: new actors.RemoteActorManager(), remotes: peers, session: {}, frameBudget: { sample: noop },
        applyPendingLocalNudge: noop, flushLocalMove: noop, stepRemotePlayers: noop, stepMonsters: noop,
        stepGroundDropAutoPickup: noop, sendPosition: noop, stepAvatar: noop,
    });
    for (let id = 3; id > 0; id--) {
        const root = node(id === 1 ? 0 : -8);
        const nameY = field ? 104 : 88;
        const entry = { userId: id, root, nameY, label: { string: 'Lv.60 长夜踏雪归来', node: node(nameY) } };
        if (field) Object.assign(entry, { barY: 86, health: node(86) });
        peers.set(id, entry);
    }
    function check() {
        for (let i = 0; i < 6; i++) controller.update(0.1);
        for (const v of peers.values()) {
            assert.equal(v.label.node.position.y, v.nameY);
            assert.equal(v.label.node.writes, 0, 'nearby avatars must never move a name');
            if (field) {
                assert.equal(v.health.position.y, v.barY);
                assert.equal(v.label.node.position.y - v.health.position.y, 18);
            }
        }
    }
    const a = peers.get(1), b = peers.get(2);
    for (const x of [180, 82, 0, -82, -180]) {
        controller.remoteActors.position(b.root, x, -8);
        check();
    }
    a.root.active = false;
    if (field) b.health.scale.y = 1.24;
    check();
    for (const [anchor, ratio] of [[78, 1], [85, 1.25], [60, 0.75]]) {
        const y = controller.outfitAnchor(b, anchor, ratio);
        assert.equal(y, actors.remoteNameY(anchor, ratio, field));
        assert.equal(y, field ? anchor + 8 * ratio + 18 : anchor + 10 * ratio);
        b.label.node.position.y = b.nameY = y;
        check();
    }
    peers.delete(1);
    check();
}
console.log('PASS fixed remote names and HP in field and town during movement, PK, outfit changes and departure');

// A hit, snapshot or death message can arrive before the next animation frame.
{
    const cc = { Color: { WHITE: {} } };
    const remote = source('multiplayer/RemotePlayers', { cc });
    const events = source('multiplayer/PlayerEvents', { cc, './RemotePlayers': remote });
    const peer = {
        userId: 2, hp: 10, maxHp: 10, dead: false, level: 60, nickname: '林间听雨',
        root: { ...node(0), getComponent: noop }, health: node(86), barUi: {},
        label: { node: node(104) }, skeleton: { setAnimation: noop, clearTrack: noop },
        swordEffects: { update: noop, clear: noop }, hitAge: 0, deathAge: 0,
    };
    const controller = {
        session: { userId: 1 }, remotes: new Map([[2, peer]]), minimapPlayers: new Map(),
        host: { battle: { units: [] }, heroDisplayScale: () => 1, paralysisAppearance: { update: noop },
            playSound: noop, spawnRemotePlayerDamage: noop, spawnRemotePlayerHitSpark: noop },
        playback: { reset: noop }, clearOwnershipForUser: noop, resetPose: noop, locomotion: noop,
        stepAvatar: () => true, formatName: views.formatPlayerName, syncRemoteWeapon: noop, syncRemoteOutfit: noop,
        applyPlayerHpSync: events.applyPlayerHpSync,
    };
    const send = (type, data = {}) => events.playerEvent.call(controller, { type, userId: 2, maxHp: 10, ...data });
    function check(visible) {
        assert.equal(peer.label.node.active, visible);
        assert.equal(peer.health.active, visible);
        assert(peer.root.active);
    }
    send('combat.hit', { hits: [{ targetKind: 'player', targetId: 2, targetHp: 0, targetMaxHp: 10 }] });
    check(false);
    send('player.death');
    check(false);
    send('player.hp', { hp: 10 });
    check(false); // still marked dead
    send('player.update', { hp: 0, dead: true, nickname: '清风明月', level: 61 });
    remote.stepRemotePlayers.call(controller, .1);
    check(false);
    send('player.revive', { hp: 10, x: 2, y: 3 });
    check(true);
    assert.equal(peer.label.string, 'Lv.61 清风明月');
    for (const [hp, dead] of [[0, false], [10, true], [1, false]]) {
        remote.upsertRemote.call(controller, { userId: 2, level: 61, hp, maxHp: 10, dead }, true);
        check(!dead && hp > 0);
    }
    send('player.hp', { hp: 0 });
    check(false);
    send('player.hp', { hp: 1 });
    check(true);
}
console.log('PASS remote name and HP follow hits, death, snapshots, HP sync and revival');

// Build the real actor hierarchy with the rendering primitives stubbed out.
const makeNode = (name, parent, x = 0, y = 0, width = 0) => {
    const ui = { width, setContentSize(w) { this.width = w; } };
    const n = { ...node(y), name, parent, children: [], getComponent: () => ui, addComponent: () => ({}),
        setScale: noop, on: noop, removeFromParent: noop, destroy: noop };
    parent?.children.push(n);
    return n;
};
const pk = { isPkHealthState: color => color === 'red', setPkHealthFrame: (bar, color) => { bar.frame = color; } };
const { createActor } = source('runtime/WorldRenderer', {
    cc: { Node: { EventType: {} }, Sprite: { Type: {} }, Color: class {} },
    '../DisplaySettings': { sceneEffectDensity: () => 1 },
    '../HeroAppearance': { createOutfitSkeleton: () => ({ setAnimation: noop, findBone: () => ({ worldY: 280 }) }),
        stylePlayerFootShadow: noop },
    '../core/MonsterTemplates': { MONSTER_TEMPLATES: {} },
    '../PkHealthFrame': pk,
    './GameTypes': { P: 1, OVERHEAD_TEXT_SCALE: 3, NON_CATALOG_NAMES: {}, configureHeroAttack: noop, getHdHealthFrames: () => null },
});
const { applyLocalPkNameColor } = source('runtime/PlayerController', { '../PkHealthFrame': pk });
for (const hp of [10, 0, 10]) {
    const hero = { kind: 'hero', id: 0, x: 4, y: 7, hp };
    const game = {
        actors: new Map(), objects: makeNode('DepthSorted'), world: makeNode('World'), battle: { hero },
        makeNode, actorArtY: u => u.y, monsterPixels: {}, actorDisplayScale: () => .28,
        monsterCatalogOptions: [], skeletons: {}, applyWeapon: noop, bindAnimationListeners: noop, face: noop,
        playerNickname: '清风明月', refreshPkStatus: noop,
        sprite: (name, p, art, x, y, w) => ({ node: makeNode(name, p, x, y, w) }),
        text: (name, p, str, x, y) => ({ node: makeNode(name, p, x, y), string: str }),
    };
    const a = createActor.call(game, hero);
    assert.equal(a.root.parent, game.objects);
    for (const n of [a.body, a.health, a.label.node]) assert.equal(n.parent, a.root);
    assert.equal(game.world.children.length, 0, 'no separate layer for the local player');
    assert.equal(a.health.active, hp > 0);
    assert(!a.label.node.active);
    assert.equal(a.label.string, '');
    applyLocalPkNameColor.call(game, 'red');
    assert.equal(a.health.frame, 'red');
    assert(!a.label.node.active);
    assert.equal(views.formatPlayerName(60, game.playerNickname), 'Lv.60 清风明月');
}
console.log('PASS local HP and PK share body depth, local name hidden, peer name retained');
