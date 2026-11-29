# 13 种怪物帧动画 PNG 无损压缩

当前默认怪物测试中的 13 种：鹿、邪恶钳虫、红野猪、白野猪、魔龙教主、沃玛教主、魔龙刀兵、祖玛卫士、牛魔王、蝎子、黄泉教主、沃玛卫士、沃玛战将。

动画文件总大小由 179.85 MB 降为 168.93 MB，节省 10.92 MB（6.07%）。仅重新编码实际引用的 18 张 PNG。JSON、atlas、帧数、时间、UV、偏移、尺寸、人物比例和游戏显示大小均保持。13 种共 520 张独立帧图。

pyoxipng 9.1.1，level=4，关闭透明像素优化、位深降低、颜色类型降低和调色板降低。所有 PNG 的非 IDAT 块保持原字节；完整 RGBA 解码字节相同，包括透明像素的 RGB。原图和旧来源在不可变 before 目录及已有内容寻址 masters 中保留。新增编码结果保存为新 masters，active 只同步本次 PNG 收据并追加 losslessPngSource，旧来源链保留。resource-manifest 只补充本次此前未登记的 18 行。

验证：18 PNG 解码字节完全相同；全部 assets 文件清单核对（仅 18 PNG 改，其余 4978 项不变）；typecheck；Creator 构建及 finish-build；18 编译 PNG 原字节与源一致、13 atlas 和 13 动画 JSON 编译内容一致。独立 Chrome 在 1280×900、390×844、320×568 下，39 张最终定格实际 GPU 画布截图经离线解码逐字节核对完全一致。两轮分别遍历 1170 个动作/方向/时点，HTTP PNG 哈希、页面 error/warn、预览战斗及存储检查通过；末尾跨轮中间采样布局/适应倍率断言不同，未记作全状态跨轮数值一致，诊断保留 qa-history/browser-cross-run-layout.json。用户要求停止操控电脑后未再运行浏览器自动化。

用户随后要求打开游戏，已按指令打开正式 Chrome 游戏的 13 种怪物测试列表，既有井中月/战神盔甲选择保持；用户说“不要操控电脑”后立即停止所有 UI 输入，仅离线完成文件核对和报告。未测实体手机或完整经济流程。本次没有改变运行 TS，因此未重复与本次变更无关的 TS 单元测试。PNG 无损编码缩小文件体积，解码后的贴图像素量保持。Creator 两条既有构建配置提示保留在 build-stderr.log。

复核：`python -X utf8 tools/monster-frames-lossless-png.py verify` / `compiled`。prepare/install 拒绝重复覆盖；build 始终从不可变 before 导出。报告在 `reports/monster-frames-lossless-png-20261112/`；权威收据在 `art-source/monsters/monster-frames-lossless-png-20261112/registration.json`。

编码器文档：https://github.com/nfrasser/pyoxipng 、https://github.com/oxipng/oxipng 。
