Project — 第一阶段战斗工程（2026-11-01）

异地开发
  安装 Git LFS，运行 git lfs install，再克隆仓库。克隆后可用 git lfs pull 补齐素材。
  进入克隆目录运行 npm ci，用 Cocos Creator 3.8.8 打开该目录以导入资源并生成 temp 类型定义。
  如 Creator 安装位置不同，构建时可用 npm run build -- --editor "<CocosCreator.exe 路径>"。
  assets 包含运行所需资源及 Creator .meta，art-source 和 inputs 分别保留美术工作源和导入原件。
  reports 中保留当前美术登记引用的源文件，旧验收输出、发布包及本机缓存留在原工作机。部分历史素材复核和导入工具还需要同级的 Demo 或参考项目。

启动
  使用 npm run build 构建生产版，再用 npm run serve 启动 http://127.0.0.1:9400/。
  使用 npm run build:debug 构建测试版，再用 npm run serve:test 启动 http://127.0.0.1:9401/。只有测试版的普通地图提供「重置资源」，钱包和背包使用测试存档。
  Creator 3.8.8 直接打开本目录；构建运行 npm run build。
  build.ps1 默认编辑器 E:\CocosEditors\Creator\3.8.8\CocosCreator.exe，可用 -Editor 指定其他路径。
  手机网页发布包使用 npm run build 或 build.ps1 构建。需要 Python 3.9+ 和 Creator 3.8.8。首次安装构建依赖运行 python -m pip install Pillow -r tools/mobile-font-requirements.txt。
  build/mobile-web/current.json 指向当前版本。npm run serve 自动选择该版本，并为相邻版本提供压缩和共享缓存。
  部署 /v/<版本号>/ 形式的入口时，先同步版本目录和共享资源目录 build/mobile-web/0000000000000000，再切换 current.json。共享目录按资源内容累积，旧标签和回滚也会读取它。
  直接部署在独立站点根目录时，只需复制该版本目录的内容，游戏会从站点本地加载资源。
  H5 单版本完整下载上限为 100,000,000 字节，每个文件按冷缓存下载一次。发布前会通过真实 HTTP 分别核验 gzip 和 Brotli 的正文、响应头与分块传输开销。部署时须使用相同的 HTTP 压缩配置。
  日常 H5 构建检查存档兼容、运行资源和下载体积。使用 npm run build -- --review 执行 Chrome 地图、换装、技能、启动恢复及画面对照等完整验收，结果在 reports/h5-download-budget/<版本号>。
  编辑器和测试构建使用 assets 内的原始素材。
  正式新角色为 1 级、VIP 0、0 金币和 0 钻石，穿戴未强化的木剑和布衣，持有 1 级原生血晶。攻杀、刺杀、烈火、开天、逐日五项技能初始均未学习。普通浏览器在同一站点下使用固定的 project.player.progress 与 .backup。升级时保留站点的协议、域名、端口和平台存储分区，版本目录可以变化。
  TapTap H5 将本机进度按平台账号的云档 UUID 分开，角色改变后自动备份。「设置 → 存档管理」显示最近成功时间，可手动备份或从云端恢复。使用 python -X utf8 tools/mobile-release.py --taptap-output <输出.zip> 构建 TapTap 上传包。云档策略及真机验收项见 docs/taptap-cloud-save-design-20261129.md。
  通用 H5 压缩包先用 npm run build -- --review 完整验收，再用 python -X utf8 tools/package-standalone-h5.py <已验收的版本号> <输出.zip> 生成。解压后的 index.html 可直接部署在站点根目录或子目录。
  发布新版本时，保持装备和怪物出生点等存档 ID 稳定。变更存档结构时，在 PlayerSaveStorage.ts 的 MIGRATIONS 末尾追加从上一格式的转换，并将该格式的存档加入回归测试。游戏读取迁移后的数据成功后才提交，原档保存在 .before-upgrade。每次 H5 构建都会核对上述新角色的开局数据，并回读 tools/fixtures/player-save-v1.json 中通过战斗培养到 3 级的测试角色，校验升级后的装备、技能、背包和货币。兼容测试失败会中止打包。
  首次在另一台机器使用时运行 npm ci，并先用 Creator 打开工程生成 temp 类型定义。

操作
  三怪物受击展示：http://127.0.0.1:9400/monster-hurt-preview.html（慢放/逐帧/左右/制作前对比）。
  鸡、鹿、红蛇均已接入各自 hurt；攻击中保留闪色，死亡优先。详见 docs/怪物受击接入-20261101.txt。
  WASD / 方向键移动；触屏或鼠标按住场景后拖动移动，松开自动索敌攻击。
  底部是紧凑五格导航：? / 技能 / 装备 / ? / 商店；两个问号保留，商店尚未开放。
  顶部为经验进度与右侧金币/金元宝，初始均为0；当前只接显示接口，未新增经验和货币结算。
  技能与装备入口复用本工程已有配置，右上“调试”仍保留完整调试项；打开暂停战斗、冷却、特效和骨骼动画。
  可切换六个装备槽、怪物阵容与数量、攻杀/刺杀/三主动技能开关，调整主动 CD 和倍率。
  可恢复生命、重置冷却、重开。野外怪物进图时和死亡冷却结束后，都在各自营地中心 4 个世界单位内随机出现。角色守在中心时，怪物可刷在旁边的空地上。整片区域都没有落脚处时会稍后重试。
  装备与调试配置使用独立 project.* 本地存储。双手镯/双戒指允许装备同款。

