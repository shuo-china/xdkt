import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {
    BIN_OP_FIELD_MOVE_UP,
    BIN_OP_TOWN_MOVE_UP,
    decodeClientMoveBinary,
    decodeFieldTickBinary,
    decodeTownMovesBinary,
    encodeClientMoveBinary,
    encodeFieldTickBinary,
    encodeTownMovesBinary,
    type BinaryFieldTickData,
    type BinaryMoveTuple,
} from '../../Project/assets/scripts/PresenceBinaryCodec';

// 1. Round-trip verification for all binary packet opcodes
const sampleMoves: BinaryMoveTuple[] = [
    [10001, 12.4, -8.7, 1, 1, 1],
    [10002, -45.2, 61.9, -1, 0, 65535],
    [10003, 0, 0, 1, 1, 70000],
];
const townBin = encodeTownMovesBinary(sampleMoves);
const townDec = decodeTownMovesBinary(townBin);
assert.equal(townDec.length, 3);
assert.deepEqual(townDec[0], [10001, 12.4, -8.7, 1, 1, 1]);
assert.deepEqual(townDec[1], [10002, -45.2, 61.9, -1, 0, 65535]);
assert.equal(townDec[2][5], ((70000 - 1) % 65535) + 1);

const sampleTick: BinaryFieldTickData = {
    mv: sampleMoves,
    ms: [
        [12, 15.3, -22.8, -1, 'run', 8500],
        [99, -5.0, 10.1, 1, 'attack', 42000, 10001, '屠龙战士'],
    ],
    ma: [[12, 10001, 15.3, -22.8, -1]],
    as: [[10001, 0, 12, 1, 11500, 12.4, -8.7, 0.71, -0.7]],
    at: [[10001, 0, 12, 1, 'liehuo', 1, 1, 11500, 12.4, -8.7, 0.71, -0.7]],
    ht: [
        [1, 10001, 0, 12, 1345, 1, 7155, 8500, 'liehuo', 10001, '屠龙战士'],
        [0, 12, 1, 10001, 210, 0, 1790, 2000, '', -1, ''],
    ],
};
const tickBin = encodeFieldTickBinary(sampleTick);
const tickDec = decodeFieldTickBinary(tickBin);
assert.ok(tickDec);
assert.equal(tickDec.mv?.length, 3);
assert.equal(tickDec.ms?.length, 2);
assert.deepEqual(tickDec.ms?.[1], [99, -5.0, 10.1, 1, 'attack', 42000, 10001, '屠龙战士']);
assert.deepEqual(tickDec.ma?.[0], [12, 10001, 15.3, -22.8, -1]);
assert.deepEqual(tickDec.at?.[0]?.[4], 'liehuo');
assert.equal(tickDec.ht?.[0]?.[4], 1345);
assert.equal(tickDec.ht?.[0]?.[10], '屠龙战士');
assert.equal(tickDec.ht?.[1]?.[9], -1);

const swingId = 0xfedcba98;
const timedStart: NonNullable<BinaryFieldTickData['as']>[number] = [...sampleTick.as![0]];
const timedAttack: NonNullable<BinaryFieldTickData['at']>[number] = [...sampleTick.at![0]];
timedStart[9] = swingId;
timedAttack[12] = swingId;
timedAttack[13] = 347;
const timedTick: BinaryFieldTickData = {
    ...sampleTick,
    as: [timedStart],
    at: [timedAttack],
};
const timedBin = encodeFieldTickBinary(timedTick);
const timed = decodeFieldTickBinary(timedBin);
assert.equal(timed?.as?.[0][9], swingId);
assert.deepEqual(timed?.at?.[0].slice(12), [swingId, 347]);
assert.deepEqual(timed?.ht, tickDec.ht);
const originalPrefix = timedBin.slice(0, tickBin.length);
originalPrefix[1] &= ~64;
assert.deepEqual(originalPrefix, tickBin, 'The original field tick remains readable by older clients');
assert.equal(decodeFieldTickBinary(timedBin.slice(0, -1)), null);

