"""Run only from the workspace root, against one local disposable MySQL and one new schema."""
import os, re, time, json, subprocess as sp, sys, shutil, datetime, statistics, traceback, hashlib
from pathlib import Path
scripts=Path(__file__).resolve().parent
o=Path(os.environ['QA_CAMPAIGN_DIR']).resolve()
root=Path.cwd().resolve()
log=o/'log'
assert o.is_relative_to(root/'outputs') and (o/'db0').is_dir() and o.drive=='E:'
log.mkdir(exist_ok=True)
name=sys.argv[1]
count,seconds,rate,pid=map(int,sys.argv[2:6])
pilot=sys.argv[6] if len(sys.argv)>6 else ''
islong=seconds>=86400
assert count>=70 and seconds>=120 and re.fullmatch('burn[a-z0-9]{1,18}',name)
assert o.is_relative_to(root/'outputs') and (root/'server/tests/load-v2.cjs').exists()
assert os.environ.get('NODE_ENV')=='test' and os.environ['DB_HOST']=='127.0.0.1' and os.environ['DB_PORT']=='33262' and not os.environ.get('LOAD_TEST_ORIGIN')
scene=name+'_0'
schema='v2_bench_'+scene
env=dict(os.environ,DB_NAME=schema,PORT='19684',QA_SEED='711')
flag=sp.CREATE_NO_WINDOW
task=dict(name=scene,scene='endurance',stages=str(count),seconds=seconds,rate=rate,events=1,period=60000)
config=o/(name+'.json')
with config.open('x',encoding='utf-8') as out:
    json.dump(dict(mysqlPid=pid,tasks=[task]),out)
report=o/(name+'.report.json')
metrics=log/(name+'.monitor.jsonl')
driver=log/(scene+'.jsonl')
stop=log/(scene+'.stop')
info=log/(name+'.run')
assert not (o/'db0'/schema).exists() and not stop.exists() and not report.exists()
dbexe=str(Path(os.environ['QA_MYSQL_BIN'])/'mysql.exe')
def utc():return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
def execute(cmd,cwd=root,e=env):
    p=sp.run(cmd,cwd=cwd,env=e,creationflags=flag,timeout=80,capture_output=True,encoding='utf-8',errors='replace')
    if p.returncode:raise RuntimeError(p.stderr[-1300:])
    return p.stdout.strip()
def sql(s):
    return execute([dbexe,'--no-defaults','--host=127.0.0.1','--port=33262','--user=root','-BN','-e',s])
def lines(f):
    if not f.exists():return []
    return [json.loads(x) for x in f.read_text(encoding='utf-8-sig').splitlines() if x.endswith('}')]
def verify(final=False):
    a=['node','--require','tsx/cjs','tests/verify-load.cjs',str(count)]
    if final:a+=['roundtrip']
    return json.loads(execute(a,root/'server',dict(env,LOAD_FIXTURE_CLOSED='yes' if final else 'no')).splitlines()[-1])
def counters():
    dbstat=dict((k,int(v)) for k,v in (r.split('\t') for r in sql("SHOW GLOBAL STATUS WHERE Variable_name IN ('Innodb_data_written','Innodb_os_log_written','Innodb_log_writes','Threads_connected','Uptime','Com_rollback')").splitlines()))
    ps="$m=Get-CimInstance Win32_Process -Filter 'ProcessId="+str(pid)+"'; if ($m.CommandLine -notlike '*--datadir="+o.as_posix()+"/db0 --port=33262*'){throw 'DB changed'}; $v=Get-CimInstance Win32_PerfRawData_PerfDisk_LogicalDisk -Filter \"Name='E:'\"; @($m.WriteTransferCount,$v.DiskWriteBytesPersec) | ConvertTo-Json -Compress"
    w,v=json.loads(execute(['pwsh','-NoProfile','-Command',ps]))
    def size(a):return sum(f.stat().st_size for f in a if f.is_file())
    return dict(**dbstat,at=utc(),free=shutil.disk_usage(o).free,dbTransfer=w,volumeWrites=v,binlog=size((o/'db0').glob('mysql-bin.[0-9]*')),data=size((o/'db0'/schema).glob('*')),log=size(log.glob(name+'*')))
