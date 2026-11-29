# 装备框透明安全边加大

用户要求安全边缘加大一点。七种既有装备框（五品质、空槽、选中）四边全透明保护由至少2源像素加至至少6源像素。保留原双层圆角与纯色底，未生成/重绘素材；从上一版已认可RGBA框紧裁后预乘等比缩小约4%、在原切片居中，空出的区域完全透明。六色中心严格单一RGB，选中中心透明。

运行只改popup-skin.png。PNG尺寸、metaUUID、切片JSON、全部TS/地图、124格与点击范围、装备图标及显示大小、2×2排布、人物及单阴影、分类/列表/详情/底栏/经济存档均保持。其余5420项assets字节保持，运行0增删；七切片外RGBA差0。每框旧/新边距及bounds记录在packaging.json。

类型检查、Creator36+finish-build、六份完整TS映射、PNG编译与实际HTTP SHA通过；独立Chrome1207×2147、390×844、320×568三组五分类、详情点击返回、存储与单阴影检查通过，六色GPU108点及选中透明中心通过，error warn0。未动正式浏览器或用户存档，未测实体手机，未重复未改TS单测；Creator既有两配置提示保留。初始9400服务已停止，测试前以隐藏进程恢复原服务，无浏览器操作。

源登记equipment-frames-active与shared-popup-active指equipment-frame-safety-20261113并保留上一版来源；equipment-preview-active和bottom-navigation-active原字节保持。resource-manifest仅更新本PNG一行。上一版equipment-frames-flat-first.py的verify/compiled转发当前，旧build已登记后仍拒绝覆盖。

检查命令：python -X utf8 tools/equipment-frame-safety.py verify / compiled；node tools/equipment-frame-safety-browser.cjs。before不可覆盖。实拍/对照在reports/equipment-frame-safety-20261113：equipment-panel.png、actual-quality-frames.png、before-after.png、gutter-comparison.png、gpu-validation.json。安全边为PNG外侧透明留白，图标尺寸没有改变。
