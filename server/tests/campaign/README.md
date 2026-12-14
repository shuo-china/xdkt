# Windows 隔离压测

该目录记录 RC2 测试机使用的两核亲和性和用户态下行限速流程。执行环境为 PowerShell 7、Python 3.11、Node.js、两端开发依赖和单独的 MySQL 5.7 实例。目录需放在 E 盘并使用简单英文路径，游戏和数据库使用逻辑处理器 4 与 6，压测进程使用 8 至 15。在拓扑不同的机器上修改两组掩码并核对日志。`load-v2.cjs` 的角色补给和战斗面板改动仅在该脚本创建的本地测试进程生效。

1. 从源码根目录执行。设置 `QA_CAMPAIGN_DIR` 为工程下 outputs 的独立子目录，`QA_MYSQL_BIN` 为测试版 mysql.exe 所在目录。单独初始化该目录内的 db0。测试实例只能绑定 127.0.0.1，使用隔离账号环境，禁止与正式实例或系统数据库共用。脚本使用独立实例本机 root，MySQL 客户端带 --no-defaults，凭据不要写入源码和命令行。
2. 启动专用测试实例时连续指定 `--datadir=E:/.../db0 --port=33262 --bind-address=127.0.0.1`。将 ... 替换成真实测试路径。另需 `--log-bin=mysql-bin --server-id=220 --binlog-format=ROW --binlog-row-image=FULL --sync-binlog=1 --innodb-flush-log-at-trx-commit=1 --max-connections=140`。记录进程号，确认没有其他业务使用该实例。
3. 为当前 PowerShell 设置测试环境。取值 `NODE_ENV=test`、`DB_HOST=127.0.0.1`、`DB_PORT=33262`、`DB_USER=root`、专用 `DB_PASSWORD`、`HOST=127.0.0.1`、`ALLOW_MOCK_TAP_AUTH=true` 和独立 `JWT_SECRET`。保持 `LOAD_TEST_ORIGIN` 未设置。只有创建测试数据时才使用模拟登录。
4. 用同一份源码和同一个进程号先预演。以下示例中 `$mysqlPid` 必须是上一步核对的专用进程。每个任务使用新的 burn 开头的名字。运行时本地 19684 端口需要空闲。短测结束后检查报告的可用空间、写入量、活动数、延迟及交易核验结果。

```powershell
python -X utf8 server/tests/campaign/soak.py burntrial 300 195 2 $mysqlPid
python -X utf8 server/tests/campaign/soak.py burnday 300 86400 2 $mysqlPid burntrial
```

预演输出必须为 ok，人数、限速和源码摘要必须相同。长测要求预留 16 GiB，再扣除按预演估算并乘 1.4 的预计文件增长。监控脚本仅在自身进程存活时请求系统保持唤醒，不修改全局网络或电源方案。预演与长测将临时调整指定测试实例的 CPU 亲和性，结束时恢复。

程序输出每分钟聚合、半分钟资源采样、每 15 分钟角色核验和单独的失败现场。监控文件每六小时轮换。发现完整性异常、持续过载、磁盘风险或连接错误时停止，排查后使用新名字从头计时。手动安全中止只在本轮日志目录创建 `burnday_0.stop`。退出后保留测试目录，核对进程参数后只关闭该隔离实例。

完成后在 QA_CAMPAIGN_DIR 查看 `burnday.report.json` 与 `burnday.report.md`。长测关闭服务端后会在本次新建的临时库上恢复并再次升级。切勿将其指定到已有角色库。
