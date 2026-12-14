// Export the approved vector controls at 3x, retaining alpha and space for the shadows.
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('../../../node_modules/playwright');

async function main() {
    const preview = path.resolve(__dirname, '../../../../outputs/minimap-design-20261129-v2/minimap-preview.html');
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 64, height: 80 }, deviceScaleFactor: 3 });
        await page.goto(pathToFileURL(preview).href + '?view=compact');
        await page.evaluate(() => {
            document.body.className = 'flat';
            const root = document.getElementById('root');
            root.replaceChildren();
            for (const [index, kind] of ['mini', 'large-map'].entries()) {
                const frame = document.createElement('div');
                frame.className = kind;
                Object.assign(frame.style, { left: '6px', top: (6 + index * 40) + 'px', width: '28px', height: '28px' });
                const inset = document.createElement('span');
                inset.className = 'map-viewport';
                inset.style.background = 'transparent';
                frame.append(inset);
                root.append(frame);
            }
            for (const [kind, x, y] of [['player', 50, 10], ['boss', 50, 30], ['mob', 46, 46]]) {
                const icon = token(kind);
                Object.assign(icon.style, { position: 'absolute', left: x+'px', top: y+'px', transform: 'translate(-50%,-50%)' });
                root.append(icon);
            }
        });
        await page.screenshot({ path: path.join(__dirname, 'skin.png'), omitBackground: true });
    } finally {
        await browser.close();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
