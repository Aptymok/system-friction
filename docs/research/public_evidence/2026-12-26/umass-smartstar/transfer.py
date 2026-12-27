#!/usr/bin/env python3
"""Exploratory external historical transfer: UMass Smart* Home A/B. No confirmed SFT or metrological calibration."""
import pathlib, tarfile, hashlib, json, datetime, sys
import numpy as np, pandas as pd, sklearn
from sklearn.linear_model import Ridge
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
HERE=pathlib.Path(__file__).resolve().parent
SOURCES={h:f'https://lass.cs.umass.edu/smarttraces/home{h}-environmental.tar.gz' for h in 'ABC'}
EXPECTED={'A':'8a036a5bd27730a7d6f9be3a71d5eebaac072d83d6ad2be2d8e99e973d5a7446','B':'5204d4df811c5ec84378efd69dca6ed88048c1123d74098a942429213af0603e','C':'02c312a33e4c5b0781e81f9d5fc98ffe1c8783a36a18766e8e139b840c74c1b8'}
T1=pd.Timestamp('2012-06-24T00:00:00Z');T2=pd.Timestamp('2012-07-12T00:00:00Z'); H=pd.Timedelta(hours=1)
M0=['insideTemp','outsideTemp','insideHumidity','outsideHumidity','windSpeed','windGust','rainRate','tempGradient','clockSin','clockCos','weekdaySin','weekdayCos']
HISTORY=['insideTemp','outsideTemp','insideHumidity','outsideHumidity']
LAGS=[2,12,72] # 10 min, 1h, 6h for 5-min sampling
M1=M0+[f'{v}_lag{l}' for l in LAGS for v in HISTORY]

def read(h):
 p=HERE/f'home{h}-environmental.tar.gz'; sha=hashlib.sha256(p.read_bytes()).hexdigest(); assert sha==EXPECTED[h]
 with tarfile.open(p) as t:
  f=[x for x in t.getmembers() if x.name.endswith('FORMAT')]; assert len(f)==1
  cols=t.extractfile(f[0]).read().decode().strip().split(','); cols=[x.strip() for x in cols]
  frames=[pd.read_csv(t.extractfile(x),header=None,names=cols,skipinitialspace=True) for x in t.getmembers() if x.name.endswith('.csv')]
 d=pd.concat(frames,ignore_index=True); md={'url':SOURCES[h],'sha256':sha,'bytes':p.stat().st_size,'rows_raw':len(d),'columns':cols,'daily_files':len(frames),'archive_timestamp_duplicates':int(d[cols[0]].duplicated().sum())}
 if h=='C':
  md.update(status='EXCLUDED_MISSING_INDOOR_TARGET_AND_DISTINCT_CLOCK',reason='FORMAT has TimestampLocal, temperature and humidity only; source paper describes outdoor station in C, not paired indoor/outdoor measurements. Not relabelled.')
  return None,md
 assert not d.TimestampUTC.duplicated().any()
 d.index=pd.to_datetime(d.pop('TimestampUTC'),unit='s',utc=True);d=d.sort_index()
 md.update(first_utc=d.index.min().isoformat(),last_utc=d.index.max().isoformat(),cadence_seconds=int(d.index.to_series().diff().dt.total_seconds().mode()[0]))
 # Use source raw temperature units. Paper documents thermostat F, environmental FORMAT omits units; report conditional C conversion.
 md['temperature_raw_range']={v:[float(d[v].min()),float(d[v].max())] for v in ['insideTemp','outsideTemp']}
 md['grid_missing_rows']=int(len(pd.date_range(d.index[0],d.index[-1],freq='5min'))-len(d));assert md['cadence_seconds']==300
 d=d.reindex(pd.date_range(d.index[0],d.index[-1],freq='5min',tz='UTC'))
 base=['insideTemp','outsideTemp','insideHumidity','outsideHumidity','windSpeed','windGust','rainRate']; d[base]=d[base].apply(pd.to_numeric,errors='coerce')
 md['missing_raw_grid_by_feature']={v:int(d[v].isna().sum()) for v in base}
 d['tempGradient']=d.outsideTemp-d.insideTemp
 # Western Massachusetts Eastern Daylight Time over this fixed period; derive cyclic hours from UTC->local.
 clock=d.index.tz_convert('America/New_York'); hours=clock.hour+clock.minute/60
 d['clockSin']=np.sin(hours*2*np.pi/24);d['clockCos']=np.cos(hours*2*np.pi/24)
 d['weekdaySin']=np.sin(clock.dayofweek*2*np.pi/7);d['weekdayCos']=np.cos(clock.dayofweek*2*np.pi/7)
 for l in LAGS:
  for v in HISTORY:d[f'{v}_lag{l}']=d[v].shift(l)
 d['future']=d.insideTemp.shift(-12);d['delta']=d.future-d.insideTemp
 # Require continuous 6-hour history of all four sensor values; no interpolation/future forcing.
 hist=d[HISTORY].notna().all(axis=1).rolling(73,min_periods=73).sum().eq(73)
 d=d.loc[hist].dropna(subset=M1+['future','delta'])
 assert np.isfinite(d[M1+['future','delta']].to_numpy()).all()
 md['matched_rows']=len(d); md['status']='ADMITTED_EXPLORATORY_ONLY'
 return d,md

