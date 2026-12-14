# 迷失沙漠空白沙地补景

用户截图指出部分区域只有平坦底色、没有装饰。本轮只修改 Project 迷失沙漠，保留此前“不要怪物”的要求。

复用已有原版沙纹、碎石、石粒、枯草、小骨骸与低矮仙人掌，新增 2,897 个低矮细节。其中 2,222 个平面细节放在角色下方的地面层，675 个低矮植物使用现有深度排序。随机连续簇心与不规则间距打散空地；原有 1,872 个物件逐项不动。没有新增高大岩壁、建筑或阻路碰撞。

运行地图总计4,769物件，256地表和330PNG字节保持；地图范围、所有道路、水岸、碰撞网格、人物出生、人物公共比例及空怪物数组保持。只改地图JSON，无运行TS、PNG、meta新增或删除；0生图、0单独计费AI API，不写Demo。

以14×20世界单位近景抽样2,790个可走视点：原先无摆件260处，补景后为0；少于10处装饰的样本2,246→0，中位可见装饰4→22。此统计基于精灵脚点，是布景覆盖诊断，最终近景以游戏截图为准；未声称覆盖所有可能像素视角。

仍沿用原生低矮草/砂/小石非阻挡约定，所有碰撞保持。水、沙尘和火焰静态，未测物理手机。

- 权威：art-source/maps/lost-desert-active.json
- 来源、原图、前后地图、逐项新增登记：art-source/maps/lost-desert-ground-details-20261104
- 工具：python tools/lost-desert-details.py prepare / assemble / verify / compiled / scope / rebuildcheck（prepare仅首次）
- 逻辑：node tools/lost-desert-details-test.cjs
- 浏览器：node tools/lost-desert-details-browser-test.cjs（PROJECT_TEST_URL可指定固定快照）
- 同坐标前后对照：node tools/lost-desert-details-final.cjs
- 原lost-desert工具与逻辑/浏览器入口转发新版；旧install仍拒绝覆盖后续地图修改。
- 游戏：http://127.0.0.1:9400/?map=lostDesert&rev=lost-desert-ground-details-20261104
