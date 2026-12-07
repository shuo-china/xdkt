const fs = require('node:fs');
const ts = require('typescript');

if (!require.extensions['.ts']) {
    require.extensions['.ts'] = (module, file) => {
        const {outputText} = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
            compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020},
        });
        module._compile(outputText, file);
    };
}

module.exports = {
    Battle: require('../assets/scripts/Battle.ts').Battle,
    EconomyStore: require('../assets/scripts/EconomyStore.ts').EconomyStore,
    cumulativeExperience: require('../assets/scripts/WarriorProgression.ts').cumulativeExperience,
    original: require('../assets/resources/data/original.json'),
    config: require('../assets/resources/data/economy-config.json'),
    bag: require('../assets/resources/data/backpack-catalog.json').items,
    stones: require('../assets/resources/data/recovery-stones.json').items,
};
