#!/usr/bin/env python3
"""Exploratory study-disjoint thermal-sensation contrast, ASHRAE DB II v2.1.0. Aggregate outputs only."""
import hashlib,pathlib,json,sys,datetime,unicodedata,re
import numpy as np,pandas as pd,sklearn
from sklearn.model_selection import GroupKFold,GroupShuffleSplit
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import Ridge
from sklearn.ensemble import HistGradientBoostingRegressor
HERE=pathlib.Path(__file__).resolve().parent
COMMIT='c527d6115ebadb4725a4e1406b2439a7a1ffd214'
FILES={'db_measurements_v2.1.0.csv.gz':'9722be588ec3e779de21679513711e2d980138359a1b44bb9775e9499bc68380','db_metadata.csv':'af6770a2b469f079cd172bd6632d1ae726a3a663515126816ff6d2d8f51bfc10'}
# No use of subject id, age, gender, height, weight, location, city, respondent answer beyond target, or identity as model predictors.
PHYS=['ta','tr','rh','vel','met','clo','pmv']; CONTEXT=['t_mot_isd']; CAT={'building_type':['office','classroom','multifamily housing','others'],'cooling_type':['air conditioned','naturally ventilated','mixed mode'],'season':['summer','winter','hot/wet','cool/dry']}
TARGET='thermal_sensation'; M0=PHYS; M1=PHYS+CONTEXT+[f'{k}={v}' for k,vs in CAT.items() for v in vs]
def norm(x):
 if pd.isna(x):return None
 t=' '.join(unicodedata.normalize('NFKC',str(x)).casefold().split())
 return t or None

def components(m):
 # Conservative union of studies sharing publication or contributor strings; normalize whitespace/case. No identity or study predictor enters model.
 roots={int(x):int(x) for x in m.building_id}
 def find(x):
  while roots[x]!=x: roots[x]=roots[roots[x]];x=roots[x]
  return x
 def union(a,b):
  a,b=find(a),find(b)
  if a!=b:roots[max(a,b)]=min(a,b)
 for field in ['publication','contributor']:
  seen={}
  for r in m[['building_id',field]].itertuples(index=False,name=None):
   x,v=int(r[0]),norm(r[1]);
   if v is None:continue
   if v in seen:union(x,seen[v])
   else:seen[v]=x
 return {x:find(x) for x in roots}

def scores(y,p):
 e=p-y
 return {'n':len(y),'MAE_votes':float(np.abs(e).mean()),'RMSE_votes':float(np.sqrt(np.mean(e**2))),'mean_signed_error_votes':float(e.mean()),'within_one_vote_fraction':float((np.abs(e)<=1).mean())}

def candidates():
 for a in [1.,10.,100.]:yield f'ridge_{a}',make_pipeline(StandardScaler(),Ridge(alpha=a))
 for leaves in [7,15,31]:yield f'hgb_{leaves}',HistGradientBoostingRegressor(max_iter=100,learning_rate=.05,max_leaf_nodes=leaves,min_samples_leaf=40,l2_regularization=1.,random_state=20261225,early_stopping=False)

