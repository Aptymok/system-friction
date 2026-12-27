import hashlib, json, pathlib, zipfile, io, platform
import pandas as pd, numpy as np, sklearn
from pandas.tseries.holiday import USFederalHolidayCalendar
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import mean_absolute_error, mean_squared_error
ROOT=pathlib.Path('.')
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
loads=[]
for y in (2024,2025):
 for m in range(1,13):
  p=ROOT/f'nyiso_{y}{m:02}.zip'
  with zipfile.ZipFile(p) as z:
   assert z.testzip() is None
   for nm in z.namelist():
    if not nm.endswith('.csv'):continue
    d=pd.read_csv(io.BytesIO(z.read(nm)))
    d=d[d.Name.eq('N.Y.C.')].copy()
    assert len(d)>0 and d.PTID.nunique()==1
    ts=pd.to_datetime(d['Time Stamp'],format='%m/%d/%Y %H:%M:%S')
    assert d['Time Zone'].isin(['EST','EDT']).all()
    d['utc']=(ts+pd.to_timedelta(d['Time Zone'].map({'EST':5,'EDT':4}),unit='h')).dt.tz_localize('UTC')
    loads.append(d[['utc','Integrated Load','PTID']])
l=pd.concat(loads).sort_values('utc')
assert l.PTID.nunique()==1 and not l.utc.duplicated().any()
l=l.set_index('utc')['Integrated Load'].rename('load')
temps=[]; rawtemp={}
for y in (2024,2025):
 p=ROOT/f'ghcnh_{y}.psv'
 d=pd.read_csv(p,sep='|',usecols=['STATION','DATE','temperature','temperature_Quality_Code','temperature_Source_Code'],dtype={'temperature_Quality_Code':str,'temperature_Source_Code':str})
 assert d.STATION.eq('USW00094728').all()
 rawtemp[str(y)]={'raw_rows':len(d),'quality_codes':{str(k):int(v) for k,v in d.temperature_Quality_Code.fillna('MISSING').value_counts().items()}}
 d=d[d.temperature_Quality_Code.isin(['1','5']) & d.temperature.notna()].copy()
 d['instant']=pd.to_datetime(d.DATE,utc=True)
 d['utc']=d.instant.dt.floor('h')
 # same timestamp duplicates with different temperature cannot choose arbitrary
 conflicts=d.groupby('instant').temperature.nunique()
 d=d[~d.instant.isin(conflicts[conflicts>1].index)]
 d=d.sort_values(['instant','temperature_Source_Code'],kind='stable').drop_duplicates('utc',keep='last')
 rawtemp[str(y)]['admitted_hour_count']=len(d)
 rawtemp[str(y)]['source_codes']=d.temperature_Source_Code.value_counts().to_dict()
 temps.append(d.set_index('utc').temperature)
w=pd.concat(temps).sort_index().rename('temp')
assert not w.index.duplicated().any()
idx=pd.date_range('2024-01-01','2025-12-31 23:00',freq='h',tz='UTC')
df=pd.DataFrame({'load':l.reindex(idx),'temp':w.reindex(idx)},index=idx)
local=idx.tz_convert('America/New_York')
cal=pd.DataFrame({'hour':local.hour,'weekday':local.dayofweek,'month':local.month},index=idx)
calendar=pd.get_dummies(cal.astype(str),dtype=float)
hol=USFederalHolidayCalendar().holidays(start='2023-12-31',end='2026-01-01')
calendar['holiday']=local.tz_localize(None).normalize().isin(hol).astype(float)
def features(delay):
 X=calendar.copy()
 for k in [delay,24,168]:X[f'load_{k}']=df.load.shift(k)
 for k in [delay,delay+6,delay+12,delay+24,delay+48]:
  t=df.temp.shift(k);X[f'temp_{k}']=t;X[f'heating_{k}']=(18-t).clip(lower=0);X[f'cooling_{k}']=(t-18).clip(lower=0)
 M0=list(calendar.columns)+[f'load_{k}' for k in sorted(set([delay,24,168]))]+[f'{s}_{delay}' for s in ('temp','heating','cooling')]
 return X,M0,list(X.columns)
def metrics(y,p):
 return {'mae_mw':float(mean_absolute_error(y,p)),'rmse_mw':float(np.sqrt(mean_squared_error(y,p)))}
