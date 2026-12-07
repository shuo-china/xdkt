const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { PNG } = require('playwright-core/lib/utilsBundle');

const project = path.resolve(__dirname, '../../..');
const previousAtlas = path.resolve(project,
    'art-source/ui/equipment-tianlong-brick-20261201/equipment-slot-art.png');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, filename);
const { EQUIPMENT_TIERS, EQUIPMENT_FRAME_ART_SIZE, mixEquipmentColor } =
    require(path.join(project, 'assets/scripts/EquipmentPresentation.ts'));

const original = PNG.sync.read(fs.readFileSync(previousAtlas));
const size = EQUIPMENT_FRAME_ART_SIZE;
const template = new PNG({ width: size, height: size });
PNG.bitblt(original, template, 402, 202, size, size, 0, 0);
const atlas = new PNG({ width: original.width, height: 800 });
atlas.data.fill(0);
PNG.bitblt(original, atlas, 0, 0, original.width, original.height, 0, 0);

function paletteRamp(color, rim) {
    // Red from the neutral source acts as a lightness mask. Each palette uses its own
    // enamel, bevel, and highlight anchors while sharing every shape and alpha pixel.
    const ink = [31, 23, 20];
    const stops = [
        [0, [13, 10, 9]],
        [67, ink],
        [111, mixEquipmentColor(ink, color, .44)],
        [175, mixEquipmentColor(ink, color, .82)],
        [207, color],
        [232, mixEquipmentColor(color, rim, .63)],
        [248, rim],
        [255, mixEquipmentColor(rim, [255, 253, 245], .62)],
    ];
    return Array.from({ length: 256 }, (_, shade) => {
        const index = stops.findIndex(([level]) => shade <= level);
        if (!index) return stops[0][1];
        const [low, from] = stops[index - 1];
        const [high, to] = stops[index];
        return mixEquipmentColor(from, to, (shade - low) / (high - low));
    });
}

for (const { atlas: [left, top], color, rim } of Object.values(EQUIPMENT_TIERS)) {
    const frame = new PNG({ width: size, height: size });
    const ramp = paletteRamp(color, rim);
    for (let pixel = 0; pixel < frame.data.length; pixel += 4) {
        const [r, g, b] = ramp[template.data[pixel]];
        frame.data[pixel] = r;
        frame.data[pixel + 1] = g;
        frame.data[pixel + 2] = b;
        frame.data[pixel + 3] = template.data[pixel + 3];
    }
    PNG.bitblt(frame, atlas, 0, 0, size, size, left, top);
}

const master = path.join(__dirname, 'equipment-slot-art.png');
const bytes = PNG.sync.write(atlas);
if (process.argv.includes('--check')) {
    assert.deepEqual(bytes, fs.readFileSync(master), 'The master atlas must match the palette and silhouette.');
    assert.deepEqual(bytes, fs.readFileSync(path.join(project, 'assets/resources/art/equipment-slot-art.png')),
        'The running atlas must match the master.');
} else {
    fs.writeFileSync(master, bytes);
}
