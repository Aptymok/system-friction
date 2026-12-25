#!/usr/bin/env python3
"""Real compiler PTE exploratory pilot; never labels empirical confirmation."""
import argparse, datetime as dt, hashlib, json, os, pathlib, random, resource, shutil, subprocess, tempfile, time
P = pathlib.Path
def now(): return dt.datetime.now(dt.timezone.utc).isoformat()
def sha(p): return hashlib.sha256(P(p).read_bytes()).hexdigest()
def read(p):
    try: return P(p).read_text().strip()
    except (OSError, PermissionError): return None
def io():
    raw=read('/proc/self/io')
    return {k:int(v) for k,v in (s.split(': ') for s in raw.splitlines())} if raw else {}
def sensors():
    temps={str(p):read(p) for p in P('/sys/class/thermal').glob('thermal_zone*/temp')}
    freq={str(p):read(p) for p in P('/sys/devices/system/cpu').glob('cpu*/cpufreq/scaling_cur_freq')}
    energy={str(p):read(p) for p in P('/sys/class/powercap').glob('**/energy_uj')}
    return dict(temperature_millidegC={k:v for k,v in temps.items() if v is not None} or None, frequency_kHz={k:v for k,v in freq.items() if v is not None} or None, energy_counters_uJ={k:v for k,v in energy.items() if v is not None} or None,loadavg=os.getloadavg(),page_cache_residency=None)
def manifest(root):
    return {str(p.relative_to(root)):dict(sha256=sha(p),size=p.stat().st_size,age_ns=time.time_ns()-p.stat().st_mtime_ns) for p in sorted(root.glob('*')) if p.is_file()}
def write_src(root, stage):
    for j in range(16):
        n=stage if j<4 else 0
        body=f'int f{j}(int x){{\n'
        for i in range(350): body+=f'x=(x*{i*2+1+j*2}u+{i+j+n}u) & 65535u;\n'
        body+='return x;}\n'
        p=root/f'u{j}.c'
        if not p.exists() or p.read_text()!=body: p.write_text(body)
    f=root/'main.c'
    if not f.exists(): f.write_text(''.join(f'int f{j}(int);\n' for j in range(16))+'int main(void){return ('+'+'.join(f'f{j}({j})' for j in range(16))+')&127;}\n')
def measure(root):
    before=io(); sensor_before=sensors(); observed=now(); start=time.monotonic_ns()
    pid=os.fork()
    if pid==0:
        os.chdir(root)
        fd=os.open('build.log',os.O_WRONLY|os.O_CREAT|os.O_TRUNC,0o600)
        os.dup2(fd,1);os.dup2(fd,2);os.close(fd)
        os.execvp('make',['make','-j1','app'])
    _,status,ru=os.wait4(pid,0)
    elapsed=(time.monotonic_ns()-start)/1e9
    after=io(); sensor_after=sensors()
    return dict(observedAt=observed,availableAt=now(),exit_code=os.waitstatus_to_exitcode(status),cpu_seconds=ru.ru_utime+ru.ru_stime,wall_seconds=elapsed,max_rss_kib=ru.ru_maxrss,os_read_bytes=after.get('read_bytes',0)-before.get('read_bytes',0) if 'read_bytes' in before and 'read_bytes' in after else None,os_write_bytes=after.get('write_bytes',0)-before.get('write_bytes',0) if 'write_bytes' in before and 'write_bytes' in after else None,block_input_ops=ru.ru_inblock,block_output_ops=ru.ru_oublock,sensors_before=sensor_before,sensors_after=sensor_after,energy_J=None,energy_limitation="raw energy counters retained if readable; no validated wrap/domain calibration; no joule estimate",io_limitation="Linux /proc/self/io includes waited children and harness overhead; physical storage bytes may be zero due to cache, not missing.")
def run_route(root, route):
    root.mkdir()
    (root/'Makefile').write_text('CC := gcc\nCFLAGS := -O2 -g0 -frandom-seed=sft-pte\nOBJ := '+ ' '.join(f'u{j}.o' for j in range(16)) +' main.o\napp: $(OBJ)\n\t$(CC) -Wl,--build-id=none -o $@ $(OBJ)\n')
    history=[]
    if route=='incremental':
        for stage in [1,2,3]:
            write_src(root,stage); start=now(); prior=measure(root)
            history.append(dict(stage=stage,start=start,result=prior,artifact_hash=sha(root/'app') if prior['exit_code']==0 else None,source_hashes={p.name:sha(p) for p in root.glob('*.c')},invalidated_sources=4 if stage>1 else 17))
            if prior['exit_code']!=0: return dict(route=route,history=history,error='INTERMEDIATE_BUILD_FAILED')
    write_src(root,0)
    snapshot=manifest(root)
    result=measure(root)
    artifact=root/'app'
    return dict(route=route,history=history,prebuild=snapshot,observations=result,artifact_sha256=sha(artifact) if artifact.exists() and result['exit_code']==0 else None,build_log=(root/'build.log').read_text(errors='replace') if (root/'build.log').exists() else None)
def main():
    ap=argparse.ArgumentParser(); ap.add_argument('--output',required=True); ap.add_argument('--pairs',type=int,default=6); args=ap.parse_args()
    if not 1<=args.pairs<=6: ap.error('exploratory only: 1–6 pairs; no confirmatory execution')
    for cmd in ['gcc','make']:
        if not shutil.which(cmd): raise SystemExit(f'Unavailable: {cmd}')
    spec=P(__file__).with_name('pte-g1.json')
    rng=random.Random(943120); pairs=[]
    out=P(args.output)
    if out.exists(): raise SystemExit('Refusing to overwrite evidence')
    out.parent.mkdir(parents=True,exist_ok=True)
    receipt=dict(protocol_sha256=sha(spec),runner_sha256=sha(__file__),status='EXPLORATORY_NOT_CONFIRMATORY',startedAt=now(),toolchain=subprocess.check_output(['gcc','--version'],text=True),make=subprocess.check_output(['make','--version'],text=True),host=os.uname()._asdict() if hasattr(os.uname(),'_asdict') else list(os.uname()),pair_count=args.pairs,limitations=['No independently timestamped preregistration','No measured page cache residency','No thermal isolation guaranteed','No H1/H2 verdict or model fitting on pilot','Synthetic workload, real compilation and OS observations'])
    with tempfile.TemporaryDirectory(prefix='sfi-pte-') as tmp:
        for i in range(args.pairs):
            order=['cold','incremental'];rng.shuffle(order)
            pair={'pair':i+1,'order':order,'routes':[run_route(P(tmp)/f'{i}-{r}',r) for r in order]}
            a,b=pair['routes']; pair['matched_endpoint']=bool(a.get('artifact_sha256') and a['artifact_sha256']==b.get('artifact_sha256'))
            pairs.append(pair)
            interim={**receipt,'pairs':pairs,'completedAt':None}
            temp=out.with_suffix('.tmp');temp.write_text(json.dumps(interim,indent=2));temp.replace(out)
    receipt.update(pairs=pairs,completedAt=now())
    temp=out.with_suffix('.tmp');temp.write_text(json.dumps(receipt,indent=2));temp.replace(out)
    print(json.dumps(dict(pairs=len(pairs),matched=sum(p['matched_endpoint'] for p in pairs),status=receipt['status'],sha256=sha(out))))
if __name__=='__main__': main()
