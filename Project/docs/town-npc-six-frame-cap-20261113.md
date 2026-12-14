# NPC动画六帧上限

版本 `town-npc-six-frame-cap-20261113`。所有7位城镇服务NPC的循环条目均不超过6帧：强化铁匠6帧、武器商人6帧，其余5位各5帧。铁匠原循环7条，末尾350ms与开头700ms使用同一待机图，跨循环边界合并为1050ms后成为6条，总长2200ms不变；5个独立姿态全部保留。其他NPC循环完全不改。后续打包器及回归检查也限制最多6帧。

只修改游戏地图JSON中的版本与铁匠时序，所有NPC贴图、人物落点、摆放、朝向、房屋、长城围墙、道路、池塘、碰撞、出生点、7项服务及存档规则保持。135张城镇当前及既有PNG逐字节保持，没有新生图、API、运行资源新增或删除。来源登记继承上一版，before不可覆盖；旧核对转发当前，旧安装仍拒绝回退。

类型检查、实际数据非等时动画循环/边界/六帧上限测试、Creator构建与finish-build、编译地图及87张场景PNG核对通过。独立Chrome1280/390/320核对所有7组实际加载帧数、铁匠六个播放状态和循环回绕、固定落点、强化入口、暂停恢复、刷新及全部存储保持。独立9400新上下文核对当前版本，没有操作用户正式浏览器或存档，未测实体手机。构建日志保留原配置提示。

源和备份：`Project/art-source/maps/town-npc-six-frame-cap-20261113`。报告：`Project/reports/town-npc-six-frame-cap-20261113`。复核：`python -X utf8 tools/town-npc-six-frame-cap.py verify` / `compiled`；`node tools/town-original-animation-test.cjs`。
