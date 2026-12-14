# 装备强化界面

版本：equipment-enhancement-panel-20261105

入口：装备页顶部“强化装备”。流程：全部装备网格 → 点击一件 → 强化详情；返回恢复筛选与滚动，红X退出强化回到装备页。Esc/遮罩逐层返回。装备根页继续持有暂停。

列表：全部、武器、衣服、手镯、戒指、项链。首屏五列六行30格，可滚动查看63件现有装备目录。魔血石明确排除；其已有单独升级流程保持。

数据：装备图、名称、品级和当前属性读取现有Project装备所有者。当前强化等级沿用detailEnhancementLevel，未配置时+0。强化后属性与等级、金币/元宝消耗待配置；拥有量读取TopHud.values。点击强化仅提示“强化功能暂未开放”，不写属性、装备、货币、库存或存档。用户本轮确认“先接界面，规则后续再配”。

实现：EquipmentEnhancementModel / EquipmentEnhancementAssets / EquipmentEnhancementPanel。功能入口独立加载3张PNG及裁片定义，加载失败可重试，不阻塞其他弹窗。PopupManager接入口、布局、刷新、返回、销毁和测试快照。原装备展示、人物比例、槽位及魔血石流程不改；装备回收入口与强化入口在原顶部区域并排。

来源：art-source/ui/equipment-enhancement-panel-20261105；权威指针art-source/ui/equipment-enhancement-active.json。两张批准稿、生成原RGBA、3份生成提示词与原路径/SHA、运行快照齐备。内置imagegen3次，0单独计费API。运行PNG原字节保持，SpriteFrame裁取控件。

验证入口：
- node tools/equipment-enhancement-test.cjs
- python -X utf8 tools/equipment-enhancement.py verify
- python -X utf8 tools/equipment-enhancement.py compiled
- python -X utf8 tools/equipment-enhancement.py scope

本轮build/typecheck/npm test/专用模型测试/3039资源/编译一致性通过；IAB主9400正式点击及390×844、320×568重载验证通过。报告和实拍：reports/equipment-enhancement-panel-20261105。未测实体手机、原生触摸、独立Chrome/Edge全套。

后续应先确认真实可强化库存、强化等级所有权、成长与消耗配表，再接强化事务。不得把设计示例+3→+4、3–9→3–10、2000金币/20元宝当成批准规则。

