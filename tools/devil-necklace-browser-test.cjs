// Reuse the necklace integration matrix; Equipment.range sorts aggregate endpoints.
const fs=require('node:fs'),Module=require('node:module'),path=require('node:path');
process.env.NECKLACE_VERSION='devil-necklace-installed-20261103';
process.env.NECKLACE_ID='necklace-devil-necklace-8x-20261103';
const source=path.join(__dirname,'ghost-necklace-browser-test.cjs');
const expected='[base[0]+(item.attack?.[0]??0),base[1]+(item.attack?.[1]??0)]';
const text=fs.readFileSync(source,'utf8');
if(!text.includes(expected))throw Error('Necklace browser harness contract changed');
const run=new Module(source,module);run.filename=source;run.paths=module.paths;
run._compile(text.replace(expected,expected+'.sort((a,b)=>a-b)'),source);
