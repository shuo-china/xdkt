const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const catalog = require('../assets/resources/data/backpack-catalog.json').items;
const prices = new Map(require('../assets/resources/data/economy-config.json').recycle.map(row => [row.itemId,row.shopGold]));
const origin = process.env.PROJECT_TEST_ORIGIN || 'http://127.0.0.1:9678';
const out = process.env.SHOP_TEST_OUTPUT || path.resolve(__dirname,'../../outputs/equipment-shop-three-concepts-20261115');
const draw = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
const ready = page => page.waitForFunction(() => window.__demoReady && __project.game.economyReady,null,{timeout:90000});
const save = page => page.evaluate(() => __project.game.economy.snapshot);
const setGold = (page,gold) => page.evaluate(amount => __project.game.economy.transaction(s => {s.gold=amount;}),gold);

async function tap(page,name,touch) {
    await draw(page);
    const point = await page.evaluate(name => {
        const game = __project.game, canvas = document.querySelector('canvas'), bounds = canvas.getBoundingClientRect();
        const view = game.hud.getComponentsInChildren('cc.UITransform').find(t => t.node.name===name && t.node.activeInHierarchy);
        if (!view) throw Error('Missing '+name);
        const pos = game.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(view.node.worldPosition);
        return [bounds.left+pos.x*bounds.width/canvas.width,bounds.bottom-pos.y*bounds.height/canvas.height];
    },name);
    if (touch) await page.touchscreen.tap(...point);
    else await page.mouse.click(...point);
    await draw(page);
}

async function check(browser,width,height) {
    const touch = width<600, ctx = await browser.newContext({viewport:{width,height},hasTouch:touch,deviceScaleFactor:touch?2:1});
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror',e => errors.push(e.message));
    page.on('console',m => {if (['warning','error'].includes(m.type())) errors.push(m.text());});
    try {
        await page.goto(origin+'/?map=mengzhong'); await ready(page);
        for (const [npc,kind] of [['weapons','weapon'],['tailor','outfit'],['jeweller','bracelet']]) {
            assert(await page.evaluate(npc => __project.game.npcDialogue.open(npc),npc));
            await page.waitForFunction(() => __project.ui.equipmentShop.root.activeInHierarchy);
            await draw(page);
            const id = await page.evaluate(useLast => {
                const shop = __project.ui.equipmentShop;
                if (useLast) shop.scroll.scrollToBottom(0);
                return (useLast?shop.items.at(-1):shop.items[0]).id;
            },width===320 && kind==='weapon');
            assert.equal(catalog.find(i => i.id===id).kind,kind);
            const price = prices.get(id);
            await setGold(page,width===320?price:2*price);
            const offset = await page.evaluate(() => __project.ui.equipmentShop.scroll.getScrollOffset().y);
            await tap(page,(width===320?'ShopItem-':'ShopPurchase-')+id,touch);
            assert.equal(await page.evaluate(() => __project.ui.state.detail?.itemId),id);
            const before = await save(page);
            if (kind==='weapon') await page.screenshot({path:path.join(out,'implementation-'+width+'-detail.png')});
            await tap(page,'ShopDetailPurchase',touch);
            const after = await save(page);
            assert.equal(after.gold,before.gold-price);
            assert.equal(after.yuanbao,before.yuanbao);
            assert.equal(after.instances.length,before.instances.length+1);
            assert.equal(after.instances.at(-1).catalogId,id);
            if (kind==='weapon') {
                const result = await page.evaluate(id => {
                    const ui = __project.ui, shop = ui.equipmentShop;
                    const value = shop.rows.find(row => row.name==='ShopItem-'+id).getChildByName('ShopPrices')
                        .getChildByName('ShopPrice-goldValue').getComponent('cc.Label');
                    return {detail:ui.state.detail,visible:ui.detailRoot.activeInHierarchy,list:shop.root.activeInHierarchy,
                        page:ui.state.page,offset:shop.scroll.getScrollOffset().y,notice:ui.messages.textFor(ui),price:value.string};
                },id);
                assert.deepEqual(result,{detail:null,visible:false,list:true,page:'shop',offset,notice:'购买成功',
                    price:price.toLocaleString('en-US')+'/'+after.gold.toLocaleString('en-US')});
                await page.screenshot({path:path.join(out,'implementation-'+width+'-list.png')});
                await tap(page,'ShopPurchase-'+id,touch);
                assert.equal(await page.evaluate(() => __project.ui.state.detail?.itemId),id);
                await setGold(page,price-1);
                const short = await save(page);
                await tap(page,'ShopDetailPurchase',touch);
                assert.deepEqual(await save(page),short);
                assert.equal(await page.evaluate(() => __project.ui.detail.snapshot().notice),'金币不足');
                assert(await page.evaluate(() => __project.ui.detailRoot.activeInHierarchy));
            } else assert.equal(await page.evaluate(() => __project.ui.state.detail?.itemId),id);
            await page.keyboard.press('Escape');
            assert.equal(await page.evaluate(() => __project.ui.state.depth),1);
            await page.keyboard.press('Escape');
            assert.equal(await page.evaluate(() => __project.ui.state.depth),0);
        }
        const saved = await save(page);
        await page.reload(); await ready(page);
        assert.deepEqual(await save(page),saved);
        assert.deepEqual(errors,[]);
        console.log('PASS',width,height,page.url(),'weapon purchase returns to list, failed purchase stays in detail, wallet and inventory persist');
    } finally { await ctx.close(); }
}

(async () => {
    fs.mkdirSync(out,{recursive:true});
    const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
    try { for (const [w,h] of [[390,844],[320,568],[1280,900]]) await check(browser,w,h); }
    finally { await browser.close(); }
})().catch(e => {console.error(e);process.exitCode=1;});
