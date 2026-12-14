# 服务城镇与独立商店小院

版本 `town-service-districts-20261113`，刷新 http://127.0.0.1:18768/ 即可查看。上方武器店、武器商人和强化铁匠同朝 V+（左下、与用户红线标示 U 边在地面上正交）。强化铁匠＋桶座铁砧、武器商人＋武器柜台分别由内置 imagegen 生成一张静态工作贴片，人物高度目标110源像素，完整组合在2×2菱形内居中；店铺仍独立。未经CLI/API备用路径。

左侧服装店与饰品店分别由独立低木栅围院，店主站院内，朝主路开1.5格门口。每圈篱笆独立逐格移动或翻面；逐段绘制前后遮挡，JSON也导出每段最终深度。参考本地Top Heroes牧场的独立围院和留门洞结构，木栅贴片复用现有生成素材，未冒称原版木栅PNG。屋、店主与篱笆均独立。

仅保留7服务NPC、6对应小屋、传送石与血石祭台、2圈篱笆，共17可动项；9树、11小花、4石头、8路灯以及20原城墙。删除当前场景中的酒馆、市集、货车、桌椅、独立武器架/铁砧/工作台、花箱、彩旗和闲逛人物。原PNG文件及原37物件场景完整归档，没有删除历史素材。

路灯按主路四个方向成对排布，最近灯座距主路中心线166.93源像素，全部灯座在道路外侧。原道路材质、池塘底图、20墙PNG与摆放保持。按实际角色半径.54世界单位，25607可通行采样全部连通。预览另加9源像素安全余量后，两个院内角落共6边界采样排除，24988采样可达；实际半径没有孤岛。7服务、两院门、传送石和池畔共11路线，三尺寸每组4165步身体碰撞检查通过，包含30条实体栏杆。

独立Chrome1440/390/320编辑验证：17项与7服务、人物和工作道具一起移动/房屋独立、篱笆翻面、允许重叠、保存重载和JSON往返通过，7位NPC像素可见率均1.0。44实例+12反向Canvas全alpha检查，最小入格边距.07114543格、最大中心采样误差.001883664格，无越界。已安装1280/390/320三尺寸加载、3新PNG HTTP SHA与CORS只读校验通过，error0。源6144²前后城内可摆范围外RGBA差0。

原37物件布局、浏览器缓存键和保存目录由“上版布局”保留；本版使用独立命名空间，既有布局可导入服务物件，已移除的布景留在原文件。用户上传JSON和原PNG不覆盖。18768/18774服务原位沿用、未停止或重启，启动脚本兼容当前版。未操作用户正式浏览器或向用户布局目录写测试数据。

本次为编辑器版本：新商店角色与分类写入场景/导出服务数据；未接入正式游戏售卖逻辑，未覆盖正式mengzhong地图、存档或经济。未执行Creator构建或游戏回归；未测试实体手机。可行走预览 http://127.0.0.1:18768/preview/ 对应本次初始布局，后续编辑不会自动重建碰撞。

交付：[总览](../../outputs/town-service-districts-20261113/town-overview.jpg)、[可导入JSON](../../outputs/town-service-districts-20261113/service-layout.json)、[前后对照](../reports/town-service-districts-20261113/before-after.jpg)、[武器区近景](../reports/town-service-districts-20261113/smith-building-closeup.png)、[服装小院](../reports/town-service-districts-20261113/tailor-yard-closeup.png)、[饰品小院](../reports/town-service-districts-20261113/accessory-yard-closeup.png)。

内置生成原稿、[提示词](../art-source/maps/town-service-districts-20261113/creation/prompts.json)和[生成收据](../art-source/maps/town-service-districts-20261113/creation/receipts.json)已归档。最终独立透明PNG：[工作铁匠](../tools/town-map-editor/versions/town-editor-reference-axis-20261113/public/assets/town-service-districts-20261113/blacksmith-working-u.png)、[武器商人](../tools/town-map-editor/versions/town-editor-reference-axis-20261113/public/assets/town-service-districts-20261113/weapon-seller-counter-u.png)。before及SHA清单不可覆盖，来源继承上版。tools/town-service-districts.py installed可核对；旧axis、footprint、harmony与overlap的当前核对转发本版。

环境就绪检查文件 art-source/maps/town-service-districts-20261113/doctor.json 保留：
- WARN python.path: other python.exe on PATH: ~/AppData/Local/Microsoft/WindowsApps/python.exe; PowerShell, cmd and Git Bash may resolve different interpreters; run Forge with the one shown in python.version

该环境检查另外列出可选SVG/视频/API路线缺项，完整原始条目见doctor.json；本轮使用已就绪内置imagegen和C:/Python311/python.exe，未调用这些可选路径。最终素材/浏览器/导航检查的通过证据分别列于reports/town-service-districts-20261113/。
