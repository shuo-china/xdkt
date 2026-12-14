import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { fieldPresence } from '../src/ws/fieldPresence';
import { wsHub } from '../src/ws/wsHub';

// The caster plays locally. The server rolls passives and sends the result only to peers.
const direct: Record<string, any>[] = [];
const shooter: Record<string, any>[] = [];
const userId = 1;
mock.method(wsHub, 'sendToUser', (recipient, packet) => {
    if (recipient === userId && packet.type === 'field.player.attack') shooter.push(packet);
});
mock.method(wsHub, 'broadcastToUsers', (_recipients, packet) => {
    if (packet.type === 'field.player.attack') direct.push(packet);
});
let now = Date.now();
mock.method(Date, 'now', () => now);

function checkRoom(multiplayer: boolean, players: number) {
    const room = (fieldPresence as any).getOrCreateRoom('pierce-' + players + multiplayer, 'squareForest', multiplayer);
    const stats = {
        maxHp: 500, hpRegenMilli: 0, attackRange: [30, 30], defenseRange: [0, 0],
        attackIntervalMs: 500, attackLuck: 0, criticalRateBps: 0, criticalDamageBps: 15000,
        monsterDamageBonusBps: 0, skills: { cisha: 4, gongsha: 0, liehuo: 0, kaitian: 0, zhuri: 0 },
    };
    for (let id = 1; id <= players; id++) {
        room.enterWithProfile(id, 'test-' + id, {}, { level: 40, moveSpeed: 4, stats });
    }
    const hero = room.players.get(userId);
    const [front, rear] = Array.from<any>(room.monsters.values()).filter(m => m.hurtRadius === 0.56);
    room.monsters.clear();
    room.monsters.set(front.id, front);
    room.monsters.set(rear.id, rear);
    const { x, y } = room.meta.config.heroSpawn;
    Object.assign(hero, { x, y });
    const input = { targetKind: 'monster', targetId: front.id, facing: 1 };

    function resetEvents() {
        direct.length = shooter.length = room.pendingPlayerAttacks.length = 0;
    }
    function peerAttack() {
        assert.equal(shooter.length, 0);
        if (!multiplayer) {
            assert.equal(direct.length + room.pendingPlayerAttacks.length, 0);
            return;
        }
        if (players <= 4) return direct[0];
        const [packet] = room.pendingPlayerAttacks;
        if (!packet) return;
        const [, , , , ability, gongsha, cisha, castSpeedBps, x, y, dx, dy] = packet;
        return { ability, gongshaEnabled: !!gongsha, cishaEnabled: !!cisha, castSpeedBps,
            origin: { x, y }, direction: { x: dx, y: dy } };
    }
    function release(ability: string, primaryDies = false, beforeRelease?: () => void) {
        resetEvents();
        room.handleAttackStart(userId, input);
        if (primaryDies) front.hp = 0;
        beforeRelease?.();
        now += Math.ceil(500 * room.windupFraction) + 1;
        room.handleAttack(userId, { ...input, ability, cishaEnabled: true, gongshaEnabled: true });
        return peerAttack();
    }
    function targets(side = 0) {
        Object.assign(front, { x, y: y + 1.2, maxHp: 500, hp: 500, defenseRange: [0, 0] });
        Object.assign(rear, { x: x + side, y: y + 3.7, maxHp: 500, hp: 500, defenseRange: [0, 0] });
        assert.ok(room.clearAttack(hero, front) && room.clearAttack(hero, rear));
        now += 30000;
    }
    for (const [rank, side, primaryDies, secondaryDamage] of [
        [0, 0, false, 0], [4, 0, false, 30], [4, 1.22, false, 0], [4, 0, true, 0],
    ] as const) {
        hero.stats.skills.cisha = rank;
        targets(side);
        const attack = release('cisha', primaryDies);
        if (attack) {
            assert.equal(attack.cishaEnabled, rank === 4);
            assert.equal(attack.gongshaEnabled, false);
            assert.deepEqual(attack.direction, { x: 0, y: 1 });
        }
        if (primaryDies) assert.equal(attack, undefined);
        assert.equal(front.hp, primaryDies ? 0 : 470);
        assert.equal(rear.hp, 500 - secondaryDamage);
    }

    hero.stats.skills.cisha = 0;
    hero.stats.skills.gongsha = 4;
    targets();
    const gongsha = release('cisha');
    if (gongsha) assert.equal(gongsha.gongshaEnabled, true);
    assert.equal(front.hp, 458);
    assert.equal(rear.hp, 500);
    hero.stats.skills.gongsha = 0;

    for (const [ability, damage, splash, cooldown] of [
        ['kaitian', 96, 96, 20000], ['zhuri', 66, 66, 8000], ['liehuo', 78, 0, 8000],
    ] as const) {
        hero.stats.skills[ability] = 4;
        targets();
        const attack = release(ability, false, () => {
            front.x += .9;
            Object.assign(rear, { x: x + 2.22, y: y + 2.96 });
        });
        if (attack) {
            assert.equal(attack.ability, ability);
            assert.deepEqual(attack.direction, { x: .6, y: .8 });
        }
        assert.equal(front.hp, 500 - damage);
        assert.equal(rear.hp, 500 - splash);
        assert.equal(hero.skillCooldownUntil[ability], now + cooldown);
        hero.stats.skills[ability] = 0;
    }

    targets();
    Object.assign(hero.stats.skills, { kaitian: 4, zhuri: 4, liehuo: 4 });
    hero.skillCooldownUntil.kaitian = now + 500;
    const fallback = release('kaitian');
    if (fallback) assert.equal(fallback.ability, 'cisha');
    assert.equal(front.hp, 470);
    assert.equal(rear.hp, 500);
    Object.assign(hero.stats.skills, { kaitian: 0, zhuri: 0, liehuo: 0 });

    // Changing speed mid-windup takes effect on the next swing, including hit recovery and cadence.
    now += 30000;
    const start = now;
    const request = { ...input, ability: 'cisha' };
    Object.assign(front, { x: x + 1.2, y, hp: 500 });
    hero.stats.skills.cisha = 4;
    hero.stats.attackIntervalMs = 550;
    resetEvents();
    room.handleAttackStart(userId, request);
    hero.stats.attackIntervalMs = 1030;
    now += Math.ceil(550 * room.windupFraction);
    room.handleAttack(userId, request);
    if (multiplayer) assert.equal(peerAttack()?.castSpeedBps, Math.round(10000000 / 550));
    assert.equal(hero.nextHitAt, now + 550);
    now = start + 550;
    resetEvents();
    room.handleAttackStart(userId, request);
    assert.ok(hero.attackCadence.restrictedUntil <= now);
    now += Math.ceil(1030 * room.windupFraction);
    room.handleAttack(userId, request);
    if (multiplayer) assert.equal(peerAttack()?.castSpeedBps, Math.round(10000000 / 1030));
    assert.equal(front.hp, 440);
    hero.stats.attackIntervalMs = 500;
    hero.stats.skills.cisha = 0;

    if (players < 2) return;
    const victim = room.players.get(2);
    hero.pkMode = 'justice';
    victim.pkPoints = 500;
    // The primary can move during windup. The other two targets distinguish the original and new axes.
    Object.assign(front, { x: x + 3.7, y });
    Object.assign(rear, { x: x + 2.96, y: y + 2.22 });
    assert.ok(room.clearAttack(hero, front) && room.clearAttack(hero, rear));
    for (const [ability, damage] of [['kaitian',96], ['zhuri',66], ['cisha',30]] as const) {
        hero.stats.skills[ability] = 4;
        now += 30000;
        Object.assign(victim, { x: x + 1.2, y, hp: 500 });
        front.hp = rear.hp = 500;
        resetEvents();
        const request = { targetKind: 'player', targetId: victim.userId, facing: 1, ability };
        room.handleAttackStart(userId, request);
        victim.y += 0.9;
        now += 270;
        room.handleAttack(userId, request);
        assert.deepEqual(peerAttack()?.direction, { x: .8, y: .6 });
        assert.equal(victim.hp, 500 - damage);
        assert.equal(front.hp, 500);
        assert.equal(rear.hp, 500 - damage);
        hero.stats.skills[ability] = 0;
    }
}

try {
    checkRoom(false, 1);
    checkRoom(true, 1);
    checkRoom(true, 2);
    checkRoom(true, 5);
    console.log('PASS: release-time aim, cancellation on primary death, line boundaries and swing timing');
} finally {
    fieldPresence.clear();
    mock.restoreAll();
}
