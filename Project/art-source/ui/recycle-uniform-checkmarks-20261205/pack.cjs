const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const ts = require('typescript');
const { PNG } = require('playwright-core/lib/utilsBundle');

const project = path.resolve(__dirname, '../../..');
const atlasName = 'recycle-body-controls.png';
const regionName = 'recycle-body-frames.json';
const originalArt = 'art-source/ui/recycle-shield-equipment-tab-edges-20261201/';
const originalRegions = 'art-source/ui/recycle-compact-settings-20261201/';
const paletteSource = 'art-source/ui/equipment-nine-tier-frame-colors-20261204/source.json';
const original = PNG.sync.read(fs.readFileSync(path.join(project, originalArt, atlasName)));
const regions = require(path.join(project, originalRegions, regionName));

require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, filename);
const { EQUIPMENT_TIERS, mixEquipmentColor } = require(path.join(project, 'assets/scripts/EquipmentPresentation.ts'));

const tiers = Object.entries(EQUIPMENT_TIERS);
const originalStyles = [0, 1, 2, 2, 3, 3, 3, 4, 5];
const ink = [48, 32, 26];
const cream = [255, 246, 233];
const atlas = new PNG({ width: original.width, height: original.height + 3 * 177 });
atlas.data.fill(0);
PNG.bitblt(original, atlas, 0, 0, original.width, original.height, 0, 0);

function pixel(image, x, y) {
    const i = 4 * (y * image.width + x);
    return Array.from(image.data.subarray(i, i + 3));
}

function smooth(low, high, value) {
    const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
    return t * t * (3 - 2 * t);
}

function brightness([red, green, blue]) {
    return .2126 * red + .7152 * green + .0722 * blue;
}

function distance(from, to) {
    return Math.max(...from.map((component, index) => Math.abs(component - to[index])));
}

function tint(tile, getColor) {
    const result = new PNG({ width: tile.width, height: tile.height });
    for (let y = 0; y < tile.height; y++) {
        for (let x = 0; x < tile.width; x++) {
            const i = 4 * (y * tile.width + x);
            const rgba = tile.data.subarray(i, i + 4);
            const rgb = rgba[3] ? getColor(Array.from(rgba.subarray(0, 3)), x, y) : rgba;
            for (let channel = 0; channel < 3; channel++) {
                result.data[i + channel] = Math.max(0, Math.min(255, Math.round(rgb[channel])));
            }
            result.data[i + 3] = rgba[3];
        }
    }
    return result;
}

function crop(region) {
    const [left, top, width, height] = region;
    const image = new PNG({ width, height });
    PNG.bitblt(original, image, left, top, width, height, 0, 0);
    return image;
}

function store(name, image, x, y, previous, tile) {
    // Duplicate edge pixels into the gutter for the original linear sampler.
    for (let row = -2; row < image.height + 2; row++) {
        for (let col = -2; col < image.width + 2; col++) {
            const fromY = Math.max(0, Math.min(image.height - 1, row));
            const fromX = Math.max(0, Math.min(image.width - 1, col));
            const source = 4 * (fromY * image.width + fromX);
            const destination = 4 * ((y + row) * atlas.width + x + col);
            image.data.copy(atlas.data, destination, source, source + 4);
        }
    }
    regions[name] = [x, y, image.width, image.height, ...previous.slice(4)];
    assert.equal(image.data.length, tile.data.length);
    for (let i = 3; i < image.data.length; i += 4) assert.equal(image.data[i], tile.data[i]);
}

function tintWithLight(value, midpoint, color, light, dark, treatment = 1) {
    const brightnessDifference = value - midpoint;
    const amount = Math.min(1, Math.abs(brightnessDifference) / (brightnessDifference >= 0 ? 255 - midpoint : midpoint));
    return mixEquipmentColor(color, brightnessDifference >= 0 ? light : dark, amount * treatment);
}

