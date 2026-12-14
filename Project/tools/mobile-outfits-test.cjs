// Exercise ordinary equipment detail buttons using isolated, level-qualified items.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const project = path.resolve(__dirname, '..');
const release = process.argv[2];
assert.match(release, /^[0-9a-f]{16}$/);
const resources = path.join(project, 'assets/resources');
const read = p => JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
const catalog = read(path.join(resources, 'data/outfit-art.json'));
const expected = catalog.outfits.map(outfit => {
    const base = path.join(resources, outfit.skeleton);
    const pages = Object.fromEntries(fs.readFileSync(base + '.atlas', 'utf8').split(/\r?\n/)
        .filter(line => line.endsWith('.png')).map(name =>
            [path.parse(name).name, read(path.join(path.dirname(base), name + '.meta')).uuid]));
    return { id: outfit.id, skeleton: read(base + '.skel.meta').uuid, pages, cape: !!outfit.backAccessory };
});
const output = path.join(process.env.MOBILE_QA_OUTPUT || path.join(project, 'reports/h5-download-budget', release), 'outfit-bindings.json');
const ready = page => page.waitForFunction(() => window.__demoReady && window.__project?.game.map.id === 'mengzhong');

async function clickEquipment(page, id, remove, slot = 'outfit') {
    const point = await page.evaluate(async ({id, remove, slot}) => {
        const g = __project.game, ui = g.popups;
        if (ui.state.page !== 'equipment') await g.openPopup('equipment');
        ui.showDetail(g.equipmentStore.findItem(id), remove ? slot : undefined);
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        const node = ui.detail.actionNodes.find(n => n.name === 'EquipAction-' + slot);
        if (!node?.activeInHierarchy || ui.detail.actions[0].label !== (remove ? '卸下' : '穿戴')) throw Error('Incorrect equipment button: ' + slot);
        const canvas = g.canvas.getComponent('cc.Canvas'), world = canvas.cameraComponent, at = node.worldPosition;
        const height = world.orthoHeight * 2, width = height * world.camera.aspect;
        const bounds = document.querySelector('canvas').getBoundingClientRect(), origin = g.canvas.worldPosition;
        return {x: bounds.left + (.5 + (at.x-origin.x)/width)*bounds.width,
            y: bounds.top + (.5 - (at.y-origin.y)/height)*bounds.height};
    }, {id, remove, slot});
    await page.mouse.click(point.x, point.y);
    await page.waitForFunction(({id, remove, slot}) => {
        const g = __project.game;
        return !g.popups.state.detail && (remove ? !g.economy.equipped[slot] : g.economy.equipped[slot] === id);
    }, {id, remove, slot}, {timeout: 12000});
}

// Compare the actual draw batches to the current pose, including body slots
// with as few triangles as the weapon. Atlas bindings alone cannot detect this.
async function checkDraws(page) {
    return page.evaluate(async () => {
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        const g = __project.game, ui = g.popups, world = g.actors.get(0);
        const preview = ui.state.page === 'equipment' ? ui.preview : ui.character.preview;
        function check(skeleton, back) {
            const data = skeleton.skeletonData, weapon = g.weaponTextures[g.weaponId];
            if (data !== g.skeletons.hero) throw Error('Wrong outfit ' + g.outfitId);
            if (g.outfitBack) {
                const frame = back?.getComponent('cc.Sprite')?.spriteFrame;
                if (frame !== g.sprites['outfit-back'] || !frame.texture.getGFXTexture()) throw Error('Missing back accessory');
            } else if (back) throw Error('Unexpected back accessory');
            const body = data.textures[data.textureNames.findIndex(name => name.startsWith('human.'))];
            const draws = skeleton._drawList.data.slice(0, skeleton._drawList.length);
            let batch = 0, count = 0, indices = 0;
            for (const slot of skeleton._skeleton.drawOrder) {
                const attachment = slot.getAttachment();
                if (!slot.bone.active || !attachment) continue;
                const isWeapon = slot.data.name === 'archer24';
                const texture = isWeapon ? weapon : body;
                const draw = draws[batch];
                if (!draw?.texture?.getGFXTexture() || (texture && draw.texture !== texture))
                    throw Error('Wrong draw texture for ' + g.outfitId + '/' + g.weaponId + ' at ' + slot.data.name);
                if (isWeapon && (slot.color.a > 0) !== !!weapon) throw Error('Wrong weapon visibility');
                count += attachment.triangles.length;
                indices += attachment.triangles.length;
                if (count > draw.indexCount) throw Error('Incomplete mesh at ' + slot.data.name);
                if (count === draw.indexCount) { batch++; count = 0; }
            }
            if (!indices || batch !== draws.length || count) throw Error('Incomplete draw list');
            return indices;
        }
        return {page: ui.state.page, weapon: g.weaponId, outfit: g.outfitId,
            world: check(world.skeleton, world.root.getChildByName('OutfitBackAccessory')),
            preview: check(preview.skeleton, preview.back)};
    });
}

