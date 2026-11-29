"""Archive provenance and delivery evidence without writing game assets."""
from pathlib import Path
import json,hashlib,shutil
ROOT=Path(__file__).resolve().parents[1];REV='town-editor-harmonious-layout-20261113';ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV;TARGET=ROOT/'tools/town-map-editor/versions/town-editor-reference-axis-20261113/public'
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def read(p):return json.loads(Path(p).read_text(encoding='utf-8-sig'))
def save(p,data):Path(p).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
for name in ['verification.json','navigation.json','walking-preview-verification.json','installed-browser-verification.json','installed-source-verification.json']:assert read(REPORT/name)['status']=='pass'
for p in [ART/'registration.json',ROOT/'tools/town-map-editor/registration.json',TARGET.parent/'registration.json']:
    registration=read(p);registration.pop('originalServicesPreserved',None);registration.update(originalServiceSourceUnchanged=True,existingServicesStopped=False,frontendStartedAtOriginalPortAfterNoListener=True);save(p,registration)
installed=read(REPORT/'installed-browser-verification.json');installed.update(previousSceneEntities=33,legacySceneEntities=8,previousCorsValidateStatus=200,walkingPreviewRoutes=13);save(REPORT/'installed-browser-verification.json',installed)
raw_files={'market-stall':'exec-3ee10b17-b1dd-4529-b9bc-3b21950a7038.png','fruit-cart':'exec-97f3e552-1d3d-4aea-a439-7a10ffed58c3.png','flower-planter':'exec-880948a1-b50a-40e3-8c32-376de51361ec.png'}
creation=[]
for key,name in raw_files.items():
    source=Path('D:/Codex/Home/generated_images/01a1d036-1dc7-7730-904e-1d4e39af70d1')/name;target=ART/'creation'/(key+'.png');assert sha(source)==sha(target);creation.append({'key':key,'route':'builtin-imagegen','originalLocalOutput':str(source),'archivedRaw':str(target),'sha256':sha(target),'alphaPreserved':True,'apiOrCliFallback':False})
save(ART/'creation/receipts.json',creation)
for original,name in [('codex-clipboard-e9169d9a-0fb8-4ed8-9f49-0b09fd314367.png','user-design.png'),('codex-clipboard-38632125-5d98-475a-8358-3029df33ca8a.png','user-grid.png'),('codex-clipboard-a08fe8ee-8fe6-4285-ab84-338757054e45.png','user-whole-sprite-footprint.png')]:
    source=Path('C:/Users/ADMINI~1/AppData/Local/Temp')/original
    if source.exists() and not (ART/'references'/name).exists():shutil.copyfile(source,ART/'references'/name)
