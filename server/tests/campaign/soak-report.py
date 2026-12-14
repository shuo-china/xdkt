from pathlib import Path
import json,sys,datetime
report=Path(sys.argv[1])
o=report.parent
r=json.loads(report.read_text(encoding='utf-8'))
t=r['task']
n=t['stages']
s=['# 《小刀开天》RC2 连续运行记录','']
local=lambda a:datetime.datetime.fromisoformat(a).astimezone().strftime('%Y-%m-%d %H:%M:%S')
s+=[f"本地时间 {local(r['started'])} 至 {local(r['ended'])}。测试目标 {n} 名模拟角色，下行聚合限速 {t['rate']} Mbps，时长 {t['seconds']} 秒。"]
if not r['ok']:
    s+=['','本次未通过，连续运行时间需重新计算。','',r.get('failure','未知原因')]
else:
    f=r['final']
    b=r['before']
    a=r['after']
    c=r['roundtrip']
    receipts=c['receipts']
    s+=['',f"已完成 {f['dt']:.2f} 秒连续采样，获得 {r['minutes']} 个整分钟观测。主动操作人数统计最近 2.5 秒移动或发起战斗的角色，主城会保留站立玩家。", '', 
    '统计项目 | 最低 | 平均 | P95 | 最高','---|---:|---:|---:|---:']
    def add(title,x):
        s.append(title+' | '+' | '.join(str(x[k]) for k in ['min','mean','p95','max']))
    add('活跃人数',r['activity'])
    add('两个逻辑处理器上 Node 与 MySQL 合计占用 %',r['cpu'])
    add('MySQL 工作集 MiB',r['mysqlMiB'])
    add('服务端常驻内存 MiB',r['minuteStats']['rssMiB'])
    for k,title in [('minHz','每分钟最低模拟 Hz'),('wireBps','每分钟平均估算出口 bit/s'),('maxBacklog','每分钟最大积压 ms'),('p95Ms','每分钟采样的事件循环 P95 的第 95 百分位 ms')]:
        add(title,r['minutesMeasured'][k])
    s+=['',f"全程请求压测经独立进程。下行 WebSocket 平均 {f['wsPacketsSec']} 包/秒，估算出口 {f['meanBitsSec']/1e6:.3f} Mbps，最大积压 {f['maxBacklog']} ms。",
    '',f"移动输入 {f['inputs']} 次，尝试攻击 {f['attempts']} 次，命中记录 {f['hits']} 条，阵亡 {f['deaths']} 次，原地复活 {f['revives']} 次，回城 {f['returns']} 次，进图 {f['travelled']} 次，重入场景快照 {f['rejoins']} 次。",
    '',f"意外断开 {f['disconnects']} 次，帧或业务错误 {f['errors']} 次，指令错误 {f['actionErrors']} 次，模拟失败 {f['failedTicks']} 次。确认经济指令 {f['confirmed']} 次，数据库对应指令凭据 {receipts['actions']} 条，击杀凭据 {receipts['kills']} 条。",
    '',f"所有 {c['n']} 个角色通过离线核验、反向转换、再升级与重复升级。角色 SHA-256 为 `{c['sha256']}`。".replace('\\',''),
    '', '写入统计 | MiB','---|---:']
    for k,title in [('binlog','Binlog 增量'),('Innodb_os_log_written','InnoDB 重做日志'),('Innodb_data_written','InnoDB 写入计数'),('dbTransfer','MySQL 进程写入计数'),('volumeWrites','E 盘全卷写入计数'),('data','测试库文件增长'),('log','测试应用与采样日志增长')]:
        s.append(title+' | '+str(round(r['writes'][k]/1048576,3)))
    s+=['',f"可用空间从 {b['free']/2**30:.2f} GiB 到 {a['free']/2**30:.2f} GiB。各类写入有交叉，不能相加。系统全卷计数也包含其他进程。", '',
    '每小时 Node 常驻内存中位数，单位 MiB','', '，'.join(map(str,r.get('hourlyRss',[]))), '',
    '该结果来自本地两核亲和性、独立 MySQL、合成角色和用户态 TCP 下行代理。CPU 分配与内存余量不同于目标主机。公网 IIS/WSS、终端无线链路、真实玩家行为和真机帧耗仍须单独验收。']
    if r.get('networkWarning'):s+=['','至少一次突发积压超过 2 秒，需结合分钟分布判断对操作的影响。']
report.with_suffix('.md').write_text('\n'.join(s)+'\n',encoding='utf-8')