def main():
 out={'contract':'SFI-exploratory-physical-subjective-thermal-contrast-0.1','executed_at_utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'source':{'catalog':'https://github.com/CenterForTheBuiltEnvironment/ashrae-db-II','doi':'https://doi.org/10.6078/D1F671','citation':'Parkinson et al. 2022, ASHRAE global database of thermal comfort field measurements [Dataset], Dryad','paper':'https://doi.org/10.1016/j.buildenv.2018.06.022','data_version':'v2.1.0','github_commit':COMMIT,'license':'Dryad data CC0 policy https://datadryad.org/help/guides/best_practices; no raw dataset redistributed.'},'software':{'python':sys.version,'pandas':pd.__version__,'numpy':np.__version__,'sklearn':sklearn.__version__},'code_sha256':hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest(),'raw_sources':{},'design':{'M0_current_physical':M0,'M1_context_additions':M1[len(M0):],'baseline':'source PMV as calculated ISO 7730 (not learned), and neutral 0','model_selection':'identical 6-candidate budget each arm, ridge or HGB; single fixed group shuffle inner validation 25% donor groups; choose lowest validation MAE then refit all outer training rows without target-group data. Five GroupKFold outer folds, conservative components by publication or contributor','target':'observed contemporaneous thermal sensation vote [-3,3], not comfort, welfare or causality','grouping':'transitive normalized publication or contributor match across all metadata; no explicit subject IDs read; group split minimizes cross-study overlap, cannot certify no same participant across publications/contributors','comparison':'identical complete cases across PMV, current and history/context; no imputation, no extra outcome variables as predictors; 7-day outdoor mean is contextual weather, not personal history and temporal availability not individually verified.'}}
 for f,h in FILES.items():
  p=HERE/f;actual=hashlib.sha256(p.read_bytes()).hexdigest();assert actual==h
  out['raw_sources'][f]={'sha256':actual,'bytes':p.stat().st_size,'url':f'https://raw.githubusercontent.com/CenterForTheBuiltEnvironment/ashrae-db-II/{COMMIT}/v2.1.0/{f}'}
 mdcols=['building_id','publication','contributor','quality_assurance','building_id_inf','building_type','cooling_type'];m=pd.read_csv(HERE/'db_metadata.csv',usecols=mdcols)
 assert m.building_id.is_unique
 comp=components(m);m['study_component']=m.building_id.map(comp)
 dscols=['building_id',TARGET]+PHYS+CONTEXT+['season'];d=pd.read_csv(HERE/'db_measurements_v2.1.0.csv.gz',usecols=dscols); assert len(d)==109033
 data=d.merge(m,on='building_id',how='left',validate='many_to_one');assert len(data)==len(d)
 target=data[TARGET].notna();qa=data.quality_assurance.eq('pass'); valid_target=data[TARGET].between(-3,3,inclusive='both'); fields=[TARGET,*PHYS,*CONTEXT,*CAT.keys(),'publication','contributor','study_component']; complete=data[fields].notna().all(axis=1);finite=np.isfinite(data[[TARGET,*PHYS,*CONTEXT]]).all(axis=1);ranges=data.rh.between(0,100)&(data.vel>=0)&(data.met>0)&(data.clo>=0)
 cat_ok=pd.Series(True,index=data.index)
 for k,vs in CAT.items():cat_ok &= data[k].isin(vs)
 mask=qa&valid_target&complete&finite&ranges&cat_ok
 s=data.loc[mask].copy().reset_index(drop=True);assert len(s)>0
 out['coverage']={'database_measurement_rows':len(d),'metadata_buildings':len(m),'nonmissing_sensation_rows':int(target.sum()),'qa_pass_rows':int(qa.sum()),'qa_pass_valid_target_rows':int((qa&valid_target).sum()),'qa_pass_complete_matched_rows':int(mask.sum()),'matched_fraction_of_nonmissing_sensation':float(mask.sum()/target.sum()),'matched_publications':int(s.publication.nunique()),'matched_contributors':int(s.contributor.nunique()),'matched_components':int(s.study_component.nunique()),'matched_buildings':int(s.building_id.nunique()),'matched_inferred_building_ids_rows':int(s.building_id_inf.eq('yes').sum()),'field_missing_counts_on_qa_valid_target':{c:int(data.loc[qa&valid_target,c].isna().sum()) for c in fields},'component_row_counts_desc':s.groupby('study_component').size().sort_values(ascending=False).astype(int).tolist()}
 out['associations_descriptive_pearson']={c:float(s[[TARGET,c]].corr().iloc[0,1]) for c in ['ta','tr','pmv','t_mot_isd']}
 for k,vs in CAT.items():
  for v in vs:s[f'{k}={v}']=s[k].eq(v).astype(int)
 y=s[TARGET].to_numpy(dtype=float);g=s.study_component.to_numpy();pred={'PMV':s.pmv.to_numpy(),'NEUTRAL':np.zeros(len(s)),'M0':np.full(len(s),np.nan),'M1':np.full(len(s),np.nan)}
 folds=[]
 for i,(train,test) in enumerate(GroupKFold(n_splits=5).split(s,y,g),1):
  assert not set(g[train])&set(g[test]);inner_train,inner_val=next(GroupShuffleSplit(n_splits=1,test_size=.25,random_state=20261225+i).split(s.iloc[train],y[train],g[train]));fit=train[inner_train];val=train[inner_val];assert not set(g[fit])&set(g[val]);assert not set(g[val])&set(g[test]);assert not set(g[fit])&set(g[test]);
  f={'fold':i,'outer_train_n':len(train),'outer_test_n':len(test),'outer_train_components':len(set(g[train])),'outer_test_components':len(set(g[test])),'inner_fit_n':len(fit),'inner_validation_n':len(val),'inner_fit_components':len(set(g[fit])),'inner_validation_components':len(set(g[val])),'PMV':scores(y[test],pred['PMV'][test]),'NEUTRAL':scores(y[test],pred['NEUTRAL'][test])}
  for arm,features in [('M0',M0),('M1',M1)]:
   res=[];x=s[features].to_numpy(dtype=float)
   for name,m in candidates():
    m.fit(x[fit],y[fit]);p=np.clip(m.predict(x[val]),-3,3);res.append((name,scores(y[val],p)))
   winner=min(res,key=lambda r:r[1]['MAE_votes'])[0];model=dict(candidates())[winner];model.fit(x[train],y[train]);p=np.clip(model.predict(x[test]),-3,3);pred[arm][test]=p
   f[arm]={'selected':winner,'inner_validation_scores':dict(res),'outer_test':scores(y[test],p)}
  f['M1_minus_M0_MAE']=f['M1']['outer_test']['MAE_votes']-f['M0']['outer_test']['MAE_votes'];folds.append(f)
 assert np.isfinite(pred['M0']).all() and np.isfinite(pred['M1']).all()
 out['folds']=folds;out['pooled_out_of_group_scores']={k:scores(y,v) for k,v in pred.items()};out['relative_MAE_gain_M1_vs_M0_pct']=100*(1-out['pooled_out_of_group_scores']['M1']['MAE_votes']/out['pooled_out_of_group_scores']['M0']['MAE_votes']);out['relative_MAE_gain_M1_vs_PMV_pct']=100*(1-out['pooled_out_of_group_scores']['M1']['MAE_votes']/out['pooled_out_of_group_scores']['PMV']['MAE_votes'])
 # Each component is represented once in its outer fold. Show group-weighted sensitivity without treating rows as independent.
 gs=[]
 for j,key in enumerate(sorted(set(g))):
  ii=g==key;row={'anonymized_component_index':j+1,'rows':int(ii.sum())};row.update({k:scores(y[ii],v[ii])['MAE_votes'] for k,v in pred.items()});row['M1_minus_M0']=row['M1']-row['M0'];gs.append(row)
 delta=np.array([r['M1_minus_M0'] for r in gs]);out['component_equal_weight_sensitivity']={'components':len(gs),'macro_MAE':{k:float(np.mean([r[k] for r in gs])) for k in pred},'M1_minus_M0_min':float(delta.min()),'M1_minus_M0_median':float(np.median(delta)),'M1_minus_M0_max':float(delta.max()),'components_improved':int((delta<0).sum()),'components_worse':int((delta>0).sum()),'components_tie':int((delta==0).sum()),'per_component':gs,'boundary':'descriptive sensitivity across observed groups, not CI or independent reviewers'}
 out['limitations']=['Actual paired subjective and physical reference from external field-study database supports an exploratory convergent/discriminant/predictive-among-unseen-study check, not validated physical sensor calibration or native I²E instrument. The vote is self-report, not direct measurement of subjective experience mechanism, and no native I²E signals exist here.','No subject-level identity predictors or personal-demographic fields read; conservative study component splits cannot authenticate no same participant across distinct publications. 7-day weather mean and broad context do not demonstrate individual memory, institutional history or causal mechanism.','Complete-case QA subset can be selective; historical data already exist, no prior independent preregistration or confirmation. No temporal prediction, intervention, causal SFT/MIHM, universal thermal comfort, calibrated MOP-H/PHI_H or The Felt World claims.','Measured indoor outcomes, contextual values and calculated PMV share dependencies; PMV is an existing structured comparator, not independent ground truth. Vote is observed contemporaneously per dataset methodology, metrology traceability, questionnaire harmonization and bias not independently certified.','Fold and group differences retained even if adverse; no population CI, no external reviewer or SFI canonical write. No raw respondent records, identifiers, or fitted models stored in deliverable.']
 print(json.dumps(out,indent=2,ensure_ascii=False,allow_nan=False))
if __name__=='__main__':main()
