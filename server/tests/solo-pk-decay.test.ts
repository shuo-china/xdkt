import assert from 'node:assert/strict';
import { fieldPresence } from '../src/ws/fieldPresence';
import { pkRuntimeState } from '../src/ws/pkRuntimeState';

const realNow = Date.now;
let now = 1_000_000;
Date.now = () => now;
try {
    const rooms = fieldPresence as any;
    const solo = rooms.getOrCreateRoom('test-solo', 'squareForest', false);
    const multi = rooms.getOrCreateRoom('test-multi', 'squareForest', true);
    const profile = {
        level: 1, pkPoints: 150, outfitId: '', weaponId: '',
        stats: { maxHp: 100, hpRegenMilli: 0, skills: {} },
    };
    const userId = 1;
    multi.monsters.clear();
    solo.monsters.clear();

    multi.enterWithProfile(userId, 'test', {}, profile);
    now += 4_000;
    multi.leave(userId);
    solo.enterWithProfile(userId, 'test', {}, profile);
    now += 30 * 60_000;
    solo.tick();
    assert.equal(solo.players.get(userId).pkPoints, 150);
    solo.enterWithProfile(userId, 'test', {}, profile);
    solo.leave(userId);

    now += 60_000;
    solo.enterWithProfile(userId, 'test', {}, profile);
    assert.equal(solo.players.get(userId).pkPoints, 150);
    now += 12_000;
    solo.leave(userId);
    multi.enterWithProfile(userId, 'test', {}, profile);
    assert.equal(multi.players.get(userId).pkPoints, 150);

    // Four seconds earned in multiplayer before the pause, six more to decay.
    now += 5_999;
    multi.tick();
    assert.equal(multi.players.get(userId).pkPoints, 150);
    now += 1;
    multi.tick();
    assert.equal(multi.players.get(userId).pkPoints, 149);
    console.log('PASS: solo PK pause, re-entry, reconnect and multiplayer resume');
} finally {
    Date.now = realNow;
    fieldPresence.clear();
    pkRuntimeState.clearAll();
}
