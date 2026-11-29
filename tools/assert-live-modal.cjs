const assert = require('node:assert/strict');

module.exports = async function assertLiveModal(page) {
    const start = await page.evaluate(() => {
        const game = __project.game;
        return { time: game.battle.time, capturesInput: game.pauseController.inputBlocked, paused: game.paused };
    });
    assert.equal(start.capturesInput, true);
    assert.equal(start.paused, false);
    await page.waitForFunction(time => {
        const game = __project.game;
        return game.pauseController.inputBlocked && !game.paused && game.battle.time > time
            && !game.actors.get(game.battle.hero.id).skeleton.paused;
    }, start.time, { timeout: 5000 });
};
