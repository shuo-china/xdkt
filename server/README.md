> 新电脑先按 [换机与本地联机步骤](../README.md) 配置。当前版本参考 [模块、协议与维护说明](deploy/RC2.md) 和 [V2 部署、迁移和回退](deploy/V2.md)。下文的旧版业务配置仅用于 1.0.7 对照。

# 小刀开天 Node.js 联机服务端 (`xdkt-game-server`)

本工程为《小刀开天》联机版后端服务，基于 **Fastify + WebSocket (`ws`) + MySQL (`mysql2`) + TypeScript** 构建，与客户端 [Project](../Project) 共享核心数值与存档校验逻辑。

## 一、快速启动

1. 确保本机 MySQL (`127.0.0.1:3306`, 库 `xdkt`) 已运行。
2. 安装依赖并初始化 `game_*` 数据表：
   ```powershell
   cd server
   npm ci
   npm run migrate
   ```
3. 启动服务端（默认端口 `9500`，同时提供 HTTP API 与 `/ws` WebSocket）：
   ```powershell
   # 开发热重载模式
   npm run dev

   # 正式启动
   npm run start
   ```
   也可直接在根目录运行 `powershell -ExecutionPolicy Bypass -File .\start-online.ps1` 一键同启后端（`9500`）与 H5 网关（`9400`）。

击杀奖励在确认怪物死亡前写入 `server/data/pending-rewards/`。服务重启时及运行中每 5 秒重试未完成记录。部署时请保留该目录，容器部署可用 `MONSTER_REWARD_DIR` 指向可持久化的可写卷。角色奖励与防重发凭据由同一 MySQL 事务提交，正常完成后会自动清理对应记录。

## 二、多端登录配置 (`.env`)

- **TapTap H5 / 小游戏容器 (`taptap_mini`)**：
  - 在 [TapTap 开发者中心](https://developer.taptap.cn) 开启「TapTap 登录」并获取小游戏凭证后，填入 `.env`：
    ```ini
    TAP_MINIAPP_ID=你的MiniApp_ID
    TAP_MINIAPP_SECRET=你的MiniApp_Secret
    TAP_CLIENT_ID=你的TDS_Client_ID
    TAP_SERVER_SECRET=你的TDS_Server_Secret
    ALLOW_MOCK_TAP_AUTH=false
    ```
  - 游戏在 TapTap 容器内调用 `tap.login()` **全程无弹窗静默登录**；玩家可在「设置 -> 存档管理」中按需点击「同步 TapTap 昵称」。
- **微信小游戏**（`wechat_mini`）使用 `wx.login` 获取一次性 code，再通过 `POST /api/v1/auth/login` 登录。部署进程设置 `WECHAT_MINI_APPID=wx3dd63318911f5012`、`WECHAT_MINI_SECRET` 并重启服务。AppSecret 只放服务端。服务端向微信换取 OpenID，沿用游戏令牌、角色和存档表。
- **微信构建与域名** 使用 Cocos Creator 3.8.8 对 `Project/build-config.wechatgame.json` 执行构建（CLI 参数为 `--build configPath=<该文件的绝对路径>`），在微信开发者工具导入 `Project/build/wechatgame`。在小游戏后台设置 request 和 downloadFile 合法域名为 `https://english.kylinsit.com`，socket 合法域名为 `wss://english.kylinsit.com`。将构建生成的 `remote/` 发布到静态资源服务器的 `/wechatgame/remote/`，代码包由开发者工具上传。
- **抖音小游戏**（`douyin_mini`）使用 `tt.login` 和抖音小游戏 code2Session，通过同一个游戏登录接口建立会话。启用时在服务端配置 `DOUYIN_MINI_APPID`、`DOUYIN_MINI_SECRET`，并在抖音后台登记合法域名。两个平台各自识别玩家。若产品需要微信和抖音共享同一角色，需要增加账号绑定。
- 本地运行 `node --require tsx/cjs tests/mini-game-login.test.cjs` 可验证客户端登录、游戏接口和 MySQL 角色恢复。该用例模拟两个上游平台，在本机 MySQL 建立并清理独立测试库。
- **本地开发调试 (`dev`)**：开发环境下支持 `http://127.0.0.1:9400/?devAccount=player1` 免密登录（`NODE_ENV=production` 时自动关闭）。

## 三、数据库表说明（`xdkt` 库）

所有新增游戏表均带 `game_` 前缀，不触碰既有后台表，统一采用无符号自增 `id` 与 **10 位秒级时间戳** `create_time`、`update_time`：

| 表名 | 用途 |
| :--- | :--- |
| `game_user` | 玩家主表（`id` 从 `100001` 起，`status=0` 可封禁玩家，`active_session_id` 控制单设备互踢） |
| `game_user_auth` | 多端平台 `openid` / `unionid` 绑定关系表 |
| `game_role` | 玩家角色与实时存档主表（同步提取 `level`、`vip`、`gold`、`yuanbao`、`weapon_id`、`outfit_id`、`map_id`、`pos_x`、`pos_y` 结构化字段及 `save_revision` 乐观锁） |
| `game_role_save_history` | 角色关键节点（创角、升级、VIP提升、10分钟周期）存档快照表，每角色保留最近 20 份供回档审计 |
| `game_version` | 分端版本控制与停服维护表 |

## 四、客户端版本更新与旧版拦截操作指南

在后台或数据库修改 `xdkt.game_version` 表（服务端每 5 秒自动热加载，无需重启 Node 进程）：

1. **普通灰更 / 软提示（不踢在线玩家，仅提示有新版）**：
   - 保持 `min_version` 不变（如 `1.0.0`），仅将 `latest_version` 调高（如 `1.0.1`）。
   - 旧版客户端仍可正常登录存档，进游戏时收到轻提示；刷新或下次重进即自动加载新包。
2. **强制热更新（改了数值/掉率/协议，禁止旧版继续运行）**：
   - 将 `latest_version` 与 `min_version` 一并调高（如均设为 `1.1.0`），同时递增前端 [OnlineConfig.ts](../Project/assets/scripts/OnlineConfig.ts) 的 `CLIENT_VERSION` 并重新执行 `npm run build`。
   - 所有低于 `min_version` 的在线玩家会在 5 秒内收到 WebSocket `system.force_update` 弹窗并暂停战斗，点击「立即更新」即绕过缓存加载新版；未更新的旧端登录与存档接口均会被 HTTP `426` 拦截。
3. **停服维护**：
   - 将 `platform = 'all'` 行的 `maintenance_status` 设为 `1`，全服在线玩家即刻安全断线并展示 `maintenance_msg`。
