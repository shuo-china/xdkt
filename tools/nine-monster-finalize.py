"""Verify the nine imports together with explicit later roster amendments."""
from pathlib import Path
import copy,hashlib,json,runpy,sys
R=Path(__file__).resolve().parents[1];V='nine-monster-map-rosters-20261105';P=R/'reports'/V
ns=runpy.run_path(str(R/'tools/nine-monster-rosters.py'),run_name='nine_monster_library')
read=ns['read'];sha=ns['sha'];write=ns['write'];reg=read(R/'art-source/monsters'/V/'registration.json')
def amendment():
 active=read(R/'art-source/monsters/nine-map-rosters-active.json')
 if not active.get('amendmentSource'):return None
 assert active['amendmentRevision']=='zuma-spiders-map-rosters-20261105','Review unfamiliar later roster amendment'
 return read(R/active['amendmentSource'])
def verify():
 amended=amendment();baseline=read(P/'Project-before-assets.json');owned=read(P/'own-after-assets.json');asset_count=0
 for item in reg['receipts']:
  assert sha(R/item['runtime'])==sha(R/item['master'])==sha(item['source'])==item['sha256'];asset_count+=1
 for slug in reg['placements']:
  rel='assets/resources/data/maps/'+slug+'.json';expected=read(P/'before'/rel);expected.update(copy.deepcopy(reg['placements'][slug]));expected['safeZone']=False
  if amended:expected.update(copy.deepcopy(amended['changes'].get(slug,{})))
  assert read(R/rel)==expected,slug
 for rel,h in owned.items():
  if rel.startswith('assets/resources/spine/') or rel.startswith('assets/scripts/') or rel.endswith('monster-catalog.json') or rel.endswith('monster-pixels.json'):assert sha(R/rel)==h,rel
 expected=read(P/'before/assets/resources/data/economy-config.json')
 if amended:next(b for b in expected['bosses'] if b['existingResourceId']=='zumaLeader').update(name='祖玛教主',enabled=True,currentDeployedMapId='plagueLand')
 assert read(R/'assets/resources/data/economy-config.json')==expected
 protected=[]
 for rel,h in baseline.items():
  if rel.startswith('assets/resources/maps/') or (rel.startswith('assets/resources/data/maps/') and rel not in reg['ownRuntimeFiles']):assert sha(R/rel)==h,rel;protected.append(rel)
 assert sha(R/'assets/scripts/DemoGame.ts')==baseline['assets/scripts/DemoGame.ts'];assert sha(R/'assets/scripts/EconomyStore.ts')==baseline['assets/scripts/EconomyStore.ts']
 current_rosters={slug:{k:v for k,v in read(R/'assets/resources/data/maps'/(slug+'.json')).items() if k.endswith('Spawns') and v} for slug in reg['placements']}
 write(P/'final-import-validation.json',{'passed':True,'exactImportedAssets':asset_count,'allNinePlacementsRetained':True,'currentRosters':current_rosters,'explicitConcurrentAmendment':amended['revision'] if amended else None,'protectedMapFiles':len(protected),'rendererAndEconomyCodeUnchanged':True})
 print('PASS nine source imports/placements, protected maps, exact explicit later roster/economy amendments')
