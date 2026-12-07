const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require('playwright-core/lib/utilsBundle');
const source = require('./source.json');

const original = path.resolve(__dirname, '../../..', source.derivedFrom);
const atlas = PNG.sync.read(fs.readFileSync(original));
const [left, top, width, height] = source.frameRegion;
const centre = [222, 62, 54];
const delta = source.palette.frame.map((value, channel) => value - centre[channel]);

for (let y = top; y < top + height; y++) {
    for (let x = left; x < left + width; x++) {
        const offset = (y * atlas.width + x) * 4;
        const [red, green, blue, alpha] = atlas.data.subarray(offset, offset + 4);
        const chroma = red - Math.max(green, blue);
        if (!alpha || chroma < 10) continue;
        const strength = Math.min(1, (chroma - 10) / 150);
        for (let channel = 0; channel < 3; channel++) {
            const value = Math.round(atlas.data[offset + channel] + delta[channel] * strength);
            atlas.data[offset + channel] = Math.min(255, Math.max(0, value));
        }
    }
}

fs.writeFileSync(path.join(__dirname, 'equipment-slot-art.png'), PNG.sync.write(atlas));
