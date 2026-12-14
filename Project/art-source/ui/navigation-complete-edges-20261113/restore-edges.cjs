// Repack the lower edges from the standalone transparent sprites into the caption-free atlas.
const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require(path.join(path.dirname(require.resolve('playwright-core/package.json')), 'lib/utilsBundle.js'));
const read = file => PNG.sync.read(fs.readFileSync(path.resolve(__dirname, file)));
const atlas = read('../navigation-icon-spacing-20261113/navigation-tab-art.png');
const donors = read('../popup-topheroes-remade-20261112/production-navigation-atlas.png');

// Offsets and scales register the standalone sprite to the same badge, helmet or bag in the strip.
const icons = [
    { at: [19, 5], size: [135, 143], source: [46, 405, 278, 284], scale: [.4927, .4823], offset: [-1.8178, -1.9985], blend: [98, 111] },
    { at: [454, 2], size: [150, 145], source: [760, 401, 283, 291], scale: [.4598, .4667], offset: [17.3614, 5.8534], blend: [114, 124] },
    { at: [959, 8], size: [163, 134], source: [36, 787, 302, 245], scale: [.4912, .6882], offset: [11.7114, -38.657], blend: [110, 117] },
];
function sampleDonor(icon, x, y) {
    const [sx, sy, sw, sh] = icon.source;
    const [scaleX, scaleY] = icon.scale;
    const [dx, dy] = icon.offset;
    const left = Math.max(0, (x - dx) / scaleX);
    const right = Math.min(sw, (x + 1 - dx) / scaleX);
    const top = Math.max(0, (y - dy) / scaleY);
    const bottom = Math.min(sh, (y + 1 - dy) / scaleY);
    const pixel = [0, 0, 0, 0];
    for (let row = Math.floor(top); row < Math.ceil(bottom); row++) {
        for (let col = Math.floor(left); col < Math.ceil(right); col++) {
            const area = (Math.min(row + 1, bottom) - Math.max(row, top)) * (Math.min(col + 1, right) - Math.max(col, left));
            const index = 4 * ((sy + row) * donors.width + sx + col);
            const alpha = area * scaleX * scaleY * donors.data[index + 3] / 255;
            pixel[3] += alpha;
            for (let c = 0; c < 3; c++) pixel[c] += alpha * donors.data[index + c];
        }
    }
    return pixel;
}
for (const icon of icons) {
    const [start, end] = icon.blend;
    for (let y = start; y < icon.size[1]; y++) {
        const t = Math.min(1, (y - start) / (end - start));
        const mix = t * t * (3 - 2 * t);
        for (let x = 0; x < icon.size[0]; x++) {
            const index = 4 * ((icon.at[1] + y) * atlas.width + icon.at[0] + x);
            const donor = sampleDonor(icon, x, y);
            const oldAlpha = (1 - mix) * atlas.data[index + 3] / 255;
            const alpha = oldAlpha + mix * donor[3];
            for (let c = 0; c < 3; c++) {
                const premultiplied = atlas.data[index + c] * oldAlpha + mix * donor[c];
                atlas.data[index + c] = alpha ? Math.round(premultiplied / alpha) : 0;
            }
            atlas.data[index + 3] = Math.round(alpha * 255);
        }
    }
}
fs.writeFileSync(path.join(__dirname, 'navigation-tab-art.png'), PNG.sync.write(atlas));
