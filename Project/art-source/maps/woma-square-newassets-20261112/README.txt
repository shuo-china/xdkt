沃玛寺庙：按用户附图搭建的真实 Project 地图

权威地图：assets/resources/data/maps/woma-temple.json。
权威入口：art-source/maps/woma-temple-active.json。
运行地址：http://127.0.0.1:9400/?map=womaTemple&rev=woma-square-newassets-20261112

用户最终确认：接入 E:/game/Project 的沃玛寺庙；所有素材新做；只允许生成独立素材，再在真实地图中搭建。以 user-approved-map.png 为布局与画风依据，不采用前轮偏暖、浅色立柱的整图生图稿。

实现
96×96 world，6144×6144 source pixels，64 source px/world。两处独立庭院、三处侧边水池、中央完整开阔实地、无连接白砖小路、底边闭合。附图中的1565处摆件坐标与分组保留，使用新素材统一等比缩放、各自脚点和深度；地表按36个1024块输出。不是整图贴在地面上，角色可在独立树石前后遮挡。

全部新素材
generated/保留本次4组内置image_gen原始图集，原字节与来源SHA见generated-sources.json。prompt-architecture.txt、prompt-trees.txt、prompt-nature.txt、prompt-terrain.txt为完整实际提示词。此次4次成功独立素材生成，0整图生成、0单独付费API调用；工具未报告精确模型及费用，未推算费用。
architecture和trees各9个、nature16个独立透明素材，共34个新摆件；terrain为4种新地表。individual-assets.json记录格子裁切、alpha<=8清理、紧裁及SHA。实际地图使用31种摆件PNG，配合36个新地表块共67个新运行PNG；未复用旧运行PNG、未复制Top Heroes原版PNG进新图。原图只用于坐标、外形范围和语义遮罩，地面、地砖、水面像素也来自本次新素材。
地表材质做目标配色统一与镜像重复，水岸通过新水面材质和轮廓遮罩合成；两庭院和三水池的语义范围沿附图。地图数据中的31个独立素材、1565个摆放、碰撞格与出生点可分别编辑。

碰撞与角色
碰撞格384×384，0.25world/格；阻挡水域、外圈、石块脚部、树干和建筑底座，树冠、低草不作整矩形阻挡。半径0.65角色的89934个可达身体格保持同一连通区，16个指定区域全部可达。已清理不能进入的装饰夹缝，清理前后每个可达身体格完全一致，没有关闭真实通行口。
四种原配置怪物各1只，仅随新布局重定位：沃玛教主、沃玛战士、钢牙蜘蛛、花吻蜘蛛。角色素材、动作、尺寸、碰撞半径、数值与经济规则保持。项目现有APPROVED_DISPLAY_MONSTERS筛选仍保留，普通游戏目前仅显示获准的沃玛教主1只；数据中的另3只没有被本次地图修改擅自开放。

验证与报告
reports/woma-square-newassets-20261112：verification.json、logic-tests.json、compiled.json、browser-tests.json、scope.json及实拍。
typecheck通过；Creator build.ps1按退出码36成功并执行finish-build。67个编译PNG字节、地图/catalog JsonAsset及SharedMapScene/DemoGame/Battle/MapCatalog完整源码映射核对。
使用原Battle.canOccupy与move，角色实际行走通过16区；水域与边界阻挡检查、出生检查、重开和数值保持检查通过。
独立Chrome1280/390、Edge320三组：1565处节点坐标/尺寸/贴图、36地表、16区、树前后遮挡、键盘或CDP模拟触控、刷新、菜单、盟重往返、测试上下文全部localStorage保持；详见最后browser-tests.json。实体手机、原生触摸与完整经济循环未测。未刷新或修改用户正式浏览器存档。
map-bundle.json为Cocos数据的可移植镜像，bundle-collision-materials.png逐格对应实际碰撞。导出仅对越界的边缘摆件重设等价锚点，原画面位置与sortY保持。bundle-validation-final-clean.json和bundle-navigation-final/nav-report.json为最终标准验证，16目标可达，0薄缝、0未达目标，最终0告警。
早期装饰夹缝、导出边缘锚点及测试服务/筛选断言修正留在reports同名qa-history，最终采用清理后的碰撞与最后测试。

范围与继续编辑
运行仅修改沃玛地图JSON和catalog中沃玛说明/底色，新增67PNG及其meta和目录meta；旧运行文件不删除，Demo不写入，运行TS不改。旧tools/woma-temple.py验证跟随当前，旧安装拒绝恢复旧图。
python tools/woma-square-newassets.py baseline仅第一次，pack切分冻结原图集，install仅一次，verify/compiled/scope可重复复核。原稿、before、源图集与旧地图不覆盖。状态为已实现、等待用户视觉审阅。

同期改动说明
最终范围核对发现其他会话同期修改9项底栏/弹窗相关运行文件、新增4项文件；本次未覆盖或回滚，concurrent-ui-preserved.json记录当前SHA，其中5份同期TS均与编译完整源映射相符。自身仍仅2运行改、135运行新增、0运行删、0TS改；Demo17910项资产均保持。
