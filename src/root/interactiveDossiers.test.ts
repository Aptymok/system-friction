import test from 'node:test';
import assert from 'node:assert/strict';
import {readInteractiveCaseDossier} from './interactiveDossiers';

type Row = Record<string,unknown>;
const ref=(id:string)=>({id,version:'1.0',hash:'a'.repeat(64)});
const cutoff='2026-11-21T05:18:02Z';
const end='2026-11-28T05:00:00Z';
const target='2026-11-25T05:00:00Z';
const source=(id:string,sourceType:string):Row=>({id,case_id:'case',tenant_id:'tenant',object_kind:'SOURCE',canonical_ref:ref(id),payload:{sourceType},created_at:cutoff});
const hypothesis:Row={id:'h',case_id:'case',tenant_id:'tenant',object_kind:'HYPOTHESIS',canonical_ref:ref('h'),
  source_refs:[ref('archive')],created_at:'2026-11-21T05:21:04.199643+00:00',payload:{
    contract:'SFI-MIHM-P4-FALSIFIABLE-CANDIDATE-1.0',targetAt:target,hypothesis:'Compare fixed baselines',
    groundTruthSource:'https://data.cityofnewyork.us/resource/erm2-nwe9.json',groundTruthQuery:"borough='MANHATTAN'",
    sourceSampleAsOf:'2026-09-30',predictionTargetDate:'2026-11-24',verificationNoEarlierThan:end,externalIntervention:false,
  }};
const testCase=(serviceProfileId='SERVICE_OBSERVABILITY',mode='PROSPECTIVE'):Row=>({
  id:'case',tenant_id:'tenant',project_id:null,service_profile_id:serviceProfileId,temporal_window:{mode,cutoff,end},status:'OPEN',
});

function fakeDb(caseRow:Row,objectRows:Row[],count:number|null=objectRows.length) {
  const calls:{table:string;method:string;args:unknown[]}[]=[];
  const results:Record<string,{data:unknown;error:null;count?:number|null}>={
    sfi_cases:{data:caseRow,error:null},
    sfi_case_objects:{data:objectRows,error:null,count},
    sfi_case_reports:{data:[],error:null},
  };
  const db={from(table:string) {
    const result=results[table];
    if(!result)throw new Error('Unexpected read '+table);
    const builder={
      select(...args:unknown[]){calls.push({table,method:'select',args});return builder;},
      eq(...args:unknown[]){calls.push({table,method:'eq',args});return builder;},
      is(...args:unknown[]){calls.push({table,method:'is',args});return builder;},
      order(...args:unknown[]){calls.push({table,method:'order',args});return builder;},
      async maybeSingle(){return result;},
      then(resolve:(value:unknown)=>unknown,reject?:(reason:unknown)=>unknown){return Promise.resolve(result).then(resolve,reject);},
    };
    return builder;
  }};
  return {db:db as unknown as Parameters<typeof readInteractiveCaseDossier>[1],calls};
}

test('ROOT dossier projects native P4 source requirements and canonical reference provenance',async()=>{
  const objects=[source('archive','PUBLIC_ARCHIVED_DAILY_PANEL'),hypothesis,{...source('r','OFFICIAL_PUBLIC_DATA_API'),object_kind:'RECORD'}];
  const {db,calls}=fakeDb(testCase(),objects);
  const dossier=await readInteractiveCaseDossier('case',db);
  assert.deepEqual(dossier.objects,objects);
  assert.equal(dossier.caseRecord.id,'case');
  assert.deepEqual(dossier.readiness.requiredSources,['PUBLIC_ARCHIVED_DAILY_PANEL','OFFICIAL_PUBLIC_DATA_API']);
  assert.deepEqual(dossier.readiness.missingSources,['OFFICIAL_PUBLIC_DATA_API']);
  assert.equal(dossier.readiness.sourceCoverage,0.5);assert.equal(dossier.readiness.readyForAnalysis,false);
  assert.equal(dossier.sourceProtocolReadiness.protocolStatus,'CASE_CONTRACT_DEFINED');
  assert.equal(dossier.sourceProtocolReadiness.sourceProtocolRef,'h');
  assert.equal(dossier.sourceProtocolReadiness.boundary,'SOURCE_TYPES_PRESENT_NOT_ACCEPTED_EVIDENCE_OR_ROOT_AUTHORITY');
  assert(calls.some(call=>call.table==='sfi_case_objects'&&call.method==='select'&&
    (call.args[1] as {count?:string}|undefined)?.count==='exact'));
  assert(calls.some(call=>call.table==='sfi_case_objects'&&call.method==='eq'&&call.args.join(':')==='tenant_id:tenant'));
});

test('ROOT dossier resolves existing CUSTOM_RESEARCH source protocol; typed but missing required source is not ready',async()=>{
  const types=['GOVERNMENT_TECHNICAL_REPORT','INDEPENDENT_MEASURED_PUMPING_SERIES'];
  const objects=[source('technical',types[0]),{id:'protocol',case_id:'case',tenant_id:'tenant',object_kind:'RECORD',canonical_ref:ref('protocol'),created_at:cutoff,payload:{
    contract:'SFI-CASE-SOURCE-PROTOCOL-1.0',requiredSourceTypes:types,caseCutoff:cutoff,observationMode:'READ_ONLY',question:'source protocol'
  }}];
  const {db}=fakeDb(testCase('CUSTOM_RESEARCH','RETROLONGITUDINAL'),objects);
  const dossier=await readInteractiveCaseDossier('case',db);
  assert.deepEqual(dossier.readiness.requiredSources,types);
  assert.deepEqual(dossier.readiness.missingSources,[types[1]]);
  assert.equal(dossier.readiness.readyForAnalysis,false);
});

test('ROOT dossier rejects truncated or uncounted object lists instead of reporting complete source coverage',async()=>{
  const objects=[source('t','TICKETS'),source('a','ASSETS'),source('s','SLA_RECORDS')];
  for(const count of [objects.length+1,null]){
    const {db}=fakeDb(testCase('SERVICE_OBSERVABILITY','LONGITUDINAL'),objects,count);
    await assert.rejects(readInteractiveCaseDossier('case',db),/SFI_CASE_OBJECT_LIST_INCOMPLETE/);
  }
  const {db}=fakeDb(testCase('SERVICE_OBSERVABILITY','LONGITUDINAL'),objects,objects.length);
  const dossier=await readInteractiveCaseDossier('case',db);
  assert.deepEqual(dossier.readiness.requiredSources,['TICKETS','ASSETS','SLA_RECORDS']);
  assert.equal(dossier.readiness.readyForAnalysis,true);
});

test('ROOT dossier rejects missing case cutoff and foreign case or tenant object despite complete count',async()=>{
  const {db}=fakeDb({...testCase(),temporal_window:{mode:'PROSPECTIVE',end}},[hypothesis]);
  await assert.rejects(readInteractiveCaseDossier('case',db),/SFI_CASE_CORRUPT_TEMPORAL_WINDOW/);
  for(const row of [{...hypothesis,tenant_id:'other'},{...hypothesis,case_id:'other'}]){
    const {db}=fakeDb(testCase(),[row]);
    await assert.rejects(readInteractiveCaseDossier('case',db),/SFI_CASE_OBJECT_LIST_INCOMPLETE/);
  }
});
