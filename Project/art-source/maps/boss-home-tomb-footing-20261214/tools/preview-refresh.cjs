// Refresh the local crypt preview only. Leave existing resource URLs available to open tabs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const src=path.resolve(__dirname,'..'),project=path.resolve(src,'../../..'),id=path.basename(src);
const staged=path.join(project,'build',id+'-review');
const live=path.join(project,'build','boss-home-crypt-review');
const revision=p=>fs.readFileSync(path.join(p,'boss-home.txt'),'utf8').trim();
assert.equal(revision(staged),id);
assert([id,require('../before/boss-home-tomb.json').revision].includes(revision(live)));
assert.equal(require(path.join(project,'assets/resources/data/maps/boss-home-tomb.json')).revision,id);
const entries=fs.readdirSync(staged).filter(n=>!['index.html','boss-home.txt'].includes(n));
for(const n of [...entries,'index.html','boss-home.txt'])fs.cpSync(path.join(staged,n),path.join(live,n),{recursive:true});
assert.equal(revision(live),id);console.log('Updated local preview',id);