before=ART/'before';manifest={str(p.relative_to(before)):sha(p) for p in before.rglob('*') if p.is_file()};save(ART/'before-file-sha256.json',manifest)
assets=read(ART/'asset-receipts.json');save(ART/'source-manifest.json',{'revision':REV,'before':str(before),'beforeFiles':len(manifest),'previousSource':read(ART/'registration.json')['previousSource'],'generation':creation,'assetReceipts':str(ART/'asset-receipts.json'),'assetCount':len(assets),'scope':'editor-only; native walls, original ground and runtime map preserved','rules':{'wholeSpriteInsideCenteredDiamond':True,'buildingNpcSeparate':True,'orthogonalGridFacingOnly':True,'straightCrossNativeDirtRoad':True,'minorPaths':False,'newLayoutUserAuthorized':True}})
source=ART/'source';source.mkdir(exist_ok=True)
for name in ['town-harmony-layout.py','town-harmony-server.py','town-harmony-nav.py','town-harmony-test.cjs','town-harmony-preview.html','town-harmony-preview-test.cjs','town-harmony-finalize.py']:shutil.copyfile(ROOT/'tools'/name,source/name)
save(REPORT/'qa-history.json',{'resolved':[{'issue':'Independent staging backend referenced self.server before handler initialization','fix':'Use server argument; corrected backend and reran all checks'},{'issue':'Initial full visual-footprint collision test overblocked empty ground','fix':'Separate placement envelopes from ground-base colliders; actual-radius connectivity and padded preview checked independently'},{'issue':'Install registration backup filename mismatch after public files copied','fix':'Corrected immutable backup filename; resumed installation after source-identity checks; installed CORS/PNG checks passed'}],'previewOnlyExcludedBoundarySamples':read(REPORT/'navigation.json')['previewOnlyExcludedBoundarySamples'],'formalBrowserOperated':False,'formalGameOrSaveModified':False})
doc=f'''# 城镇协调布局 {REV}

已更新原编辑器 http://127.0.0.1:18768/ ，刷新后可见。建筑、人物和家具继续独立逐格移动、翻面和保存；上方“上版布局”可访问上轮场景及其独立缓存。原启动脚本仍可用，后台保存服务使用 18771。未打开或刷新用户浏览器。

本轮按最新授权重排内部：酒馆庭院、左侧服装与宝石商街、右侧铁匠作坊与池畔、南侧祭台与市集。建筑由 2×2 调整为适合人物尺度的 3×3 或 4×4 占地，树木为 2×2 / 3×3；全部等比居中，整张 PNG 均收在各自菱形内。人物 PNG 与显示大小保持，重新安排位置与正交朝向。整理零散花草，加入内置 imagegen 新生成的市集遮棚、果蔬车、低花箱，复用同风格木桶与货箱。37 可动实体、37 固定内部装饰；不增小路。

20 城墙 PNG 和摆放字段、原土路与池塘底图保持。6144² 实际浏览器导出前后对比，城内可摆放范围外像素差 0。正式 mengzhong 地图 SHA 保持，未接入游戏运行资源、服务经济或存档。

## 验证

- 独立 Chrome 1280 / 390 / 320：整格拖动、小拖不落半格、建筑/NPC独立、23 非人物翻面中心不动、保存重载、JSON 往返、旧版缓存隔离通过，页面异常 0。
- 实际 Canvas 全 alpha 扫描 60 实例 + 23 翻面，越界 0；最小边距 0.0675304 格，最大中心采样误差 0.00188367 格。
- 角色半径 0.54 世界单位（34.56 源像素）：25423 个可通行采样全部连通，无孤立区域。放置菱形仅限制摆放，行走碰撞使用建筑地面基座和树干/家具基座。
- 行走预览另加 9 源像素安全余量，24415 采样可达，4 个保守边界单点被排除；并未修改实际半径。四服务及各分区共13路线，三尺寸每组6174次实际步进，逐步检查身体不穿障碍通过。
- 已安装页面 3 尺寸加载、跨端口只读校验（含 OPTIONS）和30引用PNG的HTTP SHA吻合。未向正式布局目录写测试存档。
- Python编译、JS语法和PowerShell启动脚本解析通过。旧 reference-axis / footprint-centered 的 installed 核对转发当前。

## 交付

- 总览：[town-overview.jpg](../../outputs/{REV}/town-overview.jpg)（实际位置 E:/game/outputs/{REV}/town-overview.jpg）
- 同镜头前后对照：[before-after.jpg](../reports/{REV}/before-after.jpg)
- 近景：reports/{REV}/inn-closeup.png、forge-closeup.png、market-closeup.png
- 可行走预览：http://127.0.0.1:18768/preview/ 。此预览针对本次初始布局，后续编辑不会自动更新该预览碰撞。
- 原稿、提示词、相机主轴校正收据与上轮完整备份：art-source/maps/{REV}/ 。before 不覆盖，来源继承上版登记。

本轮仅修改编辑工具、草稿场景及其来源记录，未执行 Creator 构建或游戏回归；正式地图未改。未测试实体手机。临时调试及修正记录见 qa-history.json，最终通过证据分列于 reports/{REV}/。
'''
(ROOT/'docs'/f'{REV}.md').write_text(doc,encoding='utf8')
note=f'''Project 城镇编辑器最新为 `{REV}`：用户授权自主整理内部布局与比例，覆盖上一轮只由用户调整的保留位置约定。37可动实体、37固定内部装饰，分酒馆庭院/左商街/右作坊与池畔/南祭台市集。建筑3×3或4×4、树2×2或3×3，等比整图居中入菱形；人物与建筑独立，14人物PNG/显示尺寸及正交朝向规则保持。内置imagegen新增市集遮棚/果蔬车/花箱，原稿提示词与相机校正收据保留，无API/CLI。20墙PNG/摆放、原土路和池塘底图、正式游戏地图保持；城内可摆范围外RGBA差0。沿用18768编辑器，保存后端18771，旧服务未停止；当前主机原18768未监听，已后台启动，未操作正式浏览器。新草稿独立缓存/保存目录，“上版布局”保留旧缓存与旧场景，不直接覆盖正式地图。独立Chrome1280/390/320拖动/23翻面/保存重载/旧版隔离/JSON往返通过；60实例+23反向Canvas全alpha越界0，边距≥.0675304格。实际角色半径.54的25423站位全连通，13路线每尺寸6174步体积检查通过；预览额外9像素余量单独记录，不等同游戏碰撞已接入。已安装30PNG HTTP SHA/跨端口只读校验通过error0；Python/JS/PowerShell语法通过。before不可覆盖，源/docs/reports/outputs同名；tools/town-harmony-layout.py installed、town-harmony-test.cjs与preview-test.cjs可复核，旧installed转发当前。未构建或修改游戏运行资源/存档，未测实体手机。勿恢复散点小树与过小建筑、只按前角吸附或自由旋转。
'''
agents=ROOT.parent/'AGENTS.md';current=agents.read_text(encoding='utf-8-sig')
if not current.startswith(f'Project 城镇编辑器最新为 `{REV}`'):agents.write_text(note+'\n'+current,encoding='utf-8-sig')
print(json.dumps({'status':'pass','sourceAssets':len(assets),'immutableBeforeFiles':len(manifest),'docs':str(ROOT/'docs'/f'{REV}.md')},ensure_ascii=False))
