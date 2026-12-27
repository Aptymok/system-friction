import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as registry from '../../spect/source-registry';
import * as aggregator from '../../spect/vector-aggregator';
import * as contract from '../../spect/vector-contract';
import {buildObservatoryGoldDegradedState} from '../gold/observatoryGoldDegradedState';
const time='2026-12-26T20:00:00Z';
const source={key:'unregistered_manual',domain:'CULTURAL',mihm_var:'CULTURAL',layer:'ATTENTION',status:'ACTIVE',value:0.9,trust:0.9};
const sample={observed_at:time,created_at:time,source_state:'observed',confidence:.8,wsi:.9,nti:.8,ingest_mode:'manual',sources:[source]};
const history={data:[sample,sample,sample],readPlane:'SUPABASE',primaryDiagnostic:null,cache:null};
const native=[{sourceId:'economy_worldbank_public',nativeValue:2.2,nativeUnit:'percent change'}];
const store={getWorldSpectPublicHistoryRead:async()=>history,getLatestWorldSpectSnapshotRead:async()=>({data:sample,readPlane:'SUPABASE'}),readWorldSpectContextAtCutoff:async()=>({status:'RECORDED_NATIVE_CONTEXT_ONLY',sources:native,pressure:null,snapshotId:'fixture-id',snapshotHash:'fixture-hash',observedAt:time})};
const base=buildObservatoryGoldDegradedState({generatedAt:time});
// Compile the actual module; replace only external IO with explicit fixture responses.
function load(path:string,extra:Record<string,unknown>={}){
 const module={exports:{}};
 const deps:Record<string,unknown>={'@/world/spect/snapshotStore':store,'@/world/spect/source-registry':registry,'@/world/spect/vector-aggregator':aggregator,'@/world/spect/vector-contract':contract,'@/world/observatory/gold/observatoryGoldAdapter':{readObservatoryGoldState:async()=>base},'next/server':{NextResponse:{json:(body:unknown)=>body}},'server-only':{},'@/integrations/supabase/server':{createServiceSupabaseClient:()=>({from:()=>({select:()=>({order:()=>({limit:()=>({maybeSingle:async()=>({data:sample,error:null})})})})})})},...extra};
 const output=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',output)((id:string)=>{if(!(id in deps))throw Error('unexpected dependency:'+id);return deps[id];},module,module.exports);
 return module.exports as Record<string,any>;
}
test('actual trend handler never counts stored rows as usable pressure without admission',async()=>{const m=load('src/app/api/worldspect/trend/route.ts');const t=await m.GET(new Request('https://example.org/api/worldspect/trend?debug=1'));assert.equal(t.sample_count,0);assert.equal(t.stored_snapshot_count,3);assert.equal(t.trend_quality,'missing');assert(t.domains.every((d:any)=>d.current_value===null));});
test('actual timeline keeps stored frames but never reconstructs pressure from unadmitted raw scores',async()=>{const m=load('src/world/observatory/public/worldSnapshotTimeline.ts');const t=await m.readPublicWorldSnapshotTimeline();assert.equal(t.frames.length,3);assert(t.frames.every((f:any)=>f.wsi===null&&f.nti===null&&f.vectors.every((v:any)=>v.value===null&&v.sourceCount===0)));});
test('actual public Observatory state withholds all pressure, not zero, LOW or high persistence; retains native context and frame count',async()=>{const m=load('src/world/observatory/public/readPublicObservatoryState.ts');const s=await m.readPublicObservatoryState();assert.equal(s.wsv.globalIndex,null);assert.equal(s.wsv.tension,null);assert.equal(s.dailyReading.tensionIndex,null);assert.equal(s.dailyReading.stability,null);assert.equal(s.longitudinal.sampleCount,0);assert.equal(s.longitudinal.storedFrameCount,3);assert.deepEqual(s.nativeContext.sources,native);assert(s.vectors.every((v:any)=>v.value===null&&!v.active));assert(!s.explanation.body.includes('persistencia elevada'));});
test('actual ScoreFriction read and object contrast abstain without dropping valid object-local metrics',async()=>{const read=load('src/methods/scorefriction/worldspect-convergence.ts');const s=await read.readScoreFrictionWorldspect('case-1');assert.equal(s.data,null);assert.equal(s.status,'worldspect_pressure_withheld');assert.deepEqual(s.nativeContext.sources,native);const contrast=load('src/methods/scorefriction/object-world-contrast.ts',{'./worldspect-convergence':read});const result=await contrast.scoreObjectAgainstWorld({object:{semanticText:'sample text'},vectors:{},selectedDomain:'CULTURAL',generationRequested:'strategy'});assert.equal(result.worldContrast.frictionScore,null);assert.equal(result.worldContrast.alignment,null);assert.equal(result.lens.worldWsi,null);assert.equal(result.lens.worldNti,null);assert.equal(result.objectMetrics.density,11/12000);assert(result.generationOptions.every((o:any)=>!o.enabled));});
