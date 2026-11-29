/** Read-only asset audit. Writes documentation data under reports, never game assets. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const project = path.resolve(__dirname, '..');
const root = path.dirname(project);
const core = require(path.join(root, 'Demo/tools/hero-basic-sword-core.cjs'));
const output = path.join(project, 'reports/monster-actions-20261101');
const read = p => fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '');
const json = p => JSON.parse(read(p));
const hash = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const relative = p => path.relative(root, p).replaceAll('\\', '/');
const receipt = p => ({path: relative(p), sha256: hash(p)});
function snapshot(dir) {
  return fs.readdirSync(dir, {withFileTypes: true}).sort((a,b) => a.name.localeCompare(b.name)).flatMap(e => {
    const file = path.join(dir, e.name);
    return e.isDirectory() ? snapshot(file) : [receipt(file)];
  });
}
function skeleton(base) {
  const atlasFile = base + '.atlas', atlasText = read(atlasFile);
  const file = fs.existsSync(base + '.skel') ? base + '.skel' : base + '.json';
  let data;
  if (file.endsWith('.skel')) data = core.read(fs.readFileSync(file), atlasText).data;
  else {
    const s = core.runtime(), sizes = {};
    for (const m of atlasText.matchAll(/([^\r\n]+\.png)\r?\nsize: (\d+),\s*(\d+)/g))
      sizes[m[1]] = {width: +m[2], height: +m[3]};
    const atlas = new s.TextureAtlas(atlasText, name => ({setFilters(){}, setWraps(){}, getImage(){
      assert(sizes[name], 'Missing atlas page size: ' + name); return sizes[name];
    }}));
    data = new s.SkeletonJson(new s.AtlasAttachmentLoader(atlas)).readSkeletonData(json(file));
  }
  return {file: receipt(file), atlas: receipt(atlasFile), animations: data.animations.map(a => ({
    name: a.name, durationSeconds: a.duration, timelineCount: a.timelines.length
  }))};
}
function inventory(folder) {
  const catalogFile = path.join(root, folder, 'assets/resources/data/monster-catalog.json');
  const monsters = json(catalogFile).monsters.filter(m => m.skeleton).map(m => {
    const base = path.join(root, folder, 'assets/resources', m.skeleton);
    const authored = skeleton(base), runtime = skeleton(base + 'Pixels');
    assert.deepEqual(authored.animations, runtime.animations, m.id + ': base/Pixels animation metadata differs');
    const names = runtime.animations.map(a => a.name);
    for (const name of ['idle', 'run', 'attack', 'die']) assert(names.includes(name), m.id + ': missing ' + name);
    return {...m, authored, runtime, capabilities: {
      idle: names.includes('idle'), movement: names.filter(n => ['walk', 'run'].includes(n)),
      attack: names.includes('attack'), hurtClip: names.includes('hurt'), death: names.includes('die'),
      birthClips: names.filter(n => /birth|spawn|appear/i.test(n)),
      extraUnassignedClips: names.filter(n => !['idle','walk','run','attack','hurt','die'].includes(n) && !/birth|spawn|appear/i.test(n))
    }};
  });
  return {catalog: receipt(catalogFile), count: monsters.length, monsters};
}
const before = snapshot(path.join(project, 'assets'));
const current = inventory('Project'), demo = inventory('Demo');
assert.deepEqual(current.monsters.map(m => m.id).sort(), ['chicken','deer','redSnake']);
const behavior = {
  chicken: {spawn:'idle immediately', chase:'run', return:'walk', attack:{clip:'attack',timeScale:0.75},
    hurt:'hurt only when alive and not attacking; tint on hit', death:'die then fade',
    proposal:{spawn:{mode:'instant',clip:null},idle:'idle',move:{normal:'walk',chase:'run'},attack:'attack',hurt:{mode:'clip_or_tint',clip:'hurt'},die:'die'}},
  deer: {spawn:'idle immediately; birth_summon is not called', chase:'run', return:'run', attack:{clip:'attack',timeScale:5/6},
    hurt:'tint only; no hurt clip', death:'die then fade',
    proposal:{spawn:{mode:'clip',clip:'birth_summon',status:'available but not integrated'},idle:'idle',move:{normal:'run',chase:'run'},attack:'attack',hurt:{mode:'tint',clip:null},die:'die'}},
  redSnake: {spawn:'idle immediately', chase:'run', return:'run; walk exists but is not selected', attack:{clip:'attack',timeScale:1},
    hurt:'tint only; no hurt clip', death:'die then fade',
    proposal:{spawn:{mode:'instant',clip:null},idle:'idle',move:{normal:'walk',chase:'run'},attack:'attack',hurt:{mode:'tint',clip:null},die:'die'}}
};
for (const m of current.monsters) {
  if(m.capabilities.hurtClip){
    behavior[m.id].hurt='hurt only when alive and not attacking; tint on hit';
    behavior[m.id].proposal.hurt={mode:'clip_or_tint',clip:'hurt'};
  }
  m.currentAndProposed = behavior[m.id];
  m.referenceAtlasId = {chicken:'appr-160',deer:'appr-161',redSnake:'appr-36'}[m.id];
}
const atlasFile = path.join(root, '传奇图鉴/07_怪物/怪物资源清单.json');
const atlasRoot = path.join(root, '传奇图鉴');
const atlas = json(atlasFile).monsters.map(m => ({
  id:m.id, name:m.name, category:m.category, status:m.status, source:m.source,
  actionTemplate:m.action_template || null, basis:m.basis || null,
  actions:m.actions || [],
  previews:(m.action_previews || []).map(p => ({...p, fileExists:fs.existsSync(path.join(atlasRoot,p.file))})),
  birthAssessment:'not explicitly labeled in this index; this does not prove absence',
  runAssessment:'not explicitly labeled in this index; Walk is not proof of a separate Run clip',
  specialAssessment:'Critical/slot3..slot9 remain unclassified; do not infer birth, rage, skill damage or timing'
}));
assert.equal(new Set(atlas.map(m => m.id)).size, atlas.length);
assert(atlas.every(m => m.previews.every(p => p.fileExists)), 'Missing indexed preview file');
const tally = values => values.reduce((out,v) => (out[v]=(out[v]||0)+1,out),{});
const evidenceFile = path.join(project,'assets/scripts/DemoGame.ts');
const battleFile = path.join(project,'assets/scripts/Battle.ts');
function evidence(file, needle) {
  const lines = read(file).split(/\r?\n/), index = lines.findIndex(l => l.includes(needle));
  assert(index >= 0, 'Code evidence changed: ' + needle);
  return {path:relative(file),line:index+1,text:lines[index].trim()};
}
const result = {
  version:'monster-action-study-20261101', date:'2026-11-01', status:'inventory_and_proposal_only',
  scope:'Project current roster; Demo assets for future reuse; existing Legend atlas entries including NPCs, effects and missing images',
  method:'Spine 3.8 deserialization of both authored and actively loaded Pixels files; source-code inspection; no new in-game playback or visual QA',
  sourceCautions:['Legend atlas timings are reference templates, not measured official live-client timings.',
    'Spine clip duration is not the attack interval or damage time.',
    'Open-source Mir clients establish reference behavior only, not every official release.',
    'Demo extra skill and loop clips are not assigned combat abilities.'],
  proposedContract:{core:['spawn','idle','move','attack','hurt','die'],optional:['run','skill','appear','hide','transform','revive'],
    statesNotRequiringNewClips:['dead/corpse','despawn','stun'],
    fallback:{spawn:'instant idle when no birth clip; common arrival effect optional',move:'use declared locomotion; never invent missing walk',
      hurt:'tint when no hurt clip or when reaction would interrupt attack',dead:'hold die last frame until configured removal'},
    gameplay:'Preserve current movement speed, 400ms monster hit, attack cooldown and 5000ms respawn until separately implementing behavior.'},
  project:current, demoAssetReserve:demo,
  legendAtlas:{file:receipt(atlasFile),entryCount:atlas.length,categoryCounts:tally(atlas.map(m=>m.category)),
    statusCounts:tally(atlas.map(m=>m.status)),actionKeyCounts:tally(atlas.flatMap(m=>m.actions.map(a=>a.key))),
    entriesWithPreviews:atlas.filter(m=>m.previews.length).length,
    entriesWithoutPreviews:atlas.filter(m=>!m.previews.length).length,entries:atlas},
  codeEvidence:[
    evidence(evidenceFile,"this.load(source+'Pixels'"),evidence(evidenceFile,"skeleton.setAnimation(0,'idle',true)"),
    evidence(evidenceFile,"e.type==='spawn'"),evidence(evidenceFile,"target.kind==='chicken'||target.kind==='deer'"),
    evidence(evidenceFile,"u.kind==='chicken'&&u.state==='return'"),evidence(evidenceFile,'v.deathAge+=dt'),
    evidence(battleFile,"export type State"),evidence(battleFile,'this.respawns.set(target.id,this.time+5000)')],
  externalReferences:[
    {url:'https://github.com/pyq0109/mirgo/blob/8443cfb14520d1a66b22393644a290c6ef7a3a7e/cmd/client/actor.go',use:'MonsterAction versus HumanAction; atlas template source'},
    {url:'https://github.com/Suprcode/Crystal/blob/master/Client/MirObjects/Frames.cs',use:'DefaultMonster: Standing, Walking, Attack1, Struck, Die, Dead, Revive'},
    {url:'https://github.com/Suprcode/Crystal/blob/master/Client/MirObjects/MonsterObject.cs',use:'Appear/Show/Hide/Stoned/transform branches; non-universal special actions'}],
  receipts:[receipt(evidenceFile),receipt(battleFile),receipt(path.join(project,'assets/scripts/MonsterConfig.ts'))]
};
assert.deepEqual(snapshot(path.join(project, 'assets')), before, 'Project runtime assets changed during audit');
result.validation = {projectRuntimeFilesChecked:before.length,projectRuntimeChanged:0,
  projectMonsters:current.count,demoMonsters:demo.count,
  parsedSkeletonFiles:2*(current.count+demo.count),
  baseAndPixelsAnimationMetadataMatch:true,indexedPreviewPathsExist:true};
fs.mkdirSync(output,{recursive:true});
fs.writeFileSync(path.join(output,'inventory.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({output:relative(path.join(output,'inventory.json')), ...result.validation,
  atlasEntries:atlas.length,atlasWithPreviews:result.legendAtlas.entriesWithPreviews},null,2));
