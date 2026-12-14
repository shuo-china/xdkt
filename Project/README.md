# 小刀开天客户端

从 [仓库根目录](../README.md) 安装两端依赖并配置本地联机服。Creator 工程目录为本目录，版本 3.8.8。测试与本地联机依赖同级的 `../server/`。

- `assets/` 包含 TS 脚本、场景、配置、游戏资源与 Creator UUID。修改资源时保留配套的 `.meta`。
- `art-source/` 与 `inputs/` 存放原始制作资料。参见 [怪物攻击来源表](art-source/monster-attacks.md)。在此目录运行 `npm run verify:checkout` 检查地图、骨骼、贴图、媒体和攻击源文件。
- `web/`、`build-templates/`、`settings/`、`extensions/` 包含 H5、微信小游戏构建配置和资源。使用 `COCOS_CREATOR` 指定编辑器路径。运行 `npm run build` 生成 H5，`npm run serve` 在本地提供 H5 并代理到联机服。
- `python -X utf8 tools/wechat-release.py --help` 查看微信打包参数。城镇布局工具可用 `node tools/town-layout-web/server.cjs` 启动，访问 http://127.0.0.1:18769/ 。
- 旧版 `verify:resources` 和部分历史制作脚本引用了原电脑的 Demo、图鉴、试制目录和已清理的旧构建。历史记录保留了当时的路径。日常开发使用根目录的换机验证流程。
