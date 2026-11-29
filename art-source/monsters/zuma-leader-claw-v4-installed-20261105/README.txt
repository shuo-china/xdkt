祖玛教主 Project 接入 — zuma-leader-claw-v4-installed-20261105

来源：outputs/zuma-bear-structure-20261105/claw-feet-shoulders-v4。目标已按用户后续要求确认为祖玛教主，不是早期虹魔教主。
保留最新整体爪脚、肩膀轮廓和八帧攻击修绘。44张已批准RGBA帧无缩放、重绘、滤镜或像素颜色修改，裁去透明外框后打包4096×4096图集。待机20帧/.8秒、移动15帧/.6秒、攻击8帧/.8秒、受击1帧/.22秒。Spine3.8区域附件切帧；不是原版M1009原生骨骼。
主体464×500，练功师基准320；使用Project既有人物公共像素密度，不把原始500像素当屏幕500像素。原画布脚点400,694，所有动作同一锚点。原稿无独立死亡动画：仅保持已有受击姿态，随后沿Project现有规则淡出，未新增绘制死亡动作。

入口：Project调试→怪物阵容→祖玛教主。运行资源已接入目录、类型、战斗、受击与动画处理、尺寸/血条、伤害字及命中特效。
展示：http://127.0.0.1:9400/zuma-leader-preview.html
游戏：http://127.0.0.1:9400/?map=noviceCamp&monster=zumaLeader
此游戏URL临时按原森林出生点替换展示怪物；地图文件和正式默认阵容保持不变。未新增祖玛地图或配置正式刷新位置。
怪物接入测试采用既有通用基线HP150/攻击8/速度1.55、400ms命中、5秒重生及既有掉落。不是已批准的教主专属数值/掉落表，正式地图配表仍待配置。

本轮0生图/0付费API；5既有运行文件改，7运行新增，0删除；Demo17910资源保持，Project其余4332基线文件保持。只在Project接入。
typecheck、完整npm test、Creator退出36/finish-build、4221资源核对通过。44帧经实际Spine运行时采样，坐标误差0；图集逐裁片RGBA与原帧一致，编译PNG/atlas/JSON及两目录、三份完整TS源码映射一致。
Chrome和Edge各1280×900/390×844/320×568：真实调试选择、五个画面采样、受击恢复、真实战斗事件死亡300/重生5300/再死亡5600、死亡动作接口、测试存储不变、重载原阵容、无横向溢出全部通过，error/warn0。独立动作页播放/暂停/镜像/重播/逐帧检查通过。QA使用独立浏览器上下文，没有改用户装备存档。
未测实体手机/原生触摸；未声称应用内浏览器实际观察。打开预览面板仅提交打开请求。

权威：art-source/monsters/zuma-leader-active.json。原帧、来源说明/提示词、图集、裁片登记、运行快照在同名art-source目录；验证记录和截图在同名reports目录。
工具：tools/zuma-leader-install.py仅首次；zuma-leader-verify.py verify/compiled/scope；zuma-leader-test.cjs、zuma-leader-browser-test.cjs、zuma-leader-preview-check.cjs。后续不要恢复旧肩部/无爪脚版本；正式地图刷新与教主专属数值单独配置。
