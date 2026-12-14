# 装备弹窗加高

按用户“弹窗太矮了，高一点”的要求，仅将装备主弹窗加高 50%：源设计高度 1096→1644，内容裁切高度 1028→1576。新增空间交给下方装备列表，底端仍停靠独立导航上沿，顶部不会超出屏幕。角色、技能、背包、商店仍用原高度。

弹窗沿用原 PNG，用运行时克隆 SpriteFrame 的上下切片伸展中间纯色区域，保留顶部铜杆和底部铜棕带；克隆帧随节点销毁。装备页内容倍率不随高度增加，上一版统一框大小、五列、126/112 步长、20% 主体留白、八穿戴格顺序和人物适配均保持。原 PNG、meta UUID、所有其他运行资源及资源 manifest 不变。

仅 ReferencePopup.ts 一个运行 TS 改，其余 5422 个 assets 字节不变，没有运行新增/删除。类型检查、完整 npm test、Creator 36/finish-build 和 6 个完整编译 TS 映射通过。隔离 IAB 9509 origin 按真实 CSS 390×844、320×568、1280×900 冷载入验证加高比例、上下边界、五列/间距、八格点击/详情返回、目录尾项可滚动到达、背包框大小一致与全部存储保持。390 的列表高度由 274.04→600.93 世界单位；原装备框仍为 112，与背包一致。最终结果见同名 reports/browser-validation.json。

未操作用户正式浏览器或 9400 存档，未测实体手机。目录满行截图仅替换渲染数据后恢复，不发放装备。before-390.png 不覆盖。Creator 既有两条配置提示保留。equipment-preview-active 指向本轮登记，继承上一版装备框和图标来源；共享壳、底栏、装备框、两个图标布局 active 均不变。上一版 equipment-fluid-width 的核验转发本轮。

复核：`python -X utf8 tools/equipment-popup-taller.py compiled`。当前实拍为 reports/equipment-popup-taller-20261113/after-390.png。
