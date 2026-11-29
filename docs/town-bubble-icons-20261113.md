# 城镇气泡仅显示图标

版本 `town-bubble-icons-20261113`。传送石气泡移除“传送”文字，保留原传送图标及气泡框。服装、首饰、武器商人分别使用新生成的上衣、项链、交叉双剑图标；七位NPC气泡均只显示图标，原强化、血石、会员、回收图标继续沿用。服务面板的名称与内容不改。

三张图标均使用内置imagegen生成，没有备用CLI/API。原始输出、提示词及引用留在 `Project/art-source/ui/town-bubble-icons-20261113/creation`。透明清理、紧裁、预乘等比缩放并居中到256×256画布，保留透明保护边；游戏按原48×48显示，原气泡尺寸、位置、翻面补偿与点击范围沿用。

运行修改仅NPC目录JSON与TownInteractionUi、MengzhongNpcDialogue两份TS，新增3张PNG及目录/资源meta共7项；旧PNG字节、地图与mengzhong-active、全部摆放、碰撞、出生点及NPC最多6帧规则保持。三位商人的功能ID、类别和房屋别名保持；移除旧文字分支并要求NPC配置有效图标，避免再显示文字占位。town-interactions-active追加iconOnlyBubbleSource，继承全部旧来源；resource-manifest只更新本任务项目。

类型检查、完整npm test、NPC六帧回归、Creator构建与finish-build、100张实际场景/共享UI PNG、两JSON与七份完整TS映射核对通过。稳定构建在outputs同名build-final，9525独立服务验证；13张共享城镇UI图在9525及9400的HTTP SHA一致。独立无界面Chrome1280/390/320检查全部气泡无Label节点、七张图标资源有效/居中/尺寸与翻面、七NPC及传送石8处真实点击、底栏不误选、暂停恢复、全存储及重载，通过error/warn为0；9400另以全新隔离上下文确认。没有操作用户正式浏览器或真实存档，未测实体手机。构建既有提示保留日志。

报告与截图在 `Project/reports/town-bubble-icons-20261113`，new-icons.png为生成素材，actual-bubbles-strip.png为游戏实际气泡截图拼接。原稿与不可覆盖before、运行快照及收据均保存在art-source/ui同名目录。复核：`python -X utf8 tools/town-bubble-icons.py verify` / `compiled` / `http_verify`。