function tintFace(source, color, rim) {
    const midpoint = Math.round(source.height / 2);
    const originalPaper = pixel(source, 220, midpoint);
    const intendedPaper = mixEquipmentColor(cream, color, .25);
    const gemLight = brightness(pixel(source, 60, midpoint));
    const rowPapers = Array.from({ length: source.height }, (_, y) =>
        pixel(source, 220, Math.max(13, Math.min(source.height - 15, y))));
    return tint(source, (rgb, x, y) => {
        const paper = rowPapers[y];
        const contrast = distance(paper, rgb);
        const side = Math.min(x, y, source.width - 1 - x, source.height - 1 - y);
        const paperWeight = (1 - smooth(16, 49, contrast)) * smooth(3, 12, side);
        // Adjust the hue of the paper and soften its original light-to-dark range.
        const adjusted = rgb.map((value, i) => value + (intendedPaper[i] - originalPaper[i]) * paperWeight
            - (paper[i] - originalPaper[i]) * .43 * paperWeight);
        if (x < 25 || x > 104 || y < 12 || y > source.height - 10) return adjusted;

        // Isolate the painted jewel by its contrast against the surrounding paper.
        const gemWeight = smooth(17, 45, contrast);
        const jewel = tintWithLight(brightness(rgb), gemLight, color, [255, 253, 247], ink);
        const highlighted = mixEquipmentColor(jewel, rim, .13 * smooth(gemLight, 255, brightness(rgb)));
        return mixEquipmentColor(adjusted, highlighted, gemWeight);
    });
}

function insideCheck(x, y, width, height) {
    // Use the original overlay's rounded matte to preserve the gold artwork verbatim.
    const margin = 3, radius = 12, corner = margin + radius;
    const dx = Math.max(0, corner - x - .5, x + .5 - (width - corner));
    const dy = Math.max(0, corner - y - .5, y + .5 - (height - corner));
    return dx * dx + dy * dy <= radius * radius;
}

for (const [index, [tier, { color, rim }]] of tiers.entries()) {
    const style = originalStyles[index];
    const faceRegion = regions['manual-tier-' + style];
    const x = 2 + (index % 4) * 350;
    const y = original.height + 2 + Math.floor(index / 4) * 177;
    const face = crop(faceRegion);
    const coloredFace = tintFace(face, color, rim);
    store('tier-colored-' + tier, coloredFace, x, y, faceRegion, face);
    if (style === 2 || style === 3) regions['tier-paper-' + tier] = [x + 102, y + 17, 4, 70, 0, 0];

    for (const [offset, state] of ['checked', 'partial'].entries()) {
        const checkRegion = regions['manual-' + state + '-' + style];
        const check = crop(checkRegion);
        const left = checkRegion[4] - faceRegion[4];
        const top = checkRegion[5] - faceRegion[5];
        const withMatchingPaper = tint(check, (rgb, col, row) => {
            if (insideCheck(col, row, check.width, check.height)) return rgb;
            const oldPaper = pixel(face, left + col, top + row);
            const newPaper = pixel(coloredFace, left + col, top + row);
            const match = 1 - smooth(5, 29, distance(rgb, oldPaper));
            return rgb.map((value, i) => value + (newPaper[i] - oldPaper[i]) * match);
        });
        store('tier-' + state + '-' + tier, withMatchingPaper, x + offset * 64, y + 110, checkRegion, check);
    }
}

const originalSize = original.width * original.height * 4;
assert.deepEqual(atlas.data.subarray(0, originalSize), original.data, 'Original atlas pixels must stay intact.');

const encodeJson = data => Buffer.from(JSON.stringify(data, null, 2) + '\n');
const outputs = [
    ['assets/resources/art/' + atlasName, PNG.sync.write(atlas)],
    ['assets/resources/data/' + regionName, encodeJson(regions)],
];
const receipts = outputs.map(([runtime, bytes]) => ({
    runtime,
    master: path.relative(project, path.join(__dirname, path.basename(runtime))).split(path.sep).join('/'),
    sha256: createHash('sha256').update(bytes).digest('hex'),
}));
const source = encodeJson({
    revision: path.basename(__dirname),
    derivedFrom: originalArt + 'source.json',
    previousSource: 'art-source/ui/recycle-nine-tier-color-only-20261204/source.json',
    paletteSource,
    receipts,
});
const check = process.argv.includes('--check');
for (const [index, [, bytes]] of outputs.entries()) {
    const { runtime, master } = receipts[index];
    if (check) {
        assert.deepEqual(bytes, fs.readFileSync(path.join(project, master)), master);
        assert.deepEqual(bytes, fs.readFileSync(path.join(project, runtime)), runtime);
    } else {
        fs.writeFileSync(path.join(project, master), bytes);
    }
}
if (check) assert.deepEqual(source, fs.readFileSync(path.join(__dirname, 'source.json')));
else fs.writeFileSync(path.join(__dirname, 'source.json'), source);
