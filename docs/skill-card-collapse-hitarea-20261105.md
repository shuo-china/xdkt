# 技能展开卡片点击收起修复

用户截图红框位于技能说明下方、效果区上方。修复前只有标题与箭头有切换事件，点击该空白区后仍为 `expanded=cisha`，已在 IAB 复现并保存 `iab-before.jpg`。

仅在展开卡片的根节点绑定既有 `tap()` 来收起。标题、箭头与学习/升级按钮原有独立命中层继续阻止事件冒泡，不会重复切换；拖动沿用原有距离阈值和取消事件，滚动不会误收起。所有视觉布局和技能规则保持本文件修改前版本。

本轮仅修改 `SkillListPanel.ts` 两行（注释与绑定），严格差异见 `reports/skill-card-collapse-hitarea-20261105/change.patch`。无新增运行文件、资源或生图。

验证：typecheck、Creator 36/finish-build、编译完整源码与当前TS一致；IAB主9400默认651×622原生点击红框对应(404,349)成功收起，标题和箭头各切换一次，升级按钮独立显示未开放提示、卡片仍展开；正文拖动滚动后仍展开，project存档不变，最终error/warn0。没有更改视口，最终技能页保持收起。未重跑完整npm/独立ChromeEdge/实体手机。

源快照及用户截图：`art-source/ui/skill-card-collapse-hitarea-20261105/`。实拍与浏览器记录：`reports/skill-card-collapse-hitarea-20261105/`。