def masks(d):
 return (d.index+H<T1,(d.index>=T1)&(d.index+H<T2),d.index>=T2)

def models():
 # Same budget and model families each arm, persistence is included in both arms.
 yield 'persistence',None
 for a in [.1,1.,10.,100.]:yield f'ridge_alpha_{a}',make_pipeline(StandardScaler(),Ridge(alpha=a))
 for leaf in [7,15,31]:yield f'hgb_leaf_{leaf}',HistGradientBoostingRegressor(max_iter=100,max_leaf_nodes=leaf,learning_rate=.05,l2_regularization=1.,min_samples_leaf=30,random_state=20261225,early_stopping=False)

def prediction(model,x,features):
 return x.insideTemp.to_numpy()+(model.predict(x[features]) if model is not None else np.zeros(len(x)))

def score(y,p):
 e=p-y;return {'n':len(e),'MAE_raw':float(np.mean(np.abs(e))),'RMSE_raw':float(np.sqrt(np.mean(e*e))),'mean_signed_error_raw':float(np.mean(e)),'MAE_C_if_raw_F':float(np.mean(np.abs(e))*5/9)}

def runfold(donor,heldout,src,test):
 tr,va,_=masks(src);_,_,te=masks(test); train=src.loc[tr];val=src.loc[va]; tst=test.loc[te]; assert len(train)>0 and len(val)>0 and len(tst)>0
 assert train.index.max()+H<val.index.min() and val.index.max()+H<tst.index.min()
 result={'train_house':donor,'heldout_house':heldout,'train_n':len(train),'validation_n':len(val),'heldout_n':len(tst),'train_first':train.index.min().isoformat(),'train_last_origin':train.index.max().isoformat(),'validation_first':val.index.min().isoformat(),'validation_last_origin':val.index.max().isoformat(),'test_first':tst.index.min().isoformat(),'test_last_origin':tst.index.max().isoformat(),'persistence_test_metrics':score(tst.future.to_numpy(),tst.insideTemp.to_numpy())}
 ys=[]
 for arm,features in [('M0',M0),('M1',M1)]:
  choices=[]; fitted=[]
  for name,m in models():
   if m is not None:m.fit(train[features],train.delta)
   sv=score(val.future.to_numpy(),prediction(m,val,features)); choices.append({'candidate':name,'validation':sv});fitted.append(m)
  # No heldout metrics computed for unselected candidates. No tune on target.
  i=min(range(len(choices)),key=lambda k:choices[k]['validation']['MAE_raw']); model=fitted[i];yh=prediction(model,tst,features);ys.append(yh)
  result[arm]={'candidate_selection':choices,'selected':choices[i]['candidate'],'test_metrics':score(tst.future.to_numpy(),yh)}
 e0=np.abs(ys[0]-tst.future.to_numpy());e1=np.abs(ys[1]-tst.future.to_numpy()); result['M1_minus_M0_MAE_raw']=float(np.mean(e1-e0));result['relative_MAE_gain_pct']=float(100*(1-e1.mean()/e0.mean()));
 # Temporal dependence means 5-min windows do not represent independent replicates. Descriptive daily paired sensitivity, not CI.
 block=pd.DataFrame({'err0':e0,'err1':e1},index=tst.index).groupby(tst.index.normalize()).agg(['mean','count'])
 deltas=(block[('err1','mean')]-block[('err0','mean')]);result['daily_paired_delta_sensitivity_raw']={'calendar_UTC_days':len(deltas),'min':float(deltas.min()),'median':float(deltas.median()),'max':float(deltas.max()),'days_improved':int((deltas<0).sum()),'days_worse':int((deltas>0).sum()),'days_tie':int((deltas==0).sum()),'daily':[{'date':k.date().isoformat(),'n':int(block.loc[k,('err0','count')]),'delta':float(v)} for k,v in deltas.items()]}
 return result

