# 背包装备可见主体统一显示

用户要求背包里的武器、衣服、饰品使用同样方式处理。63张原图均为512×512，其中饰品可见主体最长420源像素；此前统一缩放整张画布导致饰品额外偏小。

现仅在BackpackPanel及其背包详情使用BackpackIconLayout：按实际PNG的alpha>3边界计算可见主体，保持比例，最长可见边统一为格子76%，主体中心落在格心，最长边两侧至少各12%安全间距。112格对应85.12设计单位。37件饰品从约69.83增至85.12，约增21.9%；原本主体已铺满画布的武器/衣服基本保持，其他少量边距差异也按同一规则归一。形状长短比例保持，没有把所有物品拉成正方形。

只1既有运行TS改，增加BackpackIconLayout.ts及其Creator meta，其余5420项既有assets字节保持。63PNG原始RGBA、原画布、metaUUID、catalog/数值/dropIconScale、掉落尺寸、共享EquipmentPresentation、装备页/详情与2×2排布、实时人物及单阴影、6px框安全边/纯色底/独立底栏保持。非装备道具沿原渲染路径。

源icon-bounds.json记录63PNG的边界与SHA，helper内边界表由其生成；将来替换图标时应同步边界表。纯函数测试直接解码当前PNG交叉核验，并纳入npm test，可检测边界表过期。

typecheck、完整npm、Creator36+finish-build、六份完整TS映射、63编译PNG字节核对通过。独立Chrome1207×2147、390×844、320×568三尺寸各63列表布局、桌面63详情/移动各10详情物理点击、返回/跨页/重开/重载及全存储检查通过error warn0。未操作用户正式浏览器/存档，未测试实体手机；Creator原有两配置提示留日志。

权威backpack-icon-layout-active指同名registration；backpack-active保留原source并追加equipmentIconLayoutSource。原inventory-icons-active、equipment-preview-active、equipment-frames-active、shared-popup-active、bottom-navigation-active及resource-manifest均保持。源/docs/reports同名，subject-comparison.png、visible-size-summary.json及browser-validation.json可查，before不可覆盖。

复核：node tools/backpack-subject-layout-test.cjs；python -X utf8 tools/backpack-subject-unified.py verify / compiled；node tools/backpack-subject-browser.cjs。新helper只服务背包和背包详情，不把显示放大写回原图或掉落参数。
