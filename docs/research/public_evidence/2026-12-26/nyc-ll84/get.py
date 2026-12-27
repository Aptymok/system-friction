import urllib.request as u, urllib.parse as p, hashlib,datetime,pathlib,json,collections
cols='report_year,property_id,parent_property_id,nyc_borough_block_and_lot,nyc_building_identification,primary_property_type,number_of_buildings,occupancy,metered_areas_energy,metered_areas_water,largest_property_use_type_1,site_energy_use_kbtu,water_use_all_water_sources,estimated_values_energy,alert_energy_meter_has_less,estimated_values_water,alert_water_meter_has_less,total_location_based_ghg,electricity_use_grid_purchase_1,natural_gas_use_therms_'
where="report_year in (2023,2024) AND primary_property_type='Multifamily Housing' AND nyc_borough_block_and_lot like '1%' AND number_of_buildings=1"
url='https://data.cityofnewyork.us/resource/5zyy-y8am.json?'+p.urlencode({'$select':cols,'$where':where,'$order':'property_id,report_year', '$limit':50000})
data=u.urlopen(url,timeout=100).read();pathlib.Path('/tmp/sfi-ll84-exchange/source_strict.json').write_bytes(data)
d=json.loads(data); print(url,datetime.datetime.now(datetime.timezone.utc).isoformat(),len(data),hashlib.sha256(data).hexdigest(),len(d))
for k in ['metered_areas_energy','metered_areas_water','estimated_values_energy','alert_energy_meter_has_less','estimated_values_water','alert_water_meter_has_less','parent_property_id','occupancy']:print(k,collections.Counter(x.get(k) for x in d).most_common(8))
print('year',collections.Counter(x.get('report_year') for x in d))
