import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import * as core from './coreIndicators';
import * as math from './math';
import * as phi from './mihm/phiContract';

const row={captured_at:'2026-12-26T12:00:00Z',ihg:.72,nti:.81,ldi:.14,wsv:.9,source_status:'observed',warnings:[],domain_breakdown:[{value:.9}]};
const state={generatedAt:'2026-12-27T12:00:00Z',signalState:{value:'99%',status:'observed'},frictionLevel:{value:'5%',status:'stable'},sfiIndex:{value:'85'},nodes:[{id:'world-vector',intensity:.99,state:'active'},{id:'sfi-hq',intensity:.95,state:'active'},{id:'field',intensity:.85,state:'active'}],warnings:[]};
function load(path:string,deps:Record<string,unknown>){
  const module={exports:{}};
  const code=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  new Function('require','module','exports',code)((id:string)=>{if(!(id in deps))throw Error('unexpected dependency:'+id);return deps[id];},module,module.exports);
  return module.exports as Record<string,any>;
}
function fixture(){
  let connects=0,writes=0,events=0,reads=0;
  const selections:string[]=[];
  const query:any={select:(columns:string)=>{selections.push(columns);return query},not:()=>query,order:()=>query,limit:()=>query,gte:()=>query,lte:()=>query,
    maybeSingle:async()=>({data:{...row},error:null}),insert:async()=>{writes++;return {error:null}},
    then:(r:any)=>Promise.resolve({data:[{...row}],error:null}).then(r)};
  const base:Record<string,unknown>={
    'server-only':{},
    '@/integrations/supabase/server':{createServiceSupabaseClient:()=>{connects++;return {from:(table:string)=>{assert.equal(table,'sfi_indicator_snapshots');reads++;return query;}}}},
    '@/memory/epistemicEventWriter':{emitEpistemicEvent:async()=>{events++;return {ok:true}}},
    './coreIndicators':core,
    '@/methods/math':math,
    './phiContract':phi,
    'next/server':{NextResponse:{json:(body:unknown,init:unknown)=>({body,init})}},
  };
  return {base,counts:()=>({connects,writes,events,reads}),selections};
}

test('actual indicator writer abstains before DB/telemetry even when legacy numeric inputs and status look complete',async()=>{
  const f=fixture();const m=load('src/methods/indicatorSnapshot.ts',f.base);
  const result=await m.persistIndicatorSnapshot(state,[{value:.9}]);
  assert.equal(result.ok,false);
  assert.equal(result.error,'institutional_indicator_snapshot_measurement_admission_withheld');
  assert.equal(result.persisted,false);
  assert.equal(result.measurementAdmission,'WITHHELD_NO_ADMITTED_INSTITUTIONAL_MEASUREMENT');
  assert.deepEqual(f.counts(),{connects:0,writes:0,events:0,reads:0});
});

test('actual 24h comparison cannot reuse even observed archive composite as an admitted baseline',async()=>{
  const f=fixture();const m=load('src/methods/indicatorSnapshot.ts',f.base);
  assert.equal(await m.readSnapshotNear24hAgo(),null);
  assert.deepEqual(f.counts(),{connects:0,writes:0,events:0,reads:0});
});

test('actual institutional Phi reader preserves recorded clock/status but withholds numbers and regime',async()=>{
  const f=fixture();const m=load('src/methods/indicatorSnapshot.ts',f.base);
  const state=await load('src/methods/mihm/institutionalPhiState.ts',{...f.base,'@/methods/indicatorSnapshot':m}).readInstitutionalPhiState();
  assert.equal(state.status,'DEGRADED');assert.equal(state.metrics,null);assert.equal(state.wsv,null);
  assert.equal(state.observedAt,row.captured_at);assert.equal(state.sourceStatus,row.source_status);
  assert.ok(state.warnings.includes('institutional_indicator_snapshot_measurement_admission_withheld'));
  assert.deepEqual(f.selections,['captured_at,source_status,warnings']);
  assert.equal(f.counts().writes,0);
});

test('actual global metrics API counts archived rows without turning status-only composite into a statistic',async()=>{
  const f=fixture();const m=load('src/methods/indicatorSnapshot.ts',f.base);
  const {body}=await load('src/app/api/global-metrics/route.ts',{...f.base,'@/methods/indicatorSnapshot':m}).GET();
  assert.equal(body.globalAverageIHG,null);assert.equal(body.globalVolatility,null);assert.equal(body.sampleSize,0);assert.equal(body.totalReadings,1);
  assert.equal(body.sourceStatus,'withheld');assert.equal(body.recordedSourceStatus,'observed');
  assert.equal(body.evidenceLevel,'no_admissible_measurements');
  assert.deepEqual(f.selections,['captured_at,source_status']);
  assert.equal(f.counts().writes,0);
});
