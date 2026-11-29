# 装备分类与列表对齐

分类栏改为读取下方五列装备网格的实际宽度，并应用相同缩放。左右外边缘、五列中心和横向步长一致；分类按钮高度及图标不变。穿戴八格、人物、装备框大小、20% 留白、装备格间距、每行五个、已加高 50% 的弹窗与列表高度均保持。

仅 PopupManager.ts 一个运行文件修改，其余 5422 个 assets 原字节保持，无运行新增/删除，PNG、meta、资源 manifest、经济与存档规则不变。类型检查、完整 npm test、Creator 36/finish-build 和五个完整编译 TS 映射通过。

独立 IAB 9511 origin 以 390×844、320×568、1280×900 真实 CSS 视口冷载入检查：分类栏两边与网格两边重合，五列中心及间距重合，五分类点击/列表详情返回、重开和全存储保持。目录满行只改渲染数据并恢复，不发放装备；before-390.png 不覆盖。未操作正式浏览器或 9400 存档，未测实体手机。Creator 既有两条配置提示保留。

登记、源码快照、before 在 art-source/ui/equipment-category-align-20261113；实拍和 browser-validation.json 在 reports 同名目录。equipment-preview-active 继承装备框、图标与弹窗高度来源；其他 active 不改。旧 taller 核验转发本轮。复核：`python -X utf8 tools/equipment-category-align.py compiled`。
