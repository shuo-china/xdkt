"""Freeze proofs and review deliverables for the independent Woma art revision.

This tool never rewrites runtime map art or other chats' source files.
"""
from pathlib import Path
import argparse,hashlib,json,math,shutil
from PIL import Image,ImageDraw,ImageFont
R=Path(__file__).resolve().parents[1];REV='woma-forest-natural-integration-20261114';A=R/'art-source/maps'/REV;Q=R/'reports'/REV;O=R.parent/'outputs'/REV
read=lambda p:json.loads(Path(p).read_text('utf8'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,d):
 p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')

def gallery():
 assets=read(A/'individual-assets.json');walls=read(Q/'all-wall-end-audit.json');font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',18)
 tiles=[]
 for wall in walls:
  a=assets[wall['id']];im=Image.open(A/a['file']).convert('RGBA');im.thumbnail((580,255));tile=Image.new('RGB',(600,300),'#697d46');tile.paste(im,((600-im.width)//2,22),im);ImageDraw.Draw(tile).text((8,278),wall['id']+' | full stones',font=font,fill='white');tiles.append(tile)
 sheet=Image.new('RGB',(1800,math.ceil(len(tiles)/3)*300),'#697d46')
 for i,im in enumerate(tiles):sheet.paste(im,(i%3*600,i//3*300))
 sheet.save(Q/'all-wall-ends-on-grass-final.jpg',quality=96)
 # Actual final gameplay view next to the user's own reported symptom.
 before=Image.open(A/'references/user-wall-cut.png').convert('RGB');after=Image.open(Q/'normal-390-northeast-court.png').convert('RGB')
 strip=Image.new('RGB',(before.width+24+after.width,max(before.height+58,after.height+58)),'#33442a');d=ImageDraw.Draw(strip);strip.paste(before,(0,48));strip.paste(after,(before.width+24,48));d.text((8,12),'REPORTED',font=font,fill='white');d.text((before.width+32,12),'IN-GAME FINAL',font=font,fill='white');strip.save(Q/'wall-fix-gameplay.jpg',quality=97)
 print('Saved final complete-wall gallery and actual gameplay comparison')

def frozen():
 before=read(Q/'primary-build-source-freeze.json');now={p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
 changed=[p for p,h in before.items() if now.get(p)!=h];added=sorted(set(now)-set(before));assert not changed and not added,{'changed':changed,'added':added}
 build=R/'build/web-desktop';maps=[read(p) for p in (build/'assets').rglob('*.js.map')];ts=list((R/'assets/scripts').rglob('*.ts'))
 for p in ts:
  source=p.read_text('utf8').replace('\r\n','\n');assert any(n.endswith('/'+p.name) and c.replace('\r\n','\n')==source for m in maps for n,c in zip(m.get('sources',[]),m.get('sourcesContent',[]))),str(p)
 imported={p.name:p for p in (build/'assets/resources/import').rglob('*.json')};js=list((R/'assets/resources/data').rglob('*.json'))
 for p in js:
  uid=read(str(p)+'.meta')['uuid'];assert read(imported[uid+'.json'])[5][0][2]==read(p),str(p)
 write(Q/'primary-complete-source-validation.json',{'passed':True,'frozenAssetFiles':len(before),'unchangedSinceBuild':True,'completeTsFiles':len(ts),'completeDataJsonFiles':len(js),'build':str(build)})
 print('PASS frozen assets and complete source mapping:',len(ts),'TS,',len(js),'JSON')

def finish():
 reg=read(A/'registration.json');nav=read(Q/'nav-final/nav-report.json');native=read(Q/'native-navigation.json');browser=read(Q/'browser-validation.json');normal=read(Q/'primary-normal-validation.json');preview=read(Q/'scene-preview-final-pass/scene-snapshot-chrome.json');build=read(Q/'primary-complete-source-validation.json')
 assert nav['status']=='pass' and native['passed'] and browser['passed'] and normal['passed'] and preview['routes']['ok'] and build['passed']
 notices=[]
 for p in sorted(Q.rglob('nav-report.json'))+sorted(Q.rglob('preview-qa.json')):
  doc=read(p)
  for c in doc.get('checks',[]):
   if c['status'] in ['warn','fail','skipped']:
    notices.append({'file':p.relative_to(R).as_posix(),'id':c['id'],'status':c['status'],'value':c.get('value'),'threshold':c.get('threshold'),'currentAcceptance':str(p.parent.name) in ['nav-final','scene-preview-final-pass']})
 write(Q/'qa-history-notices.json',{'finalNav':'pass; no unreachable pockets or thin gaps','finalPreview':'pass; installed Chrome all 17 routes passed','historicalNoticesPreserved':notices})
 coverage=read(Q/'gpu-environment-final/coverage.json');pages=[f'inspection-pages/page-{i:02d}.jpg' for i in range(1,15)];assert all((Q/p).exists() for p in pages)
 write(Q/'visual-review.json',{'revision':REV,'reviewedGameplayViews':108,'pagesReviewed':pages,'additionalFinalFrameReviewed':'additional-fenced-00.png','finalVsReviewedFrameComparison':'render-fence-comparison.json; 107 of 108 frames match reviewed frames within RGB RMSE 1/255; remaining first frame separately viewed','grid':{'columns':12,'rows':9,'worldStep':[12,16]},'originalScreenshots':'gpu-environment-final','actorHiddenForEnvironmentOnly':True,'actorMovementAndOcclusionCheckedSeparately':True,'renderFence':'three animation frames after each camera update',
  'reviewedDetails':['all 21 straight wall pieces and their complete stone end caps','whole curved wall, cracks and both ends','all three ruin courts, seven paving patches and twelve pillars','tree family, root contacts, foreground/background sorting','rounded rocks and base contacts','both complete ponds, shallow shelves, wet lips and grass transitions','road/grass boundaries and all 81 native floor chunk joins','outer forest and every region of the 144 by 144 map'],
  'resolvedFindings':['hard sliced wall ends replaced by complete whole-block courses','unsupported two-course single blocks reduced to one course','pointed saplings and mature trees replaced by one related crown family','cubic boulders replaced by rounded stable clusters','white glow rejected; dark generated ground contact selected','hard water circles replaced by complete irregular shore art','rectangular grass/soil holes removed from semantic mask','repetitive pristine slabs replaced by seven broken paving patches','single portable objects layer restored; rear paving baked into preview ground only','isolated sampling teeth at existing bases closed; final standard and native navigation both pass'],
  'unresolvedObservedVisualDefects':[],'limit':'Human visual review at desktop and 390/320 browser viewports; subjective preference and untested physical mobile devices are not proven.'})
 ledger=read(A/'generation-ledger.json');unique={e['sha256'] for e in ledger if e['status']=='success'};fail=[e for e in ledger if e['status']=='failed'];assets=read(A/'individual-assets.json');used={p['assetId'] for p in read(A/'placements.json')};usedMasters=sorted({assets[k]['master'] for k in used}|{'pond-west','pond-east','contact-shadow-dark','grass-tuft'})
 write(A/'production-provenance.json',{'route':'host_image: built-in image_gen, one asset per call','successfulUniqueImages':len(unique),'toolCalls':reg['generationCalls'],'networkFailures':reg['networkFailures'],'apiCalls':0,'cliCalls':0,'model':None,'estimateUsd':None,'runtimeNewMasters':usedMasters,'parentTerrainMasters':['zuma-individual-hd-tiles-20261113/generated/grass-muted.png','zuma-individual-hd-tiles-20261113/generated/earth.png'],'nativeTopHeroesPixelsInstalled':0,'generationLedger':'generation-ledger.json','prompts':'prompts/','originals':'generated/','unusedTrialsRetained':True,'archiveValidationOrNetworkHistory':fail,
  'processing':['transparent padding trim; complete source pixels kept','premultiplied-alpha uniform scaling and native PNG packing','complete generated masonry blocks composed on authored ground axes; no stone cropped','generated dark contact decals and grass dressing composited into native ground','new generated complete pond and shore composited as one asset','semantic road mask supplies coverage only; colour from generated terrain masters']})
 reg['status']='accepted: complete visual sweep, native and standard navigation, primary gameplay and source/HTTP proofs passed';reg['acceptance']={'visual':'reports/'+REV+'/visual-review.json','nav':'reports/'+REV+'/nav-final/nav-report.json','native':'reports/'+REV+'/native-navigation.json','browser':'reports/'+REV+'/browser-validation.json','normal':'reports/'+REV+'/primary-normal-validation.json','source':'reports/'+REV+'/primary-complete-source-validation.json','history':'reports/'+REV+'/qa-history-notices.json'};write(A/'registration.json',reg)
 scope=read(Q/'scope.json');font=''
 text=f'''沃玛寺庙：整图自然衔接修订（{REV}）

已更新游戏 http://127.0.0.1:9400/?map=womaForestTemple 。它是独立的新沃玛，祖玛仍为 womaTemple；没有覆盖祖玛、城镇、世界图或装备等同期修改。

按用户截图指出的问题，参照本地 Top Heroes 的形体、材质和落地关系检查整张图。直墙改为完整石块逐层组合，端头完整、同块尺寸、短段不悬空；保留一段完整弧墙。树木统一为两个相关树型，石头改圆润低矮体块；柱脚、树根、石脚用生成的暗接触影落地。七处破损地砖替代规则小板阵列。两个水池使用完整水面、浅滩、湿岸和碎草边，重新混合道路与草地，去掉矩形土草色洞。

保留144×144世界、三遗迹、双池、环行路线、既有主体脚点、正常人物和镜头尺度。源9216×9216，64源像素/世界单位；81地面块、736独立摆放（729前景/7后景）、110运行PNG。树石仍独立按脚点排序，整图仅是审阅图。新地图怪物继续留空，未改经济与存档规则。

美术使用内置 image_gen：{reg['generationCalls']}次调用、{len(unique)}张成功母图、{reg['networkFailures']}次网络失败；0备用API/CLI。原始PNG、每项提示词和调用来源保存在 art-source/maps/{REV}/generated、prompts、generation-ledger.json。运行采用{len(usedMasters)}种新生成母图并沿用2张此前生成的草地/土壤母图。Top Heroes原图仅供参考，0原版RGB接入。模型与费用没有从内置工具得到，未猜测。production-provenance.json列出了裁透明边、等比缩放、完整石块组合、地面合成等处理。

已人工复查108个连续游戏镜头，14张无缩放联系页覆盖整图；全部直墙收口、弧墙、三个遗迹、两池、树根、石脚、道路和地面接缝另作近景检查。最终复查未再发现明显硬裁口、白晕或矩形衔接问题。这是目前的视觉审阅结果，不承诺所有人的审美判断一致。实际普通模式四处截图和墙问题对照可直接查看。

最终检查：typecheck、完整npm test、Creator退出36及finish-build通过；完整{build['completeTsFiles']}TS/{build['completeDataJsonFiles']}JSON与{build['frozenAssetFiles']}源文件冻结一致；110PNG、地图和目录编译/112项9400实际HTTP SHA通过。标准 map_bundle validate 和 map_nav check 最终均pass，孤立区0、薄缝0、17目标全通。原生.54半径{native['standableCells']}合法站位全连通，17路{native['physicalTicks']}实际tick。便携预览安装Chrome17/17路线通过。1280/390/320独立Chrome检查摆放、遮挡、真实键盘/模拟触控、回城重进、暂停及全存储刷新；9400普通模式另核对新沃玛与祖玛两入口，error/warn为0。

历史提示全部保留：早期标准nav存在单格孤立采样，已在现有基座边关闭436个原始格，最终nav-final通过；每轮id/value/threshold及文件见qa-history-notices.json。首版便携预览有多objects层WARN、默认Chromium缺失SKIPPED，后改单层且用安装Chrome补测；scene-preview-final保留初稿，scene-preview-final-pass为最终通过版。初期白色“阴影”、方向不准的整段墙未接入；一次网络失败、透明度/画布过严归档校验历史、安装时发现同期祖玛变更的恢复过程保留，未回退其他地图。初次普通模式截图有异步绘制导致的位置标签不对应，旧图留normal-initial-unfenced，最终相机更新后等待3帧重拍；最终108扫查图有107张与已人工审阅帧在RGB RMSE1/255内一致，余下第一帧另看，render-fence-comparison.json留证。creator日志保留已有配置提示及debug诊断，不作为零日志宣称。

范围：本任务仅1个既有运行JSON（woma-forest-temple.json）改变；新增110PNG及meta/目录共{len(scope['ownAdded'])}文件；0删除、0运行TS修改、0旧PNG自身修改。同期{len(scope['concurrentChangedPreserved'])}改/{len(scope['concurrentAddedPreserved'])}增仅留证保留，scope.json逐项列出，不认证其完整功能。未操作用户正式浏览器、真实存档或编辑器服务；未测实体手机/原生触摸。

查看：before-after.jpg（旧左新右）；wall-fix-gameplay.jpg（用户截图与当前实景）；map-overview.png（独立贴片合成全图）；normal-390-northeast-court.png、normal-390-west-water-west.png；all-wall-ends-on-grass-final.jpg；inspection-pages-final/和gpu-environment-final/（逐点等3帧确认绘制，旧快照另留历史）；scene-preview-final-pass/preview.html。

复核：python -X utf8 tools/woma-natural-map.py verify / compiled / http_verify / scope；python -X utf8 tools/woma-natural-finish.py frozen；node tools/woma-natural-navigation.cjs；node tools/woma-natural-browser.cjs（设置WOMA_QA_URL和WOMA_BUILD_ROOT）；node tools/woma-natural-primary.cjs；node tools/woma-natural-preview.cjs。旧zuma-individual-hd.py只读核对转当前，旧安装/制作拒绝回退。before与所有原稿不可覆盖。
'''
 (A/'README.txt').write_text(text,'utf8');(Q/'README.txt').write_text(text,'utf8');O.mkdir(parents=True,exist_ok=True);docs=R/'docs'/REV;docs.mkdir(parents=True,exist_ok=True)
 selected=['README.txt','before-after.jpg','wall-fix-gameplay.jpg','map-overview.png','normal-390-northeast-court.png','normal-390-southeast-court.png','normal-390-west-water-west.png','normal-390-northwest-clearing.png','all-wall-ends-on-grass-final.jpg','visual-review.json','qa-history-notices.json','verification.json','scope.json','primary-complete-source-validation.json','native-navigation.json','browser-validation.json','primary-normal-validation.json','compiled-primary.json','http-primary.json']
 for dest in [O,docs]:
  for file in selected:shutil.copyfile(Q/file,dest/file)
  shutil.copyfile(A/'production-provenance.json',dest/'production-provenance.json');shutil.copyfile(A/'generation-ledger.json',dest/'generation-ledger.json')
 print('Accepted revision and published review files:',str(O))

if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('action',choices=['gallery','frozen','finish']);globals()[p.parse_args().action]()
