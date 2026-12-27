import datetime as dt, json, hashlib, pathlib, statistics as st
from itertools import combinations
ARCH='/tmp/sfi-899/docs/research/evidence/MIHM-MANHATTAN-365D-2025-10-2026-09.json'
LATER='/tmp/sfi-mihm-current-vintage.json'
datasets={}
for key,path,k in [('original',ARCH,'rows'),('later',LATER,'panel')]:
 b=pathlib.Path(path).read_bytes();d=json.loads(b);r=d[k];assert len(r)==365 and len({x['day'] for x in r})==365
 rr={dt.date.fromisoformat(x['day']):x for x in r};assert min(rr)==dt.date(2025,10,1) and max(rr)==dt.date(2026,9,30)
 datasets[key]={'hash':hashlib.sha256(b).hexdigest(),'data':rr,'sourceReads':d['sourceReads']}
# Base lists from official NYC DCAS PSB 440-2; 2025 FISA payroll; 2026 corrected payroll.
# Statutory date 7/4/2026 plus observed 7/3 explicitly included. Lincoln's floating holiday flagged separately.
official_regular={'2025-10-13':'Columbus Day','2025-11-04':'Election Day','2025-11-11':'Veterans Day','2025-11-27':'Thanksgiving','2025-12-25':'Christmas','2026-01-01':"New Year's Day",'2026-01-19':'MLK Day','2026-02-16':"Presidents' Day",'2026-05-25':'Memorial Day','2026-06-19':'Juneteenth','2026-07-03':'Independence Day observed','2026-07-04':'Independence Day statutory','2026-09-07':'Labor Day'}
float_days={'2026-02-12':"Lincoln's Birthday floating (employees hired before 2004-07-01 only)"}
exact_regular={dt.date.fromisoformat(d) for d in official_regular}
exact_broad=exact_regular|{dt.date.fromisoformat(d) for d in float_days}
anchors=[dt.date.fromisoformat(x) for x in ['2026-01-25','2026-02-06','2026-02-22','2026-05-20']]
metrics=['service311','fdnyCount','cbdEntries','crzEntries']
dateunits={'service311':'recorded requests/day','fdnyCount':'recorded dispatches/day','cbdEntries':'CBD vehicle entry count/day','crzEntries':'CRZ vehicle entry count/day (same source and nested in CBD)'}
def around(date,h,days):return any(abs((date-x).days)<=days for x in h)
def series(dates,rr,m,e):
 vals=[rr[d][m] for d in dates];base=st.median(vals);obs=rr[e][m]
 def pct(b): return 100*(obs/b-1) if b else None
 return {'count':len(vals),'values':vals,'median':base,'observed':obs,'deviation_pct':pct(base),'leave_one_out_pct_range':[min(pct(st.median(vals[:k]+vals[k+1:])) for k in range(len(vals))),max(pct(st.median(vals[:k]+vals[k+1:])) for k in range(len(vals)))] if len(vals)>2 else None}
