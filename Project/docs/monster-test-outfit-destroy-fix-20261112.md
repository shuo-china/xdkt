# 怪物测试不显示：服装背饰延迟销毁异常修复

用户再次报告选怪后仍显示城镇。先核实 9400 实际服务当前构建，再只读用户现有页面，不点击、不刷新、不切换窗口、不写页面：修复脚本已加载、game.isPaused=false、director.isPaused=false，但director帧数停在142，pacer计数仍前进；控制台反复报 AttachUtil.init → Skeleton.sockets setter → OutfitBackAccessory.onDestroy 的 null bones 错误。上一轮“恢复暂停”不是这个现场的根因；保留其独立的后台暂停保护，不再将它单独视为本问题的修复。

独立无界面Chrome通过同帧切换战神盔甲/天龙圣衣并重建角色，制造多个尚未延迟销毁的挂点，精确复现相同报错和帧数冻结、引擎未暂停、选牛魔王但城镇不更新。直接给URL加服装参数而未制造同帧销毁条件不足以复现，已收敛到实际失败条件。

仅改 OutfitBackAccessory.ts 的销毁清理：先断开组件引用，只有owner严格有效、骨架数据和运行骨点仍存在时才更新挂点；挂点节点也按严格有效性销毁。避免将有效性延迟一帧的普通isValid误当作骨架仍存在。没有吞异常、没有定时强制重绘，活体挂点的配置/随动/位置/比例/旋转源码保持。怪物测试上轮保护及原13名单、怪物PNG/帧数/动作/时序/显示倍率/meta、服装武器美术和全部经济存储均保持。

验证：typecheck、完整npm test、Creator36+finish-build；完整TS源码映射只归一CRLF后匹配，9400 HTTP实际脚本SHA与构建相同。全4996项assets仅本TS变化，其余4995项保持；18已压缩怪物PNG源/编译字节保持。独立Chrome1280×900、390×844、320×568，按真实失败条件切换/重建后帧数持续前进，8套衣服同帧连续切换×3轮、独立背饰销毁、存活owner挂点移除、装备头像连续换装/关闭/重建均通过。随后全部13怪物五动作双方向三时点共1170姿态，39张GPU图均实际有背景和怪物；原尺寸/适应/关闭重开/刷新通过，页面error/warn0，预览期间战斗与全部存储一致。未停用DemoGame组件，没有连接用户浏览器执行测试。

用户现有已卡死页面未被自动刷新或修补，需要用户自行重新载入新脚本。未测实体手机/完整经济。权威 art-source/characters/outfit-back-lifecycle-active.json 指本 registration；原稿/全SHA/用户截图保留同名source，实拍/真实错误/复现及回归日志保留同名reports。复核：python -X utf8 tools/monster-test-outfit-destroy-verify.py；后台回归：node tools/monster-test-outfit-destroy-regression.cjs。
