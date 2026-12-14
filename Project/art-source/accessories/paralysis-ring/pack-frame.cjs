// Reuse the equipment atlas' finished enamel colors, highlights and silhouette.
const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require('playwright-core/lib/utilsBundle');

const art = path.resolve(__dirname, '../../../assets/resources/art');
const atlas = PNG.sync.read(fs.readFileSync(path.join(art, 'equipment-slot-art.png')));
const size = 192;
const frame = new PNG({ width: size, height: size });
const stops = [
    [0.00, 2, 202],   // teal
    [0.32, 202, 202], // sapphire
    [0.58, 402, 402], // amethyst
    [0.82, 2, 602],   // copper
    [1.00, 202, 602], // amber
];
for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
        const t = (62 * x + 38 * y) / (100 * (size - 1));
        const i = Math.max(1, stops.findIndex(([end]) => t <= end));
        const [start, ax, ay] = stops[i - 1], [end, bx, by] = stops[i];
        const weight = (t - start) / (end - start);
        const a = ((ay + y) * atlas.width + ax + x) * 4;
        const b = ((by + y) * atlas.width + bx + x) * 4;
        const pixel = (y * size + x) * 4;
        for (let c = 0; c < 3; c++) {
            frame.data[pixel + c] = Math.round(atlas.data[a+c] * (1-weight) + atlas.data[b+c] * weight);
        }
        frame.data[pixel + 3] = atlas.data[a + 3];
    }
}
fs.writeFileSync(path.join(art, 'equipment-paralysis-frame.png'), PNG.sync.write(frame));
