const fs=require('node:fs'),a=require('node:assert/strict'),h=require('node:crypto');const p='assets/resources/data/maps/mengzhong.json';
const m=JSON.parse(fs.readFileSync(p,'utf8'));a.equal(m.revision,'mengzhong-open-inn-court-20261205');
const s=m.scene,k='court-inn-plate';const manifest=require('./manifest.json');
a.equal(s.props.find(v=>v.assetId===k).height,612);
Object.assign(s.assets[k],manifest.assets[k]);
a.equal(s.assets[k].height,612);
s.registrySha256=h.createHash('sha256').update(JSON.stringify([s.floorChunks,s.props,s.assets])).digest('hex');
const t=p+'.apron-writing';fs.writeFileSync(t,JSON.stringify(m,null,2)+'\n');fs.renameSync(t,p);
fs.copyFileSync(p,'E:/game/outputs/mengzhong-open-inn-court-20261205/installed-map.json');
