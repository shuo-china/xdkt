# 背包去未拥有字样与穿戴栏统一间距

用户要求去掉背包里的“未拥有”，加大安全间距，随后明确人物穿戴栏中的装备也按背包同间距比例处理。

BackpackIconLayout的可见主体最长边由格子76%改为68%，主体仍按alpha>3边界居中并等比显示，四边至少各16%安全留白。边界表从63件装备扩充到8款魔血石，总71张原图。BackpackPanel的装备格未拥有叠字为空，背包详情改用中性“装备效果预览”；真实数量、未拥有预览、已拥有标记不变。

EquipmentCell增加可选可见主体适配，仅在PopupManager创建八个穿戴格时启用；由此背包、背包详情与实际已穿戴装备共享68%规则。原124格、左右2×2顺序/坐标、人物位置/0.58倍率/单阴影、分类/列表、边框6px外侧保护与纯色底、独立底栏保持。空槽类型提示沿原样；其他装备列表/装备详情/替换/回收/拾取提示继续沿原几何，掉落与经济规则不变。

仅4既有运行TS改，运行0增删，其余5419项assets字节不变；全部71PNG及metaUUID、catalog、dropIconScale保持。没有生成、改写或重新导出装备图。112格主体最长76.16，124穿戴格主体最长84.32，都是68%；最小单边留白分别17.92/19.84，即16%。

typecheck、完整npm、Creator36+finish-build、6TS全文映射与71编译PNG SHA通过。独立Chrome1207×2147/390×844/320×568，各63背包列表、各97穿戴槽位渲染样本；桌面63/移动各10背包详情物理点击与每尺寸八穿戴格点击/返回，重开重载、真实数量与全存储检查通过error warn0。穿戴填满截图使用纯渲染fixture，随后恢复真实穿戴再点八格，不发放/穿戴测试物品。未操作用户浏览器/存档，未测实体手机，Creator既有两配置提示保留。

backpack-icon-layout-active与equipment-icon-layout-active指同名registration；backpack-active和equipment-preview-active保留原source并追加equipmentIconLayoutSource，保持原背包与紧凑布局来源。其他active与resource-manifest保持。旧backpack-subject-unified.py verify/compiled转当前。源/docs/reports同名；backpack-before-after.png、worn-before-after.png、equipment-panel.png及browser-validation.json可查，before不可覆盖。

复核：node tools/backpack-subject-layout-test.cjs；python -X utf8 tools/inventory-worn-padding.py verify / compiled；node tools/inventory-worn-padding-browser.cjs。
