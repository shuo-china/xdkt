# 移除可升级标签

按用户截图，删除展开技能卡片的绿色“可升级”底牌和文字节点。仅移除创建节点的四行代码；下方升级按钮、等级、位置、正文点击收起修复和所有资源保持。

源快照与用户截图：`art-source/ui/skill-upgrade-badge-removed-20261105/`。严格四行删减差异与实机记录：`reports/skill-upgrade-badge-removed-20261105/`。

验证：typecheck、Creator36/finish-build、技能PNG及四份源码映射一致通过；IAB默认651×622确认标签节点为0、升级按钮存在，空白点击收起和标题重开正常，error/warn0，视口未改，最终展开技能页保留。未重跑完整npm/独立ChromeEdge/实体手机。