const upBin = encodeClientMoveBinary(BIN_OP_FIELD_MOVE_UP, -12.3, 44.6, -1, true, 123456);
const upDec = decodeClientMoveBinary(upBin);
assert.deepEqual(upDec, {
    op: BIN_OP_FIELD_MOVE_UP,
    x: -12.3,
    y: 44.6,
    facing: -1,
    moving: true,
    cseq: 123456,
});

const upTownBin = encodeClientMoveBinary(BIN_OP_TOWN_MOVE_UP, 3.2, -1.5, 1, false);
const upTownDec = decodeClientMoveBinary(upTownBin);
assert.deepEqual(upTownDec, {
    op: BIN_OP_TOWN_MOVE_UP,
    x: 3.2,
    y: -1.5,
    facing: 1,
    moving: false,
});

console.log('PASS: Binary codec round-trip assertions passed.');

// 2. Bandwidth comparison benchmark (Before: JSON r=32 vs After: Binary + Rect AOI + Deflate)
function deflateSize(buf: Uint8Array | string): number {
    return zlib.deflateRawSync(buf, { level: 2 }).byteLength;
}

// Scenario A: 500 concurrent players (100 town spread across 150x150, 200 solo field, 200 multi field across 7 maps)
// Town: avg 10 visible peers in rect AOI (vs ~32 in r=32), 40% moving at a time -> 4 moving peers/viewer @ 5 Hz (200ms)
const townMvAfter: BinaryMoveTuple[] = Array.from({ length: 4 }, (_, i) => [
    1000 + i,
    Number(((i * 3.1) - 6).toFixed(1)),
    Number(((i * 2.7) - 5).toFixed(1)),
    i % 2 === 0 ? 1 : -1,
    1,
    120 + i,
]);
const townMvBefore: BinaryMoveTuple[] = Array.from({ length: 13 }, (_, i) => [
    1000 + i,
    Number(((i * 3.1) - 18).toFixed(2)),
    Number(((i * 2.7) - 15).toFixed(2)),
    i % 2 === 0 ? 1 : -1,
    1,
    120 + i,
]);
const townBeforeBytesPerSec =
    Buffer.byteLength(JSON.stringify({ type: 'town.players.move', mapId: 'mengzhong', mv: townMvBefore })) *
    8 *
    100;
const townAfterBin = encodeTownMovesBinary(townMvAfter);
const townAfterBytesPerSec = townAfterBin.byteLength * 5 * 100;
const townAfterDeflateBytesPerSec = deflateSize(townAfterBin) * 5 * 100;

// Multi field (200 players across 7 maps, avg ~28/map, ~6 visible peers, 4 moving + 4 moving monsters + 2 hits)
const multiTickAfter: BinaryFieldTickData = {
    mv: townMvAfter,
    ms: Array.from({ length: 4 }, (_, i) => [50 + i, 8.2 + i, -4.1 + i, 1, 'run', 3000 - i * 100]),
    ht: [[1, 1001, 0, 50, 240, 0, 2760, 3000, 'cisha', -1, '']],
};
const multiTickBefore = {
    type: 'field.tick',
    mapId: 'zumaTemple',
    mv: townMvBefore.slice(0, 10),
    ms: Array.from({ length: 10 }, (_, i) => [50 + i, 8.23 + i, -4.17 + i, 1, 'run', 3000 - i * 100]),
    as: [[1001, 0, 50, 1, 10000, 8.1, -4.0, 1, 0]],
    at: [[1001, 0, 50, 1, 'cisha', 1, 1, 10000, 8.1, -4.0, 1, 0]],
    ht: [[1, 1001, 0, 50, 240, 0, 2760, 3000, 'cisha', -1, '']],
};
const multiBeforeBytesPerSec = Buffer.byteLength(JSON.stringify(multiTickBefore)) * 7.5 * 200;
const multiAfterBin = encodeFieldTickBinary(multiTickAfter);
const multiAfterBytesPerSec = multiAfterBin.byteLength * 5.5 * 200;
const multiAfterDeflateBytesPerSec = deflateSize(multiAfterBin) * 5.5 * 200;