async function inspect(page, target) {
    const row = await page.evaluate(() => {
        const g = __project.game, actor = g.actors.get(0), data = actor.skeleton.skeletonData;
        const pages = Object.fromEntries(data.textureNames.map((name,i) => {
            const tex = data.textures[i];
            if (!tex?.getGFXTexture()) throw Error('Missing GPU texture '+name);
            return [name.split('.')[0], (tex.image?._uuid || tex._uuid).split('@')[0]];
        }));
        return {id: g.outfitId, skeleton: data._uuid, pages, cape: !!actor.root.getChildByName('OutfitBackAccessory'),
            sameData: data === g.outfitSkeletons[g.outfitId],
            animation: actor.skeleton.getCurrent(0)?.animation?.name, slot: g.economy.equipped.outfit || null};
    });
    assert.equal(row.id, target.id);
    assert.equal(row.skeleton, target.skeleton);
    assert.deepEqual(row.pages, target.pages);
    assert.equal(row.cape, target.cape);
    assert.ok(row.sameData && row.animation);
    return row;
}

async function checkCombinations(page, ids, weapons) {
    const results = [];
    for (const outfit of expected) {
        await page.evaluate(id => __project.game.equipmentStore.equip('outfit', id), ids[outfit.id]);
        for (const weapon of weapons) {
            await page.evaluate(async id => {
                const g = __project.game;
                await g.equipmentStore.equip('weapon', id);
                g.openNavigationPage('equipment');
            }, ids[weapon]);
            const equipment = await checkDraws(page);
            await page.evaluate(() => __project.game.openNavigationPage('character'));
            const character = await checkDraws(page);
            for (const row of [equipment, character]) {
                assert.equal(row.outfit, outfit.id);
                assert.equal(row.weapon, weapon);
            }
            results.push({outfit: outfit.id, weapon, equipment: equipment.preview, character: character.preview});
        }
    }
    return results;
}

