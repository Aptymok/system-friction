import json, pathlib, urllib.request, hashlib, datetime, concurrent.futures, collections, math
p=pathlib.Path(__file__).parent
archive=json.loads((p/'archive_unchanged.json').read_bytes())
rows={r['day']:r for r in archive['rows']}
allowed={'NYC311':'data.cityofnewyork.us','FDNY':'data.cityofnewyork.us','MTA_CBD_CRZ':'data.ny.gov'}
from urllib.parse import urlparse

def fetch(s):
    source=s['source']; u=s['queryUrl']; assert urlparse(u).scheme=='https' and urlparse(u).hostname==allowed[source]
    t0=datetime.datetime.now(datetime.timezone.utc).isoformat()
    with urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'SFI research reproducibility capture'}),timeout=35) as r:
        b=r.read();status=r.status;last_modified=r.headers.get('Last-Modified')
    t1=datetime.datetime.now(datetime.timezone.utc).isoformat(); a=json.loads(b); assert isinstance(a,list)
    fn=f'{source}_20261226.json'; (p/fn).write_bytes(b)
    return source,a,{'url':u,'sha256':hashlib.sha256(b).hexdigest(),'bytes':len(b),'httpStatus':status,'retrievalStartedAt':t0,'retrievalFinishedAt':t1,'lastModifiedHeader':last_modified,'rowCount':len(a),'file':fn}
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
    fs={ex.submit(fetch,s):s['source'] for s in archive['sourceReads']}; captures={}; datasets={}; failures={}
    for f,source in fs.items():
        try: source,ds,meta=f.result(); captures[source]=meta;datasets[source]=ds;print(source,meta['rowCount'],meta['sha256'])
        except Exception as e: failures[source]=str(e);print(source,'FAILED',e)
revised={d:{} for d in rows}; duplicate=[]; outside=[]
for source,ds in datasets.items():
    for r in ds:
        if source=='MTA_CBD_CRZ': day=r['date'][:10]; key={'CBD Entries':'cbdEntries','CRZ Entries':'crzEntries'}[r['mode']]; val=int(r['count'])
        else: day=r['day'][:10]; key={'NYC311':'service311','FDNY':'fdnyCount'}[source];val=int(r['n'])
        if day not in revised:outside.append([source,day]);continue
        if key in revised[day]:duplicate.append([source,day,key]);continue
        revised[day][key]=val
summary={}
for key in ('service311','fdnyCount','cbdEntries','crzEntries'):
    delta=[(d,rows[d][key],r[key],r[key]-rows[d][key]) for d,r in revised.items() if key in r]
    summary[key]={'observedDays':len(delta),'missingDays':365-len(delta),'changedDays':sum(v[3]!=0 for v in delta),'sumDelta':sum(v[3] for v in delta),'maxAbsoluteDelta':max((abs(v[3]) for v in delta),default=None),'archivedTotalOnMatchedDays':sum(v[1] for v in delta),'currentTotalOnMatchedDays':sum(v[2] for v in delta),'changedRows':[v for v in delta if v[3]!=0]}
receipt={'contract':'SFI-MANHATTAN-RETROSPECTIVE-SOURCE-VINTAGE-20261226','archiveSHA256':hashlib.sha256((p/'archive_unchanged.json').read_bytes()).hexdigest(),'scope':archive['scope'],'captures':captures,'source_failures':failures,'duplicates':duplicate,'out_of_scope':outside,'comparison':summary,'limits':['Current source revision re-read is not a historic publication vintage or independent physical measurement.','Administrative counts and nested traffic domains are proxies with heterogeneous geographic units.','No causal, policy, psychological, economic-loss, prospective forecast, calibration or institutional-homeostasis claim.']}
(p/'receipt.json').write_text(json.dumps(receipt,indent=2));print(json.dumps({k:{a:b for a,b in v.items() if a!='changedRows'} for k,v in summary.items()}));print('failures',failures)