res={}
for e in anchors:
 base=[e-dt.timedelta(days=7*i) for i in range(1,9)]
 # exact observed/statutory plus floating in separate broader sensitivity; proximity alternatives not official holidays.
 allprior=[d for d in sorted(datasets['original']['data'],reverse=True) if d<e and d.weekday()==e.weekday()]
 filters={
 'frozen_8':base,
 'exact_regular_fixed':[d for d in base if not around(d,exact_regular,0)],
 'exact_plus_floating_fixed':[d for d in base if not around(d,exact_broad,0)],
 'holiday_proximity_1d_fixed':[d for d in base if not around(d,exact_broad,1)],
 'holiday_proximity_3d_fixed':[d for d in base if not around(d,exact_broad,3)],
 'holiday_proximity_3d_replenished':[d for d in allprior if not around(d,exact_broad,3)][:8],
 'holiday_proximity_3d_plus_known_NWS_episode_fixed':[d for d in base if not around(d,exact_broad,3) and d not in anchors],
 'holiday_proximity_3d_plus_known_NWS_episode_replenished':[d for d in allprior if not around(d,exact_broad,3) and d not in anchors][:8],
 }
 assert all(filters.values())
 res[e.isoformat()]={'official_exact_holiday_anchor':e in exact_regular, 'comparison_dates':{k:[d.isoformat() for d in dat] for k,dat in filters.items()},'removed_from_frozen':{k:[d.isoformat() for d in base if d not in dat] for k,dat in filters.items()},'by_metric':{}}
 for m in metrics:
  vals={k:{v:series(dates,dd['data'],m,e) for v,dd in datasets.items()} for k,dates in filters.items()}
  allpoints=[z['deviation_pct'] for v in vals.values() for z in v.values()]
  allranges=[n for v in vals.values() for z in v.values() for n in (z['leave_one_out_pct_range'] or [])]
  res[e.isoformat()]['by_metric'][m]={'unit':dateunits[m],'estimates':vals,'design_vintage_sensitivity_pct_range':[min(allpoints),max(allpoints)],'combined_leave_one_out_design_vintage_range_pct':[min(allranges),max(allranges)],'count_revision_delta':datasets['later']['data'][e][m]-datasets['original']['data'][e][m]}
out={'contract':'SFI-MIHM-HOLIDAY-DESIGN-SENSITIVITY-EXPLORATORY-0.1','source_inputs':{k:{a:b for a,b in d.items() if a!='data'} for k,d in datasets.items()},'calendar_sources':['https://www.nyc.gov/assets/dcas/downloads/pdf/reports/440_2.pdf','https://www.nyc.gov/assets/opa/downloads/pdf/three-year-calendar-25-26-27.pdf','https://www.nyc.gov/assets/opa/downloads/pdf/2026-CORRECTED-holiday-pay-calendar.pdf','https://www.opm.gov/policy-data-oversight/pay-leave/federal-holidays/'],'nyc_calendar_regular_dates':official_regular,'nyc_calendar_floating':float_days,'design':'Eight same weekday fixed baseline reproduced by vintage; exact holiday/observance and optional floating holidays, then post-hoc +/-1 and +/-3 calendar-day proximity separately, fixed-window and replenishment. +/-3 is researcher-defined, not official NYC definition. Known NWS episode exclusions only anchor dates; broader events could persist. All reference dates strictly prior; all decisions made after viewing outcomes. Leave-one-out ranges are deterministic robustness, not probability or inferential confidence interval.','results':res,'limits':['Official payroll schedule is not direct proof every resident/agency changes behavior; NYC 311/MTA/FDNY functional loss or recovery not inferred.','Holiday proximity does not account for all seasonal effects, special events or holiday travel. Floating holiday limited eligibility. Prior storms may extend beyond anchor.','No raw source-level measurement/calibration or uncertainty, common denominator, prospective frozen design, independent outcome, causal identification, formal error model or inferential confidence interval.','Vintage revisions are observed aggregate count differences, not error bounds, records modified, temporal change of event, or proof of update cause. MTA CBD/CRZ share source and nested geography; do not treat as independent.','Exposed retrospective exploratory sensitivity; original archive unchanged; original contemporaneous date availability not verified.']}
out['calendar_download_hashes']={'https://www.nyc.gov/assets/dcas/downloads/pdf/reports/440_2.pdf':'205a124506020db9d4c44b3523d84cabf1807ebcd2d979494f6eafb83e010a7f','https://www.nyc.gov/assets/opa/downloads/pdf/2026-CORRECTED-holiday-pay-calendar.pdf':'7193b4fcca9dc9124536d8de383c7c9246fae0d3ba0a3af01f2ef4c6c1406a2c'};out['calendar_hash_limit']='2025 and OPM official dates confirmed via web tool; direct download timeout, so no byte hash claimed for those sources.'
print(json.dumps(out,indent=2))

