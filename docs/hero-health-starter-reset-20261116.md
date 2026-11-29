# 人物血条与装备存档整理（2026-11-16）

- 游戏中人物血条恢复显示，血量改变时沿用原有比例更新，死亡隐藏。
- 普通游戏进入时，仅执行一次装备整理。保留已有木剑、布衣各一件（优先当前穿戴），缺少时补一件初始装备，并穿戴；血石等级、金币、元宝、经验、技能及其他非装备数据不变。
- 整理前复制同源浏览器中全部 `project.*` 相关存储并读回验证。备份键格式为 `project.economy.v1.backup-before-owner-equipment-reset-20261116-r<revision>`，值是包含原始字符串的 JSON。
- 若备份或读回校验失败，不清理装备。清理成功标记与经济存档同一次写入；之后新获得的装备不会再次清除。
- 不删除项目装备图片、目录或掉落定义。不控制用户鼠标，不直接操作用户真实浏览器资料。
- 手机和电脑各自浏览器、不同网址有独立存档。需要刷新对应网址后迁移生效。测试在隔离浏览器存储中进行，不代表已更改手机现有存档。

恢复方法：先将上述备份键的完整值导出保存，确认目标浏览器/网址正确。为防止恢复原数据后再次执行本次一次性迁移，需要先停用 DemoGame 中 `resetOwnerEquipmentOnce` 调用并构建，或为从备份恢复的经济存档设置 `ownerEquipmentReset20261116: true`。再将备份 `storage` 对象里的原始字符串按键恢复到同源 localStorage 并重新进入游戏。不要直接清空全部 localStorage。

验证：`node tools/hero-health-starter-reset-test.cjs`，`node tools/hero-health-starter-reset-browser.cjs`。
