# 装备人物展示简化

用户最新要求覆盖此前整页第二版替换：装备页面其他部分保持原样，中间只显示人物和脚下一个阴影，直接使用共享弹窗底色。

运行修改只有 `PopupManager.ts` 删除装备页城门/庭院背景的三行创建代码。实时 Spine 人物、换装与武器联动、现有阴影、人物位置和显示倍率保持；装备格、分类栏、列表、弹窗尺寸与独立底栏保持原有实现。全页第二版探索及原始生成稿另存 `art-source/ui/equipment-page-second-20261113`，未保留其运行资源。

验证：类型检查、Creator 构建与完整编译源码映射通过；320×568、390×844、850×1280、1207×2147 独立无界面浏览器覆盖五入口、分类/详情返回、原位关闭、停靠、加载取消、存储与暂停。人物区域五处实际 GPU 取色均为弹窗 #E2C2AC（小尺寸允许一级舍入），恰有一个脚下阴影。390 对照中，人物展示区域及画面顶部场景以外的像素差为 0。其余 5424 个既有 assets 文件字节不变，运行资源无新增或删除。

查看 `reports/equipment-preview-plain-20261113/equipment-panel.png`、`comparison.png`、`results.json`、`scope.json` 和 `pixel-comparison.json`。复核命令：`python -X utf8 tools/equipment-preview-plain-verify.py`、`node tools/equipment-preview-plain-test.cjs`。

未操作用户正式浏览器或存档，未测试实体手机。Creator 既有两条配置提示保留在构建日志。
