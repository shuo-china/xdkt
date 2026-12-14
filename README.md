# 小刀开天

客户端与联机服在同一个提交中发布。用 Cocos Creator 3.8.8 打开 `Project/`，保留同级的 `server/`。服务端从 `Project/assets/scripts/core` 引用战斗规则和协议，并读取 `Project/assets/resources/data`。单独下载一个目录无法运行完整联机版。

## 在新电脑恢复项目

以下命令使用 Windows PowerShell。安装 Git、Git LFS、Node.js 22、Python 3.11、Cocos Creator 3.8.8 和 MySQL。本项目用 MySQL 5.7.26 验证。请选择较短的克隆路径。GitHub 的网页 ZIP 不能代替 Git LFS 校验。

### 日常开发

以下命令拉取最新一版，安装两端依赖，再下载运行资源、构建校验所需的母版和全部怪物攻击原件。当前需要下载约 2.63 GB 的 Git LFS 文件。其余美术档案暂时只保留指针，编辑这些文件前先按下一节补齐。

```powershell
git lfs install
git -c "lfs.fetchexclude=**" clone --depth 1 -c core.longpaths=true https://github.com/shuo-china/xdkt.git xdkt
cd xdkt
npm --prefix server ci
npm --prefix Project ci
python -m pip install Pillow==12.3.0 -r Project/tools/mobile-font-requirements.txt
python -X utf8 Project/tools/pull-dev-assets.py
python -X utf8 Project/tools/v2-rules.py
```

### 补齐全部美术档案

在仓库根目录执行下列命令。当前完整版本约有 6.20 GB 的独立 LFS 文件，Git LFS 会复用已下载的内容。需要查看更早的提交时再运行 `git fetch --unshallow`。

```powershell
git lfs pull
git lfs fsck --objects HEAD
npm --prefix Project run verify:checkout
python -X utf8 Project/tools/archive-production-art.py verify
```

如果使用离线包 `xdkt-2.0.1-offline.zip`，请对照旁边的 SHA-256 校验后解压到短路径。进入同时包含 `Project` 和 `server` 的目录。离线包已包含实际大文件，不含 Git 历史。执行上面两节中安装依赖和校验的命令，跳过 Git 命令和 `pull-dev-assets.py`。

如果提示 Git LFS 无权下载或配额不足，请先解决下载问题再导入 Creator。后续换分支或恢复旧版时，客户端和服务端一起切换。早期只有客户端的提交以仓库根目录为 Creator 工程。

## 本地联机

1. 在本机 MySQL 新建隔离的开发库，例如 `CREATE DATABASE xdkt_dev CHARACTER SET utf8mb4;`。给本地开发账号授予该库的建表、迁移和读写权限。
2. 首次运行 `Copy-Item server/.env.example server/.env`。填写 `DB_HOST`、`DB_PORT`、`DB_USER`、`DB_PASSWORD` 和 `DB_NAME=xdkt_dev`。可用 `node -p "require('node:crypto').randomBytes(48).toString('hex')"` 生成独立的 `JWT_SECRET`。开发环境保持 `HOST=127.0.0.1`、`PORT=9500`，本地调试账号无需平台凭据。
3. 用 Creator 打开 `Project/` 并等待首次导入完成。编辑器会生成客户端类型检查所需的 `temp/tsconfig.cocos.json`。回到仓库根目录运行下列命令，把编辑器路径换成实际位置。

```powershell
npm --prefix server run migrate
npm --prefix server run typecheck
npm --prefix server run build
npm --prefix Project run typecheck
npm --prefix Project test
$env:COCOS_CREATOR = 'C:\CocosEditors\Creator\3.8.8\CocosCreator.exe'
npm --prefix Project run build
powershell -NoProfile -ExecutionPolicy Bypass -File .\start-online.ps1
```

打开 [本地游戏](http://127.0.0.1:9400/?devAccount=local1)，检查 [服务端健康状态](http://127.0.0.1:9500/api/v1/health)。也可在两个终端分别执行 `npm --prefix server run dev` 与 `npm --prefix Project run serve`。前端脚本修改后需要重新构建 H5。

## 测试与发布

- 服务端的 `npm --prefix server test` 会创建和删除临时测试库。仅在独立的本地测试实例运行，测试账号需有相应权限。旧联机用例需要在当前终端设置 `$env:STRICT_FIELD_ENTRY='false'`。不要把测试设置写进生产配置。协议与多人战斗回归使用 `npm --prefix server run test:v2`。
- 修改共享规则或数据后用 `python -X utf8 Project/tools/v2-rules.py --write` 更新规则指纹，再一起构建两端。请查阅 [联机协议与升级](server/deploy/RC2.md)、[部署与回退](server/deploy/V2.md) 和 [客户端工具](Project/README.md)。服务端发布脚本为 [package-v2.py](server/deploy/package-v2.py)。
- 仓库提供代码、SQL 迁移和示例配置。生产环境的数据库、玩家存档、待发奖励、域名证书、平台密钥及 JWT 密钥单独保管。换机前请确认这些内容能从独立备份或管理后台恢复。新建空库仅用于本地开发。

## 美术原件

[怪物攻击来源表](Project/art-source/monster-attacks.md) 按当前怪物 ID 链接视频或原始连续帧。[装备及历史动作目录](Project/art-source/preserved-20261118/素材目录.md) 保存批准稿、衣服和武器母版。地图、界面、特效的原件和制作记录在 `Project/art-source/`，补录的母图与早期动作片源见 `originals/supplement/index.json`。

保持 Creator 的 `.meta` 与对应资源成对提交。素材验证会读取原始文件，不能只提交 LFS 指针。构建产物、依赖、日志、录屏和临时对比图无需提交。