def artifact_fingerprint():
    sha=hashlib.sha256()
    for base in [root/'server/src',root/'Project/assets/scripts/core']:
        for f in sorted(base.rglob('*.ts')):
            sha.update(str(f.relative_to(root)).encode());sha.update(f.read_bytes())
    for file in ['load-v2.cjs','loopback-link.cjs','verify-load.cjs']:sha.update((root/'server/tests'/file).read_bytes())
    return sha.hexdigest()
def diff(end,begin):
    return {k:end[k]-begin[k] for k in ['binlog','Innodb_data_written','Innodb_os_log_written','dbTransfer','volumeWrites','data','log','Uptime']}
def projection(w,t):
    factor=86400/max(1,t)
    return {'space':int((w['binlog']+w['data']+w['log'])*factor*1.4),'dbWrite':int(w['dbTransfer']*factor)}
def main(r):
    if not re.fullmatch(r'[A-Za-z0-9_:/.-]+',o.as_posix()):raise ValueError('Use a dedicated simple path')
    counters()
    assert sql("SELECT @@port,@@log_bin,@@sync_binlog,@@innodb_flush_log_at_trx_commit")=='33262\t1\t1\t1'
    start=counters()
    r['before']=start
    r['fingerprint']=artifact_fingerprint()
    if islong:
        assert re.fullmatch('burn[a-z0-9]+',pilot)
        prior=json.loads((o/(pilot+'.report.json')).read_text('utf-8'))
        assert prior['ok'] and prior['task']['stages']==task['stages'] and prior['task']['rate']==rate and prior['fingerprint']==r['fingerprint']
        r['estimated24h']=prior['estimated24h']
        print('24h disk preflight',r['estimated24h'],start['free'],flush=True)
    assert start['free']>16*1024**3+r.get('estimated24h',{}).get('space',0)
    if islong:
        import ctypes
        # Process-scoped execution request. No changes to the user's power plan or display timer.
        r['systemAwake']=bool(ctypes.windll.kernel32.SetThreadExecutionState(0x80000001))
    launch=time.monotonic()
    with info.open('xb') as stream:
        p=sp.Popen(['pwsh','-NoProfile','-File',str(scripts/'limit.ps1'),str(config)],env=env,creationflags=flag,stdout=stream,stderr=sp.STDOUT)
        last=launch
        check=60
        lastDbRevision=0
        try:
            while p.poll() is None:
                try:p.wait(timeout=30)
                except sp.TimeoutExpired:pass
                if p.poll() is not None:break
                now=time.monotonic()
                if now-last>105:raise RuntimeError('Non-continuous sample')
                last=now
                elapsed=int(now-launch)
                if elapsed>seconds+180:raise RuntimeError('Driver timeout')
                c=counters()
                if c['free']<16*1024**3 or c['Uptime']<start['Uptime']:raise RuntimeError('Disk reserve or MySQL restart')
                if c['log']>96*1024**2:raise RuntimeError('Excessive application log volume')
                if not driver.exists() or (elapsed>180 and time.time()-driver.stat().st_mtime>150):raise RuntimeError('No driver heartbeat')
                if islong and elapsed>145:
                    recent=lines(log/(scene+'-cpu.jsonl'))
                    if len(recent)>=5 and min(x['pct'] for x in recent[-5:])>94:
                        raise RuntimeError('Sustained processor saturation')
                    if len(recent)>100 and min(x['nodeMiB'] for x in recent[-8:])>max(1024,2.4*statistics.median(x['nodeMiB'] for x in recent[10:30])):
                        raise RuntimeError('Sustained working set increase')
                if elapsed>=check and elapsed<seconds:
                    c['check']=verify()
                    if c['check']['dbRevisions']<lastDbRevision:raise RuntimeError('Committed revision decreased')
                    lastDbRevision=c['check']['dbRevisions']
                    check+=900
                if islong and elapsed>=600:
                    forecast=projection(diff(c,start),elapsed)
                    if c['free']<16*1024**3+int(forecast['space']*max(0,1-elapsed/seconds)):raise RuntimeError('Unsafe projected disk use')
                chunk=elapsed//21600
                current=metrics if chunk==0 else log/(name+'.monitor.'+str(chunk)+'.jsonl')
                with current.open('a',encoding='utf-8') as out:print(json.dumps(c),file=out)
                if elapsed//600!=(elapsed-30)//600:print(c['at'],elapsed,'s',round(c['free']/1024**3,2),'GiB free',flush=True)
        except BaseException:
            stop.write_text('QA supervisor stop',encoding='utf-8')
            p.wait(timeout=120)
            raise
    r['after']=counters()
    r['writes']=diff(r['after'],start)
    data=lines(driver)
    if p.returncode or not data:raise RuntimeError('Failed QA driver. See '+str(info))
    f=r['final']=data[-1]
    if f.get('dt',0)<seconds or any(f[k] for k in ['errors','disconnects','actionErrors','failedTicks']) or f['entered']!=count:raise RuntimeError('Incomplete continuous sample')
    rows=data[:-1]
    r['minutes']=len(rows)
    if len(rows)<int(seconds/62)-1 or not all(row['acting']>=count*.68 for row in rows):raise RuntimeError('Activity loss or sampling gap')
    r['estimated24h']=projection(r['writes'],f['dt'])
    cpu=lines(log/(scene+'-cpu.jsonl'))
    cpu=[s for s in cpu if s['t']>=30] or cpu
    def stats(xs):
        xs=sorted(xs)
        return {'min':xs[0],'mean':round(statistics.mean(xs),2),'p95':xs[int((len(xs)-1)*.95)],'max':xs[-1]}
    r['minuteStats']={k:stats([x['sample'][k] for x in rows]) for k in ['rssMiB','hz','p95Ms','wireBps']}
    r['minutesMeasured']={k:stats([x['minute'][k] for x in rows]) for k in ['maxBacklog','wireBps','p95Ms','minHz']}
    r['activity']=stats([x['acting'] for x in rows])
    r['cpu']=stats([x['pct'] for x in cpu])
    r['mysqlMiB']=stats([x['mysqlMiB'] for x in cpu])
    r['roundtrip']=verify(True)
    receipts=r['roundtrip']['receipts']
    if receipts['actions']!=f['confirmed'] or receipts['kills']<f['rewards']:
        raise RuntimeError('Reconcile command and reward receipts against final counters')
    if f['maxBacklog']>2000:
        r['networkWarning']='At least one burst took over two seconds'
        if not islong:raise RuntimeError('Link backlog reached two seconds')
    if islong:
        hourly=[statistics.median([x['sample']['rssMiB'] for x in rows[a:a+60]]) for a in range(0,len(rows)-50,60)]
        r['hourlyRss']=hourly
        if hourly[-1]>hourly[1]*1.5 and hourly[-1]-hourly[1]>180:raise RuntimeError('Investigate RSS trend')
        if any(f[k]<2 for k in ['rejoins','returns','travelled','confirmed','rewards','hits']):raise RuntimeError('Not all activities ran')
    if artifact_fingerprint()!=r['fingerprint']:raise RuntimeError('Running source changed')
    r['ok']=True
r=dict(task=task,started=utc(),ok=False)
try:main(r)
except BaseException as e:r['failure']=str(e);traceback.print_exc()
finally:
    r['ended']=utc()
    if islong and r.get('systemAwake'):
        import ctypes
        ctypes.windll.kernel32.SetThreadExecutionState(0x80000000)
    report.write_text(json.dumps(r,ensure_ascii=False,indent=2),encoding='utf-8')
    if islong:
        sp.run([sys.executable,'-X','utf8',str(scripts/'soak-report.py'),str(report)],creationflags=flag,timeout=150,check=True)
    print(report,r['ok'],flush=True)
sys.exit(0 if r['ok'] else 1)