async function main() {
    const env = {...process.env, DEMO_RELEASE: release, PORT: '0', HOST: '127.0.0.1'};
    delete env.DEMO_BUILD_ROOT;
    const server = spawn(process.execPath, ['tools/serve.cjs'], {cwd: project, env, windowsHide: true});
    let browser;
    const report = {release, equipped: [], draws: [], issues: []};
    try {
        const url = await new Promise((resolve,reject) => {
            server.once('error', reject);
            server.once('exit', code => reject(Error('Preview server exited ' + code)));
            server.stdout.once('data', data => resolve(data.toString().trim().split(' ').at(-1)));
        });
        browser = await chromium.launch({channel: 'chrome', args: ['--no-proxy-server','--enable-unsafe-swiftshader']});
        const page = await browser.newPage({viewport: {width:390,height:844}, deviceScaleFactor:2});
        await page.addInitScript(() => performance.setResourceTimingBufferSize(16000));
        page.on('pageerror', e => report.issues.push(e.message));
        page.on('console', m => {if (m.type() === 'error') report.issues.push(m.text());});
        page.on('response', r => {if (r.status() >= 400) report.issues.push(r.status() + ' ' + r.url());});
        await page.goto(url); await ready(page);
        const ids = await page.evaluate(() => {
            const g = __project.game, e = g.economy;
            return e.transaction(save => {
                save.experienceMilli = 10_000_000_000;
                return Object.fromEntries(g.equipmentItems.filter(x => x.kind === 'outfit' || x.kind === 'weapon').map(item => {
                    const owned = save.instances.find(instance => instance.catalogId === item.id) || e.addInstance(save, item.id);
                    return [item.equipId, owned.instanceId];
                }));
            });
        });
        const defaultOutfit = expected.find(x => x.id === catalog.defaultId);
        const weapons = await page.evaluate(() => __project.game.weapons.map(w => w.id));
        await clickEquipment(page, ids[defaultOutfit.id], true);
        report.initialUnequip = await inspect(page, defaultOutfit);
        for (const [index, outfit] of expected.entries()) {
            await clickEquipment(page, ids[outfit.id], false);
            const weapon = weapons[Math.round((index + 1) * (weapons.length - 1) / expected.length)];
            await clickEquipment(page, ids[weapon], false, 'weapon');
            report.equipped.push(await inspect(page, outfit));
            report.draws.push(await checkDraws(page));
            await page.evaluate(() => __project.game.openNavigationPage('character'));
            report.draws.push(await checkDraws(page));
        }
        const canonical = await page.evaluate(ids => performance.getEntriesByType('resource')
            .filter(r => ids.some(id => r.name.includes(id + '.') && r.name.endsWith('.bin')))
            .map(r => ({url:new URL(r.name).pathname, body:r.encodedBodySize, transfer:r.transferSize})), expected.map(o=>o.skeleton));
        assert.equal(new Set(canonical.map(r=>r.url)).size, 1, 'Outfits must resolve to one native skeleton URL');
        assert.ok(canonical.filter(r=>r.transfer>0).length === 1, 'Outfit binary was downloaded multiple times');
        report.skeletonRequests = canonical;
        report.combinations = await checkCombinations(page, ids, weapons);
        // Leave the profile hidden while the two-entry appearance caches turn over,
        // then return to the same two IDs it last displayed.
        await page.evaluate(async ({outfits, weapons}) => {
            const g = __project.game;
            g.openNavigationPage('equipment');
            for (let i = 0; i < outfits.length; i++) {
                await g.equipmentStore.equip('outfit', outfits[i]);
                await g.equipmentStore.equip('weapon', weapons[i]);
            }
            g.openNavigationPage('character');
        }, {outfits: [expected[0], expected[1], expected.at(-1)].map(o => ids[o.id]),
            weapons: [weapons[0], weapons[1], weapons.at(-1)].map(w => ids[w])});
        report.draws.push(await checkDraws(page));
        await page.reload(); await ready(page);
        report.restored = await inspect(page, expected.at(-1));
        await clickEquipment(page, ids[weapons.at(-1)], true, 'weapon');
        report.draws.push(await checkDraws(page));
        await page.evaluate(() => __project.game.openNavigationPage('character'));
        report.draws.push(await checkDraws(page));
        await clickEquipment(page, ids[expected.at(-1).id], true);
        await page.reload(); await ready(page);
        report.restoredEmptySlot = await inspect(page, defaultOutfit);
        assert.equal(report.restoredEmptySlot.slot, null);
        assert.deepEqual(report.issues, []);
        report.passed = true;
    } catch (error) {
        report.failure = String(error);
        throw error;
    } finally {
        await browser?.close();
        server.kill();
        fs.mkdirSync(path.dirname(output), {recursive:true});
        fs.writeFileSync(output, JSON.stringify(report, null, 2));
    }
}
main().catch(error => {console.error(error); process.exitCode = 1;});