范围与数值
  鸡、鹿、红蛇三种，默认各 2 只。48×48 纯绿场景，720×1280 纵向设计尺寸。
  18 武器（图鉴升序至天龙）、8 衣服、13 手镯、13 戒指，共 52 件。
  排序、名称和攻击区间取当前图鉴 AI 索引。热血、皓月/皓天、神龙不在目录。
  图鉴仅接入攻击：基础 30 + 六槽攻击端点之和，每次挥击采样一个整数，整次攻击共用。
  赤血魔剑原始 15–10 端点保留；先汇总所有端点，再排序总区间供采样。无攻击字段按本阶段 0 贡献。
  不接入装备防御、血量、准确、幸运、暴击、重量、等级限制或套装。
  优先顺序：开天 > 逐日 > 烈火 > 普攻。三种主动技能独立冷却，实际释放时开始计算。
  开天 25 秒 / 3.25A；逐日 8 秒 / 2.2A；烈火 8 秒 / 2.67A。
  开天/逐日正向线段长 4、半宽 0.26，加目标受击半径，每个目标一次；烈火近战单体。
  普攻 0.5A；刺杀远段 1.8A；保留攻杀视觉叠层。伤害沿原整数分步截断，至少为 1。
  主动技能倍率为确认采用的经典三级参考方案，非宣称各时期官服统一数值。
  CD 调整从下一次释放起生效；已有 CD 可通过“重置技能冷却”清除。
  挥刀时可提前按住方向。起手至少 550 毫秒且人物挥刀动作结束后，按当前方向移动。提前松开则留在原地，下一刀仍按自身攻速计时。
  攻杀/刺杀/烈火在 attack-release 时保存世界握点、武器轴线、长度和左右朝向；后续帧使用此快照完成播放。
  出手后的转身、跑步和换武器不再改变已释放剑光的位置与方向；开天/逐日继续使用独立释放坐标。
  这是参照原作施法中断/已生成攻击独立方向规则，对 Demo 剑术视觉的适配。

模块
  assets/scripts/Battle.ts：50ms 固定步长、500ms 索敌、保持有效目标、追击/归位、攻击命中、死亡与重生。
  assets/scripts/OriginalRandom.ts：原 C# System.Random 种子序列。
  assets/scripts/Equipment.ts：六槽和攻击汇总；data/backpack-catalog.json 为筛选后的图鉴数据。
  assets/scripts/MonsterConfig.ts、MonsterRoster.ts：三怪物原数值与生成阵容。
  assets/scripts/SkillConfig.ts：自动技能 CD、倍率、范围。
  assets/scripts/ArenaMap.ts：临时场景出生点生成。未来地图模块通过 Battle.MapConfig 提供边界、出生、障碍/碰撞数据。
  assets/scripts/DemoGame.ts：继承 Demo 的角色、换装、特效与音效呈现，已删除旧菜单和背包的运行入口。
  assets/scripts/ProjectDebug.ts：独立调试界面和本地保存。
  assets/scripts/BottomNavigation.ts 实现贴底的四等分导航，依次为角色、技能、装备和商店。
  assets/scripts/TopHud.ts：透明顶部HUD、动态经验填充及金币/元宝数值，setValues为显示更新接口。
  底栏尺寸、Top Heroes源码对应与验证见 docs/bottom-navigation-topheroes-20261101.txt。
  原特效/角色动作配置文件独立保留，井中月 12° 握柄轴线不再通过刀尖重新推断。

源码对应与本轮适配
  Top-Heroes-Original/code/csharp/ScriptProj/FightModule/FightDefaultAISystem.cs：保留有效目标、最近目标、追击/攻击/归位与玩家移动优先。
  同目录 FightItemDataSystem.cs 的 ReSelectPriority：技能优先级选择。
  同目录 FightLogicSystem.cs 的 AfterRealDoSkill：实际释放后开始 CD。
  同目录 FightDataCalculate.cs 的 CalBulletDamage：攻击倍率、暴击/格挡随机与逐项整数除法。
  同目录 FightUtils.cs 的 ResetRandom/RandomIntRange：有种子的随机序列。
  本工程移植本轮基础战斗所需的原作流程。传奇人物单次挥击、三只 Demo 怪物、图鉴攻击、五种剑术特效、自动技能倍率与重生规则为已确认的项目适配。
  不将本轮测试描述为整个原 C# ECS 战斗系统的逐帧等价证明。

验证
  npm run typecheck
  npm test
  掉落大样本和首领胜率、耗时分别用 npm run test:loot-samples 和 npm run test:boss-balance 检查。
  npm run verify:resources
  npm run test:navigation 在双浏览器桌面及 390/320 触屏宽度下检查四个等宽入口、贴底、原位关闭、暂停与取消拖动。
  npm run test:top-hud：双浏览器三尺寸，检查经验/金币/元宝实时更新、初始0值、顶部贴边及点击阻断。
  服务运行后：npm run test:browser 和 npm run test:skills
  npm run test:release：覆盖木剑/井中月/王者/开天、五技能、左右向，检查起手时输入、出手后移动/转身/换武器、冷却及剑光清理。
  reports/browser-validation.json：Chrome/Edge，52 件装备、四阵容、暂停/持久化/移动、1280/390/320 宽度。
  reports/skill-browser-validation.json：Chrome/Edge，井中月五技能 × 两朝向，共 20 状态及截图。
  resource-manifest.json：590 份运行资源记录、源路径与 SHA256；迁入美术及九个关键特效/动作配置逐字节校验，顶部/底部HUD另核对本聊天美术源。
  build.log：Creator 构建记录；正常成功码为 36，脚本检查后执行页面收尾。

参考资料（已确认的技能数值方案）
  https://mir.17173.com/content/2008-10-27/20081027143304015.shtml
  https://mir.17173.com/content/2023-08-08/20230808155812479.shtml?_platform=PC
  https://bkso.baidu.com/item/开天斩/1867776