def compiled():ns['compiled']()
def scope():ns['scope']()
def record():
 import shutil
 verify();compiled();scope()
 reports={name:read(P/(name+'.json')) for name in ['logic-validation','browser-validation','main-current-validation','final-import-validation','compiled-validation','scope-validation']}
 assert all(v.get('passed') for k,v in reports.items() if k!='scope-validation')
 target=R/'art-source/monsters'/V/'validated-build-source'
 sources=['assets/scripts/'+n for n in reports['compiled-validation']['completeCurrentSources']]
 sources+=['assets/resources/data/'+n+'.json' for n in ns['DATA']+['economy-config']]
 manifest={}
 for rel in sources:
  dst=target/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(R/rel,dst);manifest[rel]=sha(dst)
 write(target/'sha256.json',manifest)
 logic=reports['logic-validation'];scope_report=reports['scope-validation']
 summary={'revision':V,'passed':True,'placements':reg['placements'],'exactSourceAssets':27,'movementTicks':sum(r['movementTicks'] for r in logic['results']),'nativePoses':logic['poseCount'],'nativeVertices':logic['vertexCount'],'sourceClips':sum(len(r['clips']) for r in logic['results']),'browserGroups':reports['browser-validation']['groups'],'browserBase':reports['browser-validation']['base'],'currentMainValidation':'main-current-validation.json','currentCompiledValidation':'compiled-validation.json','validatedSourceManifest':str((target/'sha256.json').relative_to(R)).replace('\\','/'),'scope':'scope-validation.json','ownRuntimeChanged':9,'ownRuntimeAdded':63,'ownRuntimeDeleted':0,'demoPreserved':scope_report['Demo']['preserved'],'concurrentAmendment':reports['final-import-validation']['explicitConcurrentAmendment'],'iabObserved':'Formal lostDesert page loaded at default viewport; no manual inventory/storage edits','limitations':['Detailed browser matrix uses the pre-amendment frozen build; main-current check covers current five-map rosters and economy.','No physical phone or native touch test.','Concurrent equipment UI and later boss/spider behavior are not claimed as fully tested by this task.']}
 write(P/'summary.json',summary)
 active_path=R/'art-source/monsters/nine-map-rosters-active.json';active=read(active_path)
 active.update(verificationTool='tools/nine-monster-finalize.py',documentation='docs/'+V+'.txt',summary='reports/'+V+'/summary.json');write(active_path,active)
 note='''Project九怪接入已完成 `nine-monster-map-rosters-20261105`：用户指定Demo九怪各1：沙漠狼/多钩猫/半兽人，森林稻草人，沃玛寺庙沃玛战士，瘟疫之地牛魔王/血僵尸，魔龙荒原魔龙力士/虹魔猪卫。27项原Spine资源字节一致、54原动画保留，0生图/API/Demo写入；自身9运行改63增0删，地形/碰撞/英雄出生保持。狼原60020/HP90/攻1/速2/500ms命中，其余八种沿Demo150/8/1.55/400ms；当前奖励与重生森林8/沙漠12/沃玛瘟疫15/魔龙18秒，不恢复5秒或新增Boss规则，牛魔王仍沿普通怪经济。原受击闪色、1.8秒死亡淡出与预览技能保留，勿误称全部死亡素材完整播放。
typecheck/完整npm/4368资源/Creator36/finish-build通过；27资源/9JSON/6TS全文编译一致，9路径4160tick、真实奖励持久冷却重生、324姿态516018顶点通过。固定9439构建Chrome1280/390、Edge320三组五图54动作双向/闪色/死亡重生/键盘/390原生选择/重载安全图error warn0。该矩阵早于同期祖玛蜘蛛调整；主9400另核对当前五图与全部九怪/经济及编译源码通过。同期zuma-spiders将祖玛放瘟疫/两蜘蛛放沃玛/沙漠移除恶蛆及强化Panel改动均保留，不按本任务早期快照覆盖。IAB正式沙漠已观察保留，未主动改装备存档视口，不称全会话存储不变；未测实体手机/原生触摸。初轮QA旧actor断言与共享404超时保留，固定构建完整重跑通过。
权威Project/art-source/monsters/nine-map-rosters-active.json保留后续amendment；源/docs/reports同名，当前源码冻结validated-build-source。tools/nine-monster-finalize.py verify/compiled/scope支持明确后续修订，旧安装器拒旧覆盖；main-390五图与chrome-390九怪实拍可查。勿清除本次九怪或恢复过期空图/沙漠恶蛆。

'''
 agents=R.parent/'AGENTS.md';old=agents.read_text(encoding='utf-8-sig')
 if 'Project九怪接入已完成 `'+V+'`' not in old:agents.write_text(note+old,encoding='utf-8')
 shutil.copyfile(R/'docs'/(V+'.txt'),R/'art-source/monsters'/V/'README.txt')
 print('PASS final records, current compiled-source freeze, active pointers and preservation notes')
if __name__=='__main__':globals()[sys.argv[1]]()