def run(delay):
 X,m0,m1=features(delay)
 ok=X.notna().all(axis=1)&df.load.notna()
 train=ok&(idx.year==2024);test=ok&(idx.year==2025)
 yt=df.load.loc[test].to_numpy();pred={}
 for label,cols in [('M0',m0),('M1',m1)]:
  scale=StandardScaler();a=scale.fit_transform(X.loc[train,cols]);b=scale.transform(X.loc[test,cols])
  fit=Ridge(alpha=1).fit(a,df.load.loc[train]);pred[label]=fit.predict(b)
 pred['persistence']=X.loc[test,f'load_{delay}'].to_numpy();pred['weekly']=X.loc[test,'load_168'].to_numpy()
 scores={k:metrics(yt,v) for k,v in pred.items()}
 ti=idx[test]
 err=np.abs(yt-pred['M1'])-np.abs(yt-pred['M0'])
 weeks=ti.tz_localize(None).to_period('W-SUN')
 groups=pd.DataFrame({'d':err,'week':weeks}).groupby('week').d.agg(['sum','count']).to_numpy()
 rng=np.random.default_rng(618);sample=rng.integers(0,len(groups),size=(2000,len(groups)));boot=groups[sample].sum(axis=1);ci=np.quantile(boot[:,0]/boot[:,1],[.025,.975]).tolist()
 seasonal={}
 for season,months in [('DJF',[12,1,2]),('MAM',[3,4,5]),('JJA',[6,7,8]),('SON',[9,10,11])]:
  mask=np.isin(ti.tz_convert('America/New_York').month,months)
  seasonal[season]={'n':int(mask.sum()),'M0':metrics(yt[mask],pred['M0'][mask]),'M1':metrics(yt[mask],pred['M1'][mask])}
 return {'delay_hours':delay,'train_n':int(train.sum()),'holdout_n':int(test.sum()),'train_expected':8784,'holdout_expected':8760,'scores':scores,'difference_M1_minus_M0_mae_mw':float(err.mean()),'weekly_block_bootstrap_95pct_ci_mw':ci,'seasonal':seasonal,'note':'post-hoc archive, conditional on complete paired rows, input publication not independently known'}
receipt={'contract':'SFI-CLIMATE-LOAD-ARCHIVE-EXPLORATORY-001','purpose':'Test increment of thermal history for NYC zone J integrated load; does not validate pressure.','status':'EXPLORATORY_ARCHIVE_ONLY','boundary':{'load_zone':'N.Y.C. zone J','ptid':int(loads[0].PTID.iloc[0]),'weather':'NY CITY CNTRL PARK USW00094728','native_units':['MW','°C'],'availability':'not established at historical issue time'},'protocol_sha256':digest(ROOT/'protocol.txt'),'script_sha256':digest(ROOT/'pilot.py'),'sources':{p.name:{'sha256':digest(p),'bytes':p.stat().st_size} for p in sorted(ROOT.glob('nyiso_*.zip'))+sorted(ROOT.glob('ghcnh_*.psv'))+[ROOT/'ghcnh_DOCUMENTATION.pdf']},'source_urls':{'load_pattern':'https://mis.nyiso.com/public/csv/palIntegrated/YYYYMM01palIntegrated_csv.zip','weather_pattern':'https://noaa-ghcnh-pds.s3.amazonaws.com/hourly/access/by-year/YYYY/psv/GHCNh_USW00094728_YYYY.psv','documentation':'https://noaa-ghcnh-pds.s3.amazonaws.com/hourly/doc/ghcnh_DOCUMENTATION.pdf'},'coverage':{'nyiso_n':int(l.size),'nyiso_min':str(l.index.min()),'nyiso_max':str(l.index.max()),'load_in_utc_scope':int(df.load.notna().sum()),'temperature_in_utc_scope':int(df.temp.notna().sum()),'temperature_quality':rawtemp},'versions':{'python':platform.python_version(),'pandas':pd.__version__,'numpy':np.__version__,'sklearn':sklearn.__version__},'contrasts':[run(k) for k in (3,6,24)]}
(ROOT/'receipt.json').write_text(json.dumps(receipt,indent=2,sort_keys=True))
print(json.dumps({'coverage':receipt['coverage'],'contrasts':[{k:c[k] for k in ['delay_hours','train_n','holdout_n','scores','difference_M1_minus_M0_mae_mw','weekly_block_bootstrap_95pct_ci_mw']} for c in receipt['contrasts']]},indent=2))
