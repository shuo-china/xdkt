# 小刀开天：换机开发

## 第一次拉取

1. 安装 Git、Git LFS、Node.js（本项目以 22.x 验证）、Python 3.11 和 Cocos Creator 3.8.8。
2. 先运行 `git lfs install`，再用 GitHub 仓库页面的 Clone URL 克隆。不要用 Download ZIP 代替克隆：美术大文件由 Git LFS 管理。
3. 进入克隆目录，执行：

```powershell
git lfs pull
npm ci
python -m pip install Pillow -r tools/mobile-font-requirements.txt
npm run verify:checkout
```

在 Cocos Dashboard 中添加这个目录，选择 3.8.8 打开。等编辑器首次导入资源、生成类型定义后，再运行 `npm run typecheck`。运行 H5 构建时设置实际安装路径，例如：

```powershell
$env:COCOS_CREATOR = 'C:\CocosEditors\Creator\3.8.8\CocosCreator.exe'
npm run build
npm run serve
```

浏览器打开 `http://127.0.0.1:9400/`。布局工具可用 `node tools/town-layout-web/server.cjs` 启动，访问 `http://127.0.0.1:18769/`。两个流程都不需要同级 Demo 项目、本地备份或玩家存档。

## 素材与提交范围

- `assets/`：游戏代码、地图、实际运行的美术与音效、Creator 的 `.meta`；修改资源时应保留已有 UUID 和配套 `.meta`。
- `art-source/`：可编辑原图、母版、动作帧生成源和动作原视频；新增归档集中在 `art-source/originals/`。原素材不进入游戏构建。
- `inputs/`：本项目历史录入的源输入。文件名或字节相同的素材不需要再从临时输出目录复制一份。
- `tools/`、`web/`、`settings/`、`extensions/`：构建、开发及本地布局。旧的 `verify:resources` 是历史来源比对，涉及本机旧 Demo 和外部图鉴数据；换机使用上面的 `verify:checkout`，不需要复制那些参考项目。
- 不跟踪打包目录、运行日志、测试截图、编辑器缓存、依赖缓存、玩家存档或任何凭据。回归测试用的合成存档位于 `tools/fixtures/`，不是玩家存档。

若素材只有几行文本（开头为 `version https://git-lfs.github.com/spec/v1`），先确认账号权限和 Git LFS 下载成功，再打开 Creator。

