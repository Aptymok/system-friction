import urllib.request as u,hashlib,csv,datetime as dt,json,collections,pathlib,time
url='https://www.eia.gov/electricity/gridmonitor/sixMonthFiles/EIA930_INTERCHANGE_2025_Jul_Dec.csv'
# Frozen prior to stream: 24 hourly endpoints in AECI July 1 2025 local calendar day,
# 2025-07-01 06:00 UTC through 2025-07-02 05:00 UTC. Match UTC endpoints only.
start=dt.datetime(2025,7,1,6);end=dt.datetime(2025,7,2,5)
clock='%m/%d/%Y %I:%M:%S %p'
pairs={('AECI','MISO'),('MISO','AECI')};digest=hashlib.sha256();count=0;size=0;matched=[]
t0=dt.datetime.now(dt.timezone.utc).isoformat()
with u.urlopen(u.Request(url,headers={'User-Agent':'SFI public source verification'}),timeout=120) as r:
 meta={'status':r.status,'contentLength':r.headers.get('Content-Length'),'lastModified':r.headers.get('Last-Modified'),'etag':r.headers.get('ETag')}
 if r.status!=200:raise RuntimeError(r.status)
 def lines():
  global size
  for b in r:
   size+=len(b);digest.update(b);yield b.decode('utf-8-sig' if size==len(b) else 'utf-8')
 reader=csv.DictReader(lines());header=reader.fieldnames
 for row in reader:
  count+=1
  pair=(row['Balancing Authority'],row['Directly Interconnected Balancing Authority'])
  if pair not in pairs:continue
  try:t=dt.datetime.strptime(row['UTC Time at End of Hour'],clock)
  except ValueError:continue
  if start<=t<=end:
   matched.append({'reporter':pair[0],'counterparty':pair[1],'utc_hour_end':t.isoformat()+'Z','reported_local_end':row['Local Time at End of Hour'],'reported_MW':row['Interchange (MW)']})
t1=dt.datetime.now(dt.timezone.utc).isoformat()
group=collections.defaultdict(list)
for row in matched:group[(row['utc_hour_end'],row['reporter'])].append(row)
comparison=[]
for i in range(24):
 t=(start+dt.timedelta(hours=i)).isoformat()+'Z'
 a=group[(t,'AECI')];b=group[(t,'MISO')]
 if len(a)!=1 or len(b)!=1:comparison.append({'utc_hour_end':t,'status':'MISSING_OR_DUPLICATE','counts':[len(a),len(b)]});continue
 try:av=int(a[0]['reported_MW']);bv=int(b[0]['reported_MW'])
 except ValueError:comparison.append({'utc_hour_end':t,'status':'NONNUMERIC'});continue
 comparison.append({'utc_hour_end':t,'aecI_reported_MW':av,'miso_reported_MW':bv,'signed_reciprocal_residual_MW':av+bv,'opposite_direction':(av>0 and bv<0)or(av<0 and bv>0),'status':'PAIRED'})
valid=[x for x in comparison if x['status']=='PAIRED'];res=[x['signed_reciprocal_residual_MW'] for x in valid]
result={'url':url,'source':'EIA Form 930 Hourly Electric Grid Monitor', 'methodology':'https://www.eia.gov/electricity/930-content/about.html',
 'retrievalStartedAt':t0,'retrievalCompletedAt':t1,'http':meta,'bytes':size,'sha256':digest.hexdigest(),'completeDataRows':count,'csvHeader':header,
 'window':'2025-07-01 06:00 to 2025-07-02 05:00 UTC hour-end (24 endpoints), selected before retrieval based on previous prefix',
 'unit':'MW hourly time-weighted average, positive net outflow negative net inflow; integrated MWh sums only across complete one-hour intervals',
 'pairedCount':len(valid),'exactOppositeMagnitudeCount':sum(x==0 for x in res),'oppositeDirectionCount':sum(x['opposite_direction'] for x in valid),
 'residualMeanAbsoluteMW':sum(map(abs,res))/len(res) if res else None,'residualMaxAbsoluteMW':max(map(abs,res)) if res else None,
 'signedResidualTotalMWh':sum(res) if len(valid)==24 else None,'AECI_reported_hourly_sum_MWh':sum(x['aecI_reported_MW'] for x in valid) if len(valid)==24 else None,
 'MISO_reported_hourly_sum_MWh':sum(x['miso_reported_MW'] for x in valid) if len(valid)==24 else None,'comparison':comparison,'retainedSourceRows':matched,
 'boundary':'Co-reported metered tie-line flows as described by EIA; no independent meter traceability, no inference of physical loss from discrepancy, causal mechanism, costs or minimum perturbation. Shared meter/telemetry may invalidate independence. No historical revision or T0 evidence. No full archive retained.'}
assert meta['contentLength'] is None or int(meta['contentLength'])==size
p=pathlib.Path('/tmp/sfi-eia-paired/receipt.json');p.write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({k:v for k,v in result.items() if k not in ('retainedSourceRows','comparison')},indent=2));print('receipt',hashlib.sha256(p.read_bytes()).hexdigest())