// Solo field (200 players, ~3 moving monsters @ 4.5 Hz)
const soloAfterBin = encodeFieldTickBinary({
    ms: Array.from({ length: 3 }, (_, i) => [10 + i, 4.1 + i, 2.3 + i, -1, 'run', 1200]),
});
const soloBeforeBytesPerSec =
    Buffer.byteLength(
        JSON.stringify({
            type: 'field.monsters.sync',
            mapId: 'womaTemple',
            monsters: Array.from({ length: 3 }, (_, i) => ({
                id: 10 + i,
                x: 4.12 + i,
                y: 2.34 + i,
                facing: -1,
                state: 'run',
                hp: 1200,
            })),
        })
    ) *
    6.6 *
    200;
const soloAfterBytesPerSec = soloAfterBin.byteLength * 4.5 * 200;
const soloAfterDeflateBytesPerSec = deflateSize(soloAfterBin) * 4.5 * 200;

// Scenario B: Extreme crowding — 100 players in the SAME viewport (40 moving simultaneously) @ 380ms (2.63 Hz)
const crowdMv: BinaryMoveTuple[] = Array.from({ length: 40 }, (_, i) => [
    2000 + i,
    Number(((i % 10) * 1.4 - 6).toFixed(1)),
    Number((Math.floor(i / 10) * 2.1 - 4).toFixed(1)),
    i % 2 === 0 ? 1 : -1,
    1,
    500 + i,
]);
const crowdBeforeBytesPerSec =
    Buffer.byteLength(JSON.stringify({ type: 'town.players.move', mapId: 'mengzhong', mv: crowdMv })) *
    8 *
    100;
const crowdAfterBin = encodeTownMovesBinary(crowdMv);
const crowdAfterBytesPerSec = crowdAfterBin.byteLength * 2.63 * 100;
const crowdAfterDeflateBytesPerSec = deflateSize(crowdAfterBin) * 2.63 * 100;

const toKB = (b: number) => (b / 1024).toFixed(1);
const toMbps = (b: number) => ((b * 8) / (1024 * 1024)).toFixed(2);

const totalBefore = townBeforeBytesPerSec + multiBeforeBytesPerSec + soloBeforeBytesPerSec;
const totalAfterRaw = townAfterBytesPerSec + multiAfterBytesPerSec + soloAfterBytesPerSec;
const totalAfterDeflate =
    townAfterDeflateBytesPerSec + multiAfterDeflateBytesPerSec + soloAfterDeflateBytesPerSec;

console.log('\n=== 500 Concurrent Players Bandwidth Benchmark (3 Mbps = 384 KB/s) ===');
console.log(
    `[Normal 500 Online] BEFORE (JSON r=32):         ${toKB(totalBefore)} KB/s (${toMbps(totalBefore)} Mbps)`
);
console.log(
    `[Normal 500 Online] AFTER  (Binary+AOI raw):    ${toKB(totalAfterRaw)} KB/s (${toMbps(totalAfterRaw)} Mbps)`
);
console.log(
    `[Normal 500 Online] AFTER  (Binary+AOI+Deflate):${toKB(totalAfterDeflate)} KB/s (${toMbps(totalAfterDeflate)} Mbps)`
);
console.log(
    `[100 Same-Screen]   BEFORE (JSON 8Hz):          ${toKB(crowdBeforeBytesPerSec)} KB/s (${toMbps(crowdBeforeBytesPerSec)} Mbps)`
);
console.log(
    `[100 Same-Screen]   AFTER  (Binary 2.6Hz raw):  ${toKB(crowdAfterBytesPerSec)} KB/s (${toMbps(crowdAfterBytesPerSec)} Mbps)`
);
console.log(
    `[100 Same-Screen]   AFTER  (Binary+Deflate):    ${toKB(crowdAfterDeflateBytesPerSec)} KB/s (${toMbps(crowdAfterDeflateBytesPerSec)} Mbps)`
);
