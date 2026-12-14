const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict');
if(!require.extensions['.ts'])require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {ChatStore,CHAT_WORLD_KEEP,CHAT_ROOM_KEEP,tabChannel}=require('../assets/scripts/ChatStore.ts');

let clock=10_000;
const store=new ChatStore(()=>clock);
let notified=0;store.subscribe(()=>notified++);
const msg=(id,channel,text,extra={})=>({id,channel,userId:1,nickname:'甲',text,ts:id*10,...extra});

// Overhead speech observes accepted live messages only, not history or duplicates.
const speech = new ChatStore(() => clock), spoken = [];
const stopSpeech = speech.subscribeLive(entry => spoken.push(entry.id));
speech.applyHistory('world',[msg(90,'world','old')]);
assert.equal(speech.receive(msg(90,'world','old')),false);
assert.equal(speech.receive(msg(91,'world','new')),true);
stopSpeech();
speech.receive(msg(92,'world','later'));
assert.deepEqual(spoken,[91]);

// Empty by default: the preview samples are gone.
assert.deepEqual(store.view('综合',6),[]);

// World history merges with live messages and de-duplicates overlapping ids.
store.receive(msg(3,'world','三'));
store.applyHistory('world',[msg(1,'world','一'),msg(2,'world','二'),msg(3,'world','三')]);
assert.deepEqual(store.view('世界',6).map(m=>m.text),['一','二','三']);
assert.equal(store.receive(msg(2,'world','二')),false);

// A new server process reuses message IDs. Keep distinct messages and suppress exact replays.
const restarted = new ChatStore();
const beforeRestart = msg(1,'world','重启前',{ts:100});
const afterRestart = msg(1,'world','重启后',{ts:200});
restarted.applyHistory('world',[beforeRestart]);
restarted.applyHistory('world',[]);
assert.equal(restarted.receive(afterRestart),true);
assert.equal(restarted.receive(afterRestart),false);
restarted.applyHistory('world',[afterRestart]);
assert.deepEqual(restarted.view('世界',6),[beforeRestart,afterRestart]);

// Local history replaces per room; messages from a different room are ignored.
store.applyHistory('local',[msg(4,'local','本地',{roomId:'town:mengzhong'})],'town:mengzhong');
assert.equal(store.currentRoomId,'town:mengzhong');
assert.equal(store.receive(msg(5,'local','别处',{roomId:'field:squareForest'})),false);
store.receive(msg(6,'local','门口',{roomId:'town:mengzhong'}));
assert.deepEqual(store.view('当前',6).map(m=>m.text),['本地','门口']);

// 综合 merges both in time order; limit keeps the newest rows (collapsed 3 / expanded 6).
store.receive(msg(7,'world','七'));
assert.deepEqual(store.view('综合',6).map(m=>m.text),['一','二','三','本地','门口','七']);
assert.deepEqual(store.view('综合',3).map(m=>m.text),['本地','门口','七']);

// Caps: world 100, room 50.
for(let i=100;i<300;i++)store.receive(msg(i,'world','w'+i));
assert.equal(store.view('世界',1000).length,CHAT_WORLD_KEEP);
assert.equal(store.view('世界',1).at(-1).text,'w299');
store.applyHistory('local',Array.from({length:80},(_,i)=>msg(1000+i,'local','l'+i,{roomId:'town:mengzhong'})),'town:mengzhong');
assert.equal(store.view('当前',1000).length,CHAT_ROOM_KEEP);
assert.equal(store.view('当前',1000)[0].text,'l30');

// Changing to a single-player map clears the current channel only.
store.resetLocal();
assert.deepEqual(store.view('当前',6),[]);
assert.equal(store.currentRoomId,null);
assert.equal(store.view('世界',6).length,6);

// Draft validation mirrors server rules: trim, 30 chars, and a channel-specific interval.
assert.equal(store.validateDraft('   ').ok,false);
assert.equal(store.validateDraft('字'.repeat(31)).ok,false);
const ok=store.validateDraft(' 你好\n ');assert.equal(ok.ok,true);assert.equal(ok.text,'你好');
assert.equal(store.validateDraft('字'.repeat(30)).ok,true);
store.markSent();clock+=1999;
assert.equal(store.validateDraft('再来').ok,false);
clock+=1;assert.equal(store.validateDraft('再来').ok,true);
assert.equal(store.validateDraft('再来','world').ok,false);
clock+=2999;assert.equal(store.validateDraft('再来','world').ok,false);
clock+=1;assert.equal(store.validateDraft('再来','world').ok,true);

// Rejections are forwarded.
let rejection=null;store.subscribeRejections(r=>rejection=r);
store.rejected({code:'NO_ROOM',message:'当前地图没有其他玩家'});
assert.deepEqual(rejection,{code:'NO_ROOM',message:'当前地图没有其他玩家'});

assert.equal(tabChannel('综合'),'world');assert.equal(tabChannel('世界'),'world');assert.equal(tabChannel('当前'),'local');
assert.ok(notified>0);
console.log('PASS: chat store history merge, room isolation, caps, tab views and draft limits');
