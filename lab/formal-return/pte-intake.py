#!/usr/bin/env python3
"""Fail-closed admission of an actual PTE exploratory receipt. Never fits or certifies H1/H2."""
import argparse, datetime as dt, hashlib, json, math, pathlib
P=pathlib.Path
def sha(p): return hashlib.sha256(P(p).read_bytes()).hexdigest()
def timestamp(s):
    try:
        d=dt.datetime.fromisoformat(s)
        return d if d.tzinfo else None
    except (ValueError,TypeError): return None
def digest(s): return isinstance(s,str) and len(s)==64 and all(c in '0123456789abcdef' for c in s)
def chronology(o, lo, hi):
    a,b=timestamp(o.get('observedAt')),timestamp(o.get('availableAt'))
    return a is not None and b is not None and lo<=a<=b<=hi
def check(data,protocol,runner):
    errors=[]; blockers=[]; details=[]; cache={'cold':set(),'incremental':set()}
    if data.get('protocol_sha256')!=sha(protocol): errors.append('PROTOCOL_DIGEST_MISMATCH')
    if data.get('runner_sha256')!=sha(runner): errors.append('RUNNER_DIGEST_MISMATCH')
    lo,hi=timestamp(data.get('startedAt')),timestamp(data.get('completedAt'))
    if lo is None or hi is None or lo>hi: errors.append('RECEIPT_TIME_INVALID')
    rows=data.get('pairs')
    if not isinstance(rows,list) or not rows or len(rows)!=data.get('pair_count'): errors.append('PAIR_COUNT_INVALID'); rows=[]
    last=lo
    for i,pair in enumerate(rows,1):
        if not isinstance(pair,dict) or pair.get('pair')!=i: errors.append(f'PAIR_{i}_INDEX_INVALID'); continue
        routes=pair.get('routes')
        if not isinstance(routes,list) or len(routes)!=2 or not all(isinstance(x,dict) for x in routes): errors.append(f'PAIR_{i}_ROUTES_INVALID'); continue
        order=[r.get('route') for r in routes]
        if sorted(order)!=['cold','incremental'] or order!=pair.get('order'): errors.append(f'PAIR_{i}_ORDER_INVALID'); continue
        ds=[r.get('artifact_sha256') for r in routes]
        same=all(digest(x) for x in ds) and ds[0]==ds[1]
        if not same or pair.get('matched_endpoint') is not True: errors.append(f'PAIR_{i}_ENDPOINT_INVALID')
        for r in routes:
            kind=r['route']; obs=r.get('observations'); hist=r.get('history'); pre=r.get('prebuild')
            if not isinstance(obs,dict) or not isinstance(hist,list) or not isinstance(pre,dict): errors.append(f'PAIR_{i}_{kind}_RECORD_INCOMPLETE'); continue
            if len(hist)!=(3 if kind=='incremental' else 0): errors.append(f'PAIR_{i}_{kind}_HISTORY_COUNT_INVALID')
            for item in hist:
                o=item.get('result',{}) if isinstance(item,dict) else {}
                if not isinstance(o,dict) or not lo or not hi or not last or not chronology(o,last,hi): errors.append(f'PAIR_{i}_{kind}_HISTORY_CHRONOLOGY_INVALID'); continue
                last=timestamp(o.get('availableAt'))
                if o.get('exit_code')!=0 or not digest(item.get('artifact_hash')): errors.append(f'PAIR_{i}_{kind}_HISTORY_BUILD_INVALID')
            if not lo or not hi or not last or not chronology(obs,last,hi): errors.append(f'PAIR_{i}_{kind}_FINAL_CHRONOLOGY_INVALID')
            else: last=timestamp(obs.get('availableAt'))
            for key in ['cpu_seconds','wall_seconds','max_rss_kib','os_read_bytes','os_write_bytes']:
                v=obs.get(key)
                if not isinstance(v,(int,float)) or isinstance(v,bool) or not math.isfinite(v) or v<0: errors.append(f'PAIR_{i}_{kind}_{key}_INVALID')
            if obs.get('exit_code')!=0: errors.append(f'PAIR_{i}_{kind}_BUILD_FAILED')
            if not all(isinstance(v,dict) and digest(v.get('sha256')) for v in pre.values()): errors.append(f'PAIR_{i}_{kind}_PREBUILD_HASH_INVALID')
            count=sum(name.endswith('.o') for name in pre)
            cache[kind].add(count)
            missing=[]
            for sensor in ['temperature_millidegC','frequency_kHz','page_cache_residency']:
                for t in ['sensors_before','sensors_after']:
                    if not isinstance(obs.get(t),dict) or obs[t].get(sensor) is None: missing.append(t+'.'+sensor)
            if missing: blockers.append('UNMEASURED_PRESENT_STATE')
            details.append(dict(pair=i,route=kind,cached_object_count=count,missing_controls=missing,artifact_digest=r.get('artifact_sha256')))
    common=bool(cache['cold'] & cache['incremental'])
    if not common: blockers.append('NO_COMMON_SUPPORT_ON_OBJECT_COUNT')
    else: blockers.append('FULL_PRESENT_STATE_COMMON_SUPPORT_UNVERIFIED')
    # Local timestamps and identifiers do not authenticate an independent ledger or external reviewer.
    blockers.extend(['INDEPENDENT_PREREGISTRATION_NOT_VERIFIED','INDEPENDENT_REVIEW_NOT_VERIFIED','G1_NOT_APPROVED','CONFIRMATORY_ESTIMATOR_NOT_IMPLEMENTED'])
    if data.get('status')!='EXPLORATORY_NOT_CONFIRMATORY': errors.append('UNSUPPORTED_RECEIPT_CLASS')
    return dict(status='ABSTAIN',receipt_integrity='FAILED' if errors else 'LOCAL_CONTENT_AND_CHRONOLOGY_CHECKS_PASSED',errors=errors,blockers=sorted(set(blockers)),common_support_on_object_count=common,cache_counts={k:sorted(v) for k,v in cache.items()},details=details,receipt_startedAt=data.get('startedAt'),receipt_completedAt=data.get('completedAt'),clock_status='DECLARED_LOCAL_NOT_EXTERNALLY_ATTESTED',scope='Observed pilot receipt validation only; no empirical H1/H2 decision or fitting.')
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--receipt',required=True);ap.add_argument('--protocol',required=True);ap.add_argument('--runner',required=True);ap.add_argument('--output',required=True);a=ap.parse_args()
    out=P(a.output)
    if out.exists(): raise SystemExit('Refusing to overwrite intake result')
    try:
        data=json.loads(P(a.receipt).read_text())
        if not isinstance(data,dict): raise ValueError('Receipt is not an object')
        r=check(data,a.protocol,a.runner)
    except (OSError,ValueError,TypeError,KeyError,AttributeError) as exc:
        r=dict(status='ABSTAIN',receipt_integrity='FAILED',errors=['MALFORMED_RECEIPT'],detail=str(exc),blockers=['NO_VALIDATED_INPUT'])
    r.update(checkedAt=dt.datetime.now(dt.timezone.utc).isoformat(),receipt_sha256=sha(a.receipt) if P(a.receipt).is_file() else None,checker_sha256=sha(__file__))
    out.write_text(json.dumps(r,indent=2))
    print(json.dumps({k:r[k] for k in ['status','receipt_integrity','errors','blockers']}))
    raise SystemExit(2 if r['receipt_integrity']=='FAILED' else 0)
if __name__=='__main__': main()
