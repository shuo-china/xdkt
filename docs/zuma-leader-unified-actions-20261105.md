祖玛教主完整动作修正 — zuma-leader-unified-actions-20261105

用户指出拆件版本肩膀分离、螃蟹步和四肢组装感。本修正放弃15骨7部件变形，使用同一Top Heroes身份的完整人物整绘动作帧，不恢复旧Q版或写实稿。

采用12帧移动、8帧攻击、8帧受击、8帧死亡，共36原RGBA格子全部原字节打包，实际选用32张姿态；各动作中立首末统一复用attack_00。Spine3.8单root/单slot、36四顶点mesh附件逐帧切换；非原生骨骼，不称60fps新绘。移动12帧/.8秒；攻击.8秒且400ms出手；hurt.4；die后仰、屈膝、手支地、侧卧至1.5秒，停至1.8秒后淡出，2.5秒结束。idle1.2秒轻呼吸。自然等比height500，公共密度保持。

本修正7次内置image_gen，4采用3拒绝（受击两张背景雾、攻击首稿边距），0单独计费API。此前被用户否定的拆件尝试10次生图另保留。生成图、全提示词、切格锚点序列与SHA在outputs/art-source同名目录；alpha原样保留，未用代码抠图重绘。

本修正4运行资源改0增删；整体动作任务包括此前DemoGame两项视觉时长，共5运行文件改0增删。Demo及其他怪物、地图、阵容、英雄出生、碰撞、经济逐字节保持。瘟疫(47.25,-24.25)、400ms命中、B3奖励与45分钟重生保持；monster-review已移除的两怪与三虫侧面稿保持。

验证：typecheck、完整npm test、4396资源、Creator36/finish-build、6编译资源和Battle/MonsterConfig/DemoGame全文映射通过。Cocos3.8.8原生Spine3.8 WASM双向574姿态/2296顶点、UV和附件核验，最大误差.000030517578125px。初轮差异来自JS双精度与WASM float32附件边界，按原生float32 trackTime一致采样后通过，未放宽误差。
Chrome1280、Edge390、Chrome320三组五动作双向/400ms出手附件/受击恢复/两次真实击杀奖励与45分钟冷却重生/死亡停留与2.5秒淡出/刷新冷却/安全城菜单通过，error warn0；隔离测试存储，未消费用户正式角色，未测实体手机/原生触摸。

历史旧zuma-spiders全量检查因已授权monster-review洞穴删除的旧catalog断言失败，不恢复旧洞穴。当前自身逐字节范围与编译核验通过。旧祖玛工具转发新验证并拒绝恢复拼装稿。权威active保留placement和appearance指针。

入口：http://127.0.0.1:9400/zuma-leader-preview.html
动态证明：outputs同名/actions.gif；游戏实拍：reports同名目录各channel/width截图。IAB新一版未自动刷新（工具在交接中移除），此前IAB检查对应已拒绝的拆件稿，勿混称整绘版IAB通过。