def main():
 out={'analysis':'external historical cross-house transfer, exploratory','run_time_utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'source_catalog':'https://traces.cs.umass.edu/docs/traces/smartstar/','primary_paper':'https://lass.cs.umass.edu/papers/pdf/sustkdd12-smart.pdf','license':'CC BY 4.0 per catalog; 2013 environmental A/B corrected April 2013','code_sha256':hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest(),'software':{'python':sys.version,'pandas':pd.__version__,'numpy':np.__version__,'sklearn':sklearn.__version__},'design':{'target':'insideTemp at t+60min, predict delta then recover level','feature_M0':M0,'feature_M1':M1,'training_target_cutoff_exclusive':T1.isoformat(),'donor_validation_origin_start':T1.isoformat(),'donor_validation_target_cutoff_exclusive':T2.isoformat(),'heldout_origin_start':T2.isoformat(),'donor_train_only_fit':True,'no_target_house_calibration':True,'contemporaneous_weather_dependency_possible':True,'models':'persistence; standardized ridge; same hist-gradient boosting budget for M0/M1','selection':'lowest chronological donor validation MAE, no refit or target tuning','comparison':'both models on identical rows with full 6h lag observations; no fill, no future environmental forcing; paired daily sensitivity not confidence interval','unit':'raw archive values retained; Celsius conversion conditional on Fahrenheit (paper Table 2 documents F for thermostat, environmental FORMAT does not explicitly declare units)'},'sources':{},'results':[]}
 a={}
 for h in 'ABC':a[h],out['sources'][h]=read(h)
 for d,h in [('A','B'),('B','A')]:out['results'].append(runfold(d,h,a[d],a[h]))
 out['boundaries']=['Actual observed indoor-temperature prediction challenge for history augmentation in a bounded physical proxy. Not validation of MIHM core, SFT H1/H2/H3, hysteresis, homeostasis, friction, heat recovery, or world pressure.','A and B are distinct houses, not independently calibrated thermometer references; paper says B has NEST and no indoor weather station, A has multiple sensors. Sensor identities and aggregation semantics of corrected insideTemp not verified. C is inadmissible for insideTemp.','Historical archive with no precommit before data generation; analyst selects protocol after knowing schema, before heldout scores; exploratory only. No independent reviewer, no prespecified effect threshold, no inferential generalization from two homes.','No heat-flow, matched HVAC state, energy cost, occupancy, functional service threshold, or intervention identification. Lag performance may capture missing state; failure/gain against M0 only scoped to the available covariates, donor model budget and data vintage.','The observation contributes an out-of-house predictive check to MIHM/PPOI trajectory model design. It does not calibrate PHI_W, PHI_S, PHI_H, PHI_F or PHI_SFI; independent functional labels and source traceability are still necessary.']
 print(json.dumps(out,indent=2,ensure_ascii=False,allow_nan=False))
if __name__=='__main__':main()
