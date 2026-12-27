import json,collections,statistics,re,math
d=json.load(open('/tmp/sfi-ll84-exchange/source_strict.json'))
def positive(r,k):
 try:
  f=float(r[k].replace(',',''));return f if f>0 and math.isfinite(f) else None
 except:return None
groups=collections.defaultdict(list)
for r in d:groups[(r.get('property_id'),r.get('report_year'))].append(r)
ids=set(i for i,y in groups)
reasons=collections.Counter();pairs=[]
for i in sorted(ids):
 a,b=groups.get((i,'2023'),[]),groups.get((i,'2024'),[])
 if len(a)!=1 or len(b)!=1: reasons['not exactly one row per year']+=1;continue
 a,b=a[0],b[0]
 if not(re.fullmatch(r'\d{7}',a.get('nyc_building_identification','')) and a.get('nyc_building_identification')==b.get('nyc_building_identification')):reasons['invalid or changing BIN']+=1;continue
 if any(r.get('parent_property_id')!='Not Applicable: Standalone Property' or r.get('metered_areas_energy')!='Whole Property' or r.get('metered_areas_water')!='Whole Property' or r.get('estimated_values_energy')!='No' or r.get('alert_energy_meter_has_less')!='Ok' or r.get('estimated_values_water')!='No' or r.get('alert_water_meter_has_less')!='Ok' for r in [a,b]):reasons['meter scope/water QA/standalone not met']+=1;continue
 x,y=positive(a,'largest_property_use_type_1'),positive(b,'largest_property_use_type_1')
 if x is None or y is None or abs(y/x-1)>.01 or a.get('occupancy')!=b.get('occupancy') or not positive(a,'occupancy'):reasons['area or occupancy mismatch']+=1;continue
 fields=['site_energy_use_kbtu','water_use_all_water_sources','total_location_based_ghg']
 aa,bb=[positive(a,k) for k in fields],[positive(b,k) for k in fields]
 if None in aa+bb:reasons['measurement missing or nonpositive']+=1;continue
 pairs.append((a['nyc_building_identification'],aa,bb))
# ensure one property per physical BIN across both years
freq=collections.Counter(x[0] for x in pairs);p=[x for x in pairs if freq[x[0]]==1]
reasons['duplicate building across eligible properties']=len(pairs)-len(p)
changes=[tuple((b/a-1)*100 for a,b in zip(aa,bb)) for _,aa,bb in p]
# Direction with +/-5% descriptive tolerance; not calibration uncertainty
cat=collections.Counter(('down' if e<=-5 else 'up' if e>=5 else 'within','down' if w<=-5 else 'up' if w>=5 else 'within') for e,w,g in changes)
total=[sum(x[1][i] for x in p) for i in range(3)], [sum(x[2][i] for x in p) for i in range(3)]
result={'eligible_properties':len(ids),'exclusion_counts':dict(reasons),'matched_unique_BIN':len(p),'direction_5percent':{' / '.join(x):v for x,v in cat.items()},'median_percent_change':[statistics.median(x[i] for x in changes) for i in range(3)],'matched_totals_2023_2024':total,'earth_units':['site energy kBtu','all water kgal','location-based GHG metric tonnes CO2e (derived, not independent)'],'energy_decrease_5pct_count':sum(e<=-5 for e,w,g in changes),'energy_decrease_and_water_increase_5pct_count':sum(e<=-5 and w>=5 for e,w,g in changes),'energy_decrease_and_GHG_increase_5pct_count':sum(e<=-5 and g>=5 for e,w,g in changes)}
result['sensitivity']={}
for t in (2,5,10):
    n=sum(e<=-t for e,w,g in changes)
    opposed=sum(e<=-t and w>=t for e,w,g in changes)
    result['sensitivity'][str(t)]={'energy_down':n,'water_up_with_energy_down':opposed,'opposed_share':opposed/n if n else None,'both_down':sum(e<=-t and w<=-t for e,w,g in changes),'water_within':sum(e<=-t and -t<w<t for e,w,g in changes)}
print(json.dumps(result,indent=2));json.dump(result,open('/tmp/sfi-ll84-exchange/result_strict.json','w'),indent=2)
