import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { getCurrentUniversalClosureRecommendation, hasVerifiedLatestUniversalReturnCalibration } from './universalCalibrationState';

type Event = { event_id: string; event_name: string; payload: Record<string, unknown>; lineage?: string[] };
const source = readFileSync('src/core/cycle/universalSignalCycle.ts', 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

const lifecycleOpening: Event = { event_id: 'opening-1', event_name: 'SFI_UNIVERSAL_CYCLE_OPENED', payload: { cycleId: 'qa-cycle', tenantId: 'qa', objectKey: 'qa-object' } };
async function readHistory(events: Event[], withOpening = true) {
  if (withOpening) events = [lifecycleOpening, ...events];
  const query = { select: () => query, or: () => query, order: () => query,
    range: async (from: number, to: number) => ({ data: events.slice(from, to + 1), error: null }) };
  const exports: Record<string, any> = {};
  vm.runInNewContext(compiled, { exports, require: (id: string) => {
    if (id === '@/integrations/supabase/server') return { createServiceSupabaseClient: () => ({ from: () => query }) };
    if (id === '@/core/cycle/universalCalibrationState') return { hasVerifiedLatestUniversalReturnCalibration };
    // All other dependencies are deliberately inert. Reading must not execute agents or write.
    return new Proxy({}, { get: () => () => { throw new Error(`Unexpected dependency call: ${id}`); } });
  } });
  return exports.readUniversalCycleHistory('qa-cycle');
}

const returned = (id = 'return-1'): Event => ({ event_id: id, event_name: 'SFI_UNIVERSAL_RETURN_RECORDED', payload: {} });
const contrasted = (status = 'CONTRAST_RECORDED', returnId = 'return-1', extra: Record<string, unknown> = {}): Event => ({
  event_id: 'contrast-1', event_name: 'SFI_UNIVERSAL_RETURN_CONTRASTED', lineage: [returnId, 'evidence-1'],
  payload: { contract: 'SFI-RETURN-CONTRAST-1.3', primaryHypothesis: { confidence: 0.4 }, priorConfidence: 0.4, updatedConfidence: 0.8, predictions: ['prediction'], discriminatingObservations: ['measure'], expectedSignals: ['expected'], contradictionSignals: ['contradiction'], observationWindows: ['T+1'], calibrationStatus: status, classification: 'CONFIRMED', returnTraceability: 'VERIFIED_EVIDENCE_LINKED', returnEvidenceRefs: ['evidence-1'], ...extra },
});
const recommended = (contrastId = 'contrast-1', id = 'recommendation-1'): Event => ({
  event_id: id, event_name: 'SFI_UNIVERSAL_CLOSURE_RECOMMENDED', lineage: [contrastId], payload: {},
});
const denied = (id = 'denial-1'): Event => ({ event_id: id, event_name: 'SFI_UNIVERSAL_REPORT_DENIED_BY_USER', payload: {} });
const closed = (): Event => ({ event_id: 'closed', event_name: 'SFI_UNIVERSAL_CYCLE_CLOSED', payload: {} });

test('history without a persisted opening does not project an open or advanced lifecycle', async () => {
  for (const events of [[], [{event_id:'bad-opening',event_name:'SFI_UNIVERSAL_CYCLE_OPENED',payload:{cycleId:'qa-cycle'}}], [{event_id:'orphan-result',event_name:'SFI_STRUCTURED_ANALYSIS_RESULT_RECEIVED',payload:{}}], [returned(), contrasted(), closed()]]) {
    const history = await readHistory(events, false);
    assert.equal(history.state, 'UNOPENED');
    assert.equal(history.opened, null);
    assert.equal(history.events.length, events.length, 'legacy evidence remains readable');
  }
});

test('failed contrasts never promote RETURN to CALIBRATED', async () => {
  for (const status of ['PREDICTION_MISSING', 'DISCRIMINATING_SIGNALS_MISSING', 'RETURN_EVIDENCE_VALIDATION_DEGRADED', 'RETURN_EVIDENCE_UNLINKED', 'RETURN_EVIDENCE_UNVERIFIED', 'REQUIRES_REVIEW']) {
    const result = await readHistory([returned(), contrasted(status)]);
    assert.equal(result.state, 'RETURN_RECORDED', status);
    assert.equal(result.returnContrasts.length, 1, 'failed contrast remains reconstructible');
  }
});

test('linked successful contrast of latest RETURN projects CALIBRATED', async () => {
  for (const classification of ['CONFIRMED', 'PARTIAL', 'CONTRADICTED']) {
    assert.equal((await readHistory([returned(), contrasted('CONTRAST_RECORDED', 'return-1', { classification })])).state, 'CALIBRATED');
  }
});

test('legacy or internally inconsistent contrasts do not imply calibration', async () => {
  for (const extra of [{ calibrationStatus: undefined }, { contract: 'SFI-RETURN-CONTRAST-1.1' }, { primaryHypothesis: {} }, { updatedConfidence: null }, { discriminatingObservations: [] }, { classification: 'INCONCLUSIVE' }, { classification: 'UNKNOWN' }, { returnTraceability: 'UNLINKED_OBSERVATION' }, { returnEvidenceRefs: [] }]) {
    assert.equal((await readHistory([returned(), contrasted('CONTRAST_RECORDED', 'return-1', extra)])).state, 'RETURN_RECORDED');
  }
});

test('a later RETURN requires its own contrast', async () => {
  assert.equal((await readHistory([returned(), contrasted(), returned('return-2')])).state, 'RETURN_RECORDED');
});

test('an unlinked or prematurely ordered contrast cannot calibrate a RETURN', async () => {
  assert.equal((await readHistory([returned(), contrasted('CONTRAST_RECORDED', 'other-return')])).state, 'RETURN_RECORDED');
  assert.equal((await readHistory([contrasted(), returned()])).state, 'RETURN_RECORDED');
  assert.equal((await readHistory([contrasted()])).state, 'OPEN');
});

test('latest linked contrast supersedes an earlier successful contrast without deleting it', async () => {
  const result = await readHistory([returned(), contrasted(), { ...contrasted('REQUIRES_REVIEW'), event_id: 'contrast-2' }]);
  assert.equal(result.state, 'RETURN_RECORDED');
  assert.equal(result.returnContrasts.length, 2);
});

test('descriptive analysis does not enter AWAITING_RETURN when opening declares it optional', async()=>{
  const opened={...lifecycleOpening,payload:{...lifecycleOpening.payload,returnPolicy:{contract:'SFI-RETURN-REQUIREMENT-1.0',closureClass:'DESCRIPTIVE_DELIMITED',required:false}}};
  const result=await readHistory([opened,{event_id:'run',event_name:'SFI_UNIVERSAL_COGNITIVE_CYCLE_EXECUTED',payload:{}}],false);
  assert.equal(result.state,'OPEN');
});
test('existing OPEN, AWAITING_RETURN and CLOSED projections retain their meanings', async () => {
  assert.equal((await readHistory([])).state, 'OPEN');
  assert.equal((await readHistory([{ event_id: 'run', event_name: 'SFI_UNIVERSAL_COGNITIVE_CYCLE_EXECUTED', payload: {} }])).state, 'AWAITING_RETURN');
  assert.equal((await readHistory([returned(), contrasted('PREDICTION_MISSING'), { event_id: 'closed', event_name: 'SFI_UNIVERSAL_CYCLE_CLOSED', payload: {} }])).state, 'CLOSED');
});


test('closure recommendation is current only for the verified latest RETURN contrast', () => {
  const events = [returned(), contrasted(), recommended()];
  assert.equal(getCurrentUniversalClosureRecommendation(events)?.event_id, 'recommendation-1');
});

test('denial, later RETURN, replacement contrast and closure invalidate stale recommendations', () => {
  assert.equal(getCurrentUniversalClosureRecommendation([returned(), contrasted(), recommended(), denied()]), null);
  assert.equal(getCurrentUniversalClosureRecommendation([returned(), contrasted(), recommended(), returned('return-2')]), null);

  const contrast2 = { ...contrasted('CONTRAST_RECORDED'), event_id: 'contrast-2' };
  assert.equal(getCurrentUniversalClosureRecommendation([returned(), contrasted(), recommended(), contrast2]), null);
  assert.equal(
    getCurrentUniversalClosureRecommendation([returned(), contrasted(), recommended(), contrast2, recommended('contrast-2', 'recommendation-2')])?.event_id,
    'recommendation-2',
  );
  assert.equal(getCurrentUniversalClosureRecommendation([returned(), contrasted(), recommended(), closed()]), null);
});

test('a post-denial revised contrast requires a new linked recommendation', () => {
  const contrast2 = { ...contrasted('CONTRAST_RECORDED'), event_id: 'contrast-2' };
  const base = [returned(), contrasted(), recommended(), denied(), contrast2];
  assert.equal(getCurrentUniversalClosureRecommendation(base), null);
  assert.equal(
    getCurrentUniversalClosureRecommendation([...base, recommended('contrast-2', 'recommendation-2')])?.event_id,
    'recommendation-2',
  );
});

// This isolated SQL integration exercises the gateway and the existing
// autonomous continuation against the actual append-only ledger / RPC.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

test('O05: shared gateway and autonomous RETURN, closure, learning and preregistration gates on real isolated SQL', async () => {
  const db = new PGlite({ extensions: { pgcrypto } });
  const nodeRequire = createRequire(import.meta.url);
  let modelCalls = 0;
  const tenant = 'test-o05';
  const projectId=randomUUID(), projectTenantId=randomUUID(), subjectId=randomUUID();
  try {
    await db.exec('create extension pgcrypto; create role anon; create role authenticated; create role service_role;');
    await db.exec(readFileSync('supabase/migrations/20260527082000_create_epistemic_events.sql', 'utf8'));
    await db.exec('alter table epistemic_events add column actor_id text, add column node_id uuid;');
    await db.exec('create table sfi_tenants(id uuid primary key,status text); create table sfi_projects(id uuid primary key,tenant_id uuid,status text,attractor_ref jsonb); create table sfi_tenant_members(tenant_id uuid,user_id uuid,role text,status text);');
    await db.query('insert into sfi_tenants values ($1,$2)',[projectTenantId,'ACTIVE']);
    await db.query('insert into sfi_projects values ($1,$2,$3,$4)',[projectId,projectTenantId,'ACTIVE',JSON.stringify({id:'test-attractor'})]);
    await db.query('insert into sfi_tenant_members values ($1,$2,$3,$4)',[projectTenantId,subjectId,'OWNER','ACTIVE']);
    await db.exec(readFileSync('supabase/migrations/20261014193000_mem002_atomic_epistemic_append.sql', 'utf8'));

    // A transport adapter only: every operation executes SQL against the
    // original migration; actual event writer, history, gate and route run.
    const client = {
      async rpc(name: string, args: Record<string, unknown>) {
        assert.equal(name, 'sfi_append_epistemic_event_v2');
        const types = ['text','text','text','text','text','jsonb','text','uuid','numeric','jsonb','text','text[]','text','timestamptz','jsonb','text','boolean'];
        const values = Object.values(args).map((value,i) => types[i] === 'jsonb' ? JSON.stringify(value) : value);
        try {
          const result = await db.query<{receipt: unknown}>('select sfi_append_epistemic_event_v2('+types.map((t,i)=>'$'+(i+1)+'::'+t).join(',')+') as receipt', values);
          return {data:result.rows[0].receipt,error:null};
        } catch (error) { return {data:null,error:{message:String(error)}}; }
      },
      from(table: string) {
        assert.ok(['epistemic_events','sfi_projects','sfi_tenants','sfi_tenant_members'].includes(table));
        const filters: string[] = [], params: unknown[] = [];
        let ascending = true, max = 5000, offset = 0, single = false;
        const column = (key: string) => key.startsWith('payload->>') ? "payload->>'"+key.slice(10)+"'" : '"'+key+'"';
        const parameter = (value: unknown) => { params.push(value); return '$'+params.length; };
        const query: any = {
          select: () => query,
          eq: (key: string,value: unknown) => { filters.push(column(key)+'='+parameter(value)); return query; },
          lte: (key:string,value:unknown)=>{filters.push(column(key)+'<='+parameter(value));return query;},
          in: (key: string,values: unknown[]) => { filters.push(column(key)+' in ('+values.map(parameter).join(',')+')'); return query; },
          or: (value: string) => { filters.push('('+value.split(',').map(entry=>{const [key,...rest]=entry.split('.eq.'); return column(key)+'='+parameter(rest.join('.eq.'));}).join(' or ')+')'); return query; },
          order: (_key: string,options: {ascending: boolean}) => { ascending=options.ascending; return query; },
          limit: (n: number) => { max=n; return query; },
          range: (from: number,to: number) => { offset=from;max=to-from+1;return query; },
          maybeSingle: () => { single=true;return query; },
          then: (done: (value: unknown)=>unknown, fail: (error: unknown)=>unknown) =>
            db.query(table!=='epistemic_events' ? 'select * from '+table+(filters.length?' where '+filters.join(' and '):'')+' limit '+max+' offset '+offset : 'select *, to_char(created_at at time zone ' + "'UTC'" + ' , ' + "'YYYY-MM-DD\"T\"HH24:MI:SS.US'" + ' ) || ' + "'+00:00'" + ' as created_at, to_char(occurred_at at time zone ' + "'UTC'" + ' , ' + "'YYYY-MM-DD\"T\"HH24:MI:SS.US'" + ' ) || ' + "'+00:00'" + ' as occurred_at from epistemic_events'+(filters.length?' where '+filters.join(' and '):'')+' order by sequence '+(ascending?'asc':'desc')+' limit '+max+' offset '+offset,params)
              .then(r=>{const rows=r.rows.map(v=>Object.fromEntries(Object.entries(v as Record<string,unknown>).map(([k,x])=>[k,x instanceof Date?x.toISOString():x])));return {data:single?rows[0]??null:rows,error:null};}, e=>({data:null,error:{message:String(e)}})).then(done,fail),
        };
        return query;
      },
    };
    const mocks: Record<string,unknown> = {
      'server-only': {},
      '@/integrations/supabase/server': {createServiceSupabaseClient:()=>client},
      '@/integrations/ai/providerRouter': {runLlmTask:async()=>{modelCalls++;return {ok:true,result:'{"classification":"CONFIRMED","reason":"test observation","confidence":0.6}',provider:'isolated-test',model:'fixture',warnings:[]};}},
      'next/server': {NextResponse:{json:(body:unknown,options: {status?:number}={})=>({body,status:options.status??200})}},
      '@/integrations/auth/externalAuth': {authorizeExternalRequest:()=>({credential:{tenantId:tenant,authMethod:'oauth',subjectId}}),externalActor:()=> 'test-root',externalAuthError:()=>({})},
    };
    const real = new Set([
      'src/core/case-platform/caseProjectAssignment.ts','src/core/case-platform/caseIntakeResolver.ts','src/core/cycle/universalSignalCycle.ts','src/core/cycle/universalEmpiricalContinuation.ts',
      'src/core/cycle/universalClosure.ts','src/core/cycle/universalCalibrationState.ts',
      'src/core/cycle/universalReturnContrastIdempotency.ts','src/core/validation/explicitUtcInstant.ts','src/memory/amv/universalLearningQuarantine.ts',
      'src/memory/events/eventStore.ts','src/memory/events/atomicAppend.ts','packages/events/src/schema.ts',
      'src/app/api/external/v1/signal/route.ts','src/app/api/external/v1/result/route.ts','src/app/api/external/v1/execution-contract/route.ts','src/core/operational/common.ts','src/integrations/mcp/authenticatedGatewayProjection.ts','src/core/cognitive-twin/adaptiveLearningContext.ts',
    ].map(p=>resolve(p)));
    const cache = new Map<string,any>();
    function load(file: string): any {
      const full=resolve(file);
      if(cache.has(full))return cache.get(full);
      const exports: any={};cache.set(full,exports);
      const code=ts.transpileModule(readFileSync(full,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
      vm.runInNewContext(code,{URL,exports,require:(id: string)=>{
        if(Object.hasOwn(mocks,id))return mocks[id];
        if(id==='crypto'||id==='node:crypto'){const crypto=nodeRequire(id);return {...crypto,default:crypto};}
        const base=id.startsWith('@/')?resolve('src',id.slice(2)):resolve(dirname(full),id);
        const path=[base,base+'.ts',resolve(base,'index.ts')].find(p=>real.has(p)&&existsSync(p));
        if(path)return load(path);
        return new Proxy({}, {get:()=>()=>{throw new Error('Unexpected dependency: '+id);}});
      }});
      return exports;
    }
    const {appendEpistemicEvent:append}=load('src/memory/events/eventStore.ts');
    const {readUniversalCycleHistory:history}=load('src/core/cycle/universalSignalCycle.ts');
    const {runUniversalEmpiricalContinuation:continueCycle}=load('src/core/cycle/universalEmpiricalContinuation.ts');
    const {assessUniversalClosure:assess}=load('src/core/cycle/universalClosure.ts');
    const {promoteUniversalLearningCandidate:promote}=load('src/memory/amv/universalLearningQuarantine.ts');
    const {POST:post}=load('src/app/api/external/v1/signal/route.ts');
    const {POST:postResult,GET:getDeliverables}=load('src/app/api/external/v1/result/route.ts');
    const {POST:describeWork}=load('src/app/api/external/v1/execution-contract/route.ts');
    const planResponse=await describeWork(new Request('https://test.invalid',{method:'POST',body:JSON.stringify({projectId,input:{objective:'Deliver a master',signal:{kind:'audio',name:'Isolated fixture'}},workIntent:{mode:'DELIVERABLE',expectedOutput:'24-bit WAV',returnProposal:{required:true,expectation:'Artist response',rationale:'User requested acceptance',origin:'AGENT',disposition:'PROPOSED'},evidenceNeeds:[{key:'source',requirement:'Source authorization',phase:'BEFORE_EXECUTION',source:'Artist',responsibility:'USER'}]}})}));
    assert.equal(planResponse.status,200);
    assert.equal(planResponse.body.workContract.project.verified,true);
    assert.equal(planResponse.body.workContract.readyForExecution,false);
    assert.equal(planResponse.body.workContract.returnProposal.state,'PROPOSED');
    assert.equal(planResponse.body.workContract.missingEvidence[0].key,'source');
    assert.equal(planResponse.body.workContract.proposalWrite.body.intakeMode,'PROJECT_WORK_INTENT');
    assert.equal(planResponse.body.methodPlan,null,'delivery does not invoke research method selection');

    async function record(cycleId: string,eventName: string,body: Record<string,unknown>,epistemicClass='derived'){
      const result=await append({eventName,epistemicClass,confidence:0.6,logbookId:'universal-cycle:'+cycleId,
        payload:{cycleId,tenantId:tenant,...body},occurredAt:new Date().toISOString()});
      assert.equal(result.ok,true,JSON.stringify(result));
      return result.data.event_id as string;
    }
    async function open(preregister=true,confidence: number|null=0.6){
      const cycleId=randomUUID();
      await record(cycleId,'SFI_UNIVERSAL_CYCLE_OPENED',{objectKey:'isolated-test',projectId,projectTenantId});
      const run=()=>record(cycleId,'SFI_UNIVERSAL_COGNITIVE_CYCLE_EXECUTED',{hypotheses:[{statement:'H1',confidence},{statement:'H2',confidence:0.4}],
        predictions:[{statement:'P1',expectedSignals:['A'],contradictionSignals:['B'],observationWindow:'T+1'}],
        discriminatingObservations:['Read measurement A']});
      if(preregister)await run();
      const evidenceRef=await record(cycleId,'TEST_MEASUREMENT',{measurement:'A'},'observed');
      const submit=async(refs=[evidenceRef],classification:string|null='CONFIRMED')=>post(new Request('https://test.invalid',{method:'POST',body:JSON.stringify({
        operation:'return',cycleId,outcome:{result:'A'},evidenceRefs:refs,classification,
      })}));
      return {cycleId,run,submit,evidenceRef};
    }
    const data = {object:{objectKey:'isolated-test',kind:'dataset',objectHash:'a'.repeat(64)},question:'What was measured?',objective:'Measure a bounded result',result:{measurements:{rowCount:1},epistemicPartition:{observed:[{statement:'One row read'}]}}};
    const submitResult = (body:Record<string,unknown>)=>postResult(new Request('https://test.invalid',{method:'POST',body:JSON.stringify(body)}));
    const unknownId = randomUUID();
    const signalRequest=(body:Record<string,unknown>)=>post(new Request('https://test.invalid',{method:'POST',body:JSON.stringify(body)}));
    const countOpenings=async()=>Number((await db.query<{n:string}>("select count(*) as n from epistemic_events where event_name='SFI_UNIVERSAL_CYCLE_OPENED'")).rows[0].n);
    const openingsBeforeMissingPolicy=await countOpenings();
    const missingReturnPolicy=await signalRequest({operation:'run',projectId,input:{signal:{kind:'document',name:'isolated'}}});
    assert.equal(missingReturnPolicy.status,400);
    assert.equal(missingReturnPolicy.body.error,'SFI_RETURN_POLICY_REQUIRED');
    const incompleteRequired=await signalRequest({operation:'run',projectId,returnPolicy:{closureClass:'EMPIRICAL_CONTRAST',rationale:'test effect'},input:{signal:{kind:'document',name:'isolated'}}});
    assert.equal(incompleteRequired.status,400);
    assert.equal(incompleteRequired.body.error,'SFI_RETURN_POLICY_INCOMPLETE');
    assert.ok(incompleteRequired.body.missing.includes('required'));
    assert.equal(await countOpenings(),openingsBeforeMissingPolicy,'missing declaration must not open a real cycle or silently infer a RETURN obligation');

    for(const operation of ['intake','run']){
      const req={operation,input:{signal:{kind:'document',name:'isolated'}}};
      assert.equal((await signalRequest(req)).status,400,'projectless signal must be rejected before hydration');
      assert.equal((await signalRequest({...req,projectId:randomUUID()})).status,403);
    }

    assert.equal((await submitResult({...data,projectId,cycleId:unknownId})).status,409);
    assert.equal((await history(unknownId)).events.length,0);
    assert.equal((await submitResult(data)).status,400);
    assert.equal((await submitResult({...data,intakeMode:'PRE_CYCLE',cycleId:unknownId})).status,400);
    assert.equal((await submitResult({...data,intakeMode:'PRE_CYCLE',result:{arbitrary:'unstructured'}})).status,400);
    assert.equal((await submitResult({...data,intakeMode:'PRE_CYCLE',result:{...data.result,epistemicPartition:{observed:'unstructured'}}})).status,400);
    const missingProject = await submitResult({...data,intakeMode:'PRE_CYCLE'});
    assert.equal(missingProject.status,400,'PRE_CYCLE must not accept records without an explicit project');
    assert.equal((await submitResult({...data,intakeMode:'PRE_CYCLE',projectId:randomUUID()})).status,403);
    // Operational work is not a pre-cycle research candidate. A document or
    // master can be completed without a future empirical observation.
    const delivery = {projectId,intakeMode:'PROJECT_DELIVERABLE',object:{objectKey:'document-1',kind:'document'},objective:'Deliver the report',result:{delivery:{outputRef:'authorized-file:report.pdf',sha256:'b'.repeat(64),verifiedAt:'2027-01-01T13:00:00Z',verificationMethod:'file readback and SHA-256',verificationRef:'verification-receipt:1'}}};
    assert.equal((await submitResult({...delivery,projectId:undefined})).status,400);
    assert.equal((await submitResult({...delivery,cycleId:unknownId})).status,400);
    assert.equal((await submitResult({...delivery,result:{delivery:{outputRef:'file:missing-hash'}}})).status,400);
    const lifecycleCount=async()=>Number((await db.query<{n:string}>("select count(*) as n from epistemic_events where event_name in ('SFI_UNIVERSAL_CYCLE_OPENED','SFI_UNIVERSAL_RETURN_RECORDED','SFI_UNIVERSAL_RETURN_CONTRASTED')")).rows[0].n);
    const beforeDeliveryLifecycle=await lifecycleCount();
    const intentBody={projectId,intakeMode:'PROJECT_WORK_INTENT',objective:'Deliver the report',workIntent:{mode:'DELIVERABLE',expectedOutput:'Verified PDF',returnProposal:{required:true,expectation:'Owner confirms usability',rationale:'Requested acceptance',origin:'USER',disposition:'DECLARED'},evidenceNeeds:[]}};
    const workIntent=await submitResult(intentBody);
    assert.equal(workIntent.status,201);
    assert.equal(workIntent.body.event.event_name,'SFI_PROJECT_WORK_INTENT_RECORDED');
    assert.equal(workIntent.body.returnProposal.required,true);

    const delivered=await submitResult(delivery);
    assert.equal(delivered.status,201);
    assert.equal(delivered.body.admissionMode,'PROJECT_DELIVERABLE');
    assert.equal(delivered.body.cycleId,null);
    assert.equal(delivered.body.event.event_name,'SFI_PROJECT_DELIVERABLE_RECORDED');
    assert.equal(delivered.body.event.payload.executionState,'COMPLETED');
    assert.equal(delivered.body.event.payload.returnRequired,false);
    assert.equal(delivered.body.event.payload.returnState,'NOT_OBSERVED');
    assert.equal(delivered.body.event.payload.projectId,projectId);
    assert.equal(delivered.body.event.epistemic_class,'declared');
    assert.equal(await lifecycleCount(),beforeDeliveryLifecycle,'delivery must not create any research cycle or RETURN');
    const checkDelivery=await getDeliverables(new Request('https://test.invalid?projectId='+projectId));
    assert.equal(checkDelivery.status,200);
    assert.equal(checkDelivery.body.deliverables.length,1);
    assert.equal(checkDelivery.body.deliverables[0].event_id,delivered.body.eventId);
    assert.equal(checkDelivery.body.deliverables[0].payload.outputSha256,'b'.repeat(64));
    const forbidden=await getDeliverables(new Request('https://test.invalid?projectId='+randomUUID()));
    assert.equal(forbidden.status,403);
    const linkedDelivery=await submitResult({...delivery,workIntentEventId:workIntent.body.eventId});
    assert.equal(linkedDelivery.status,201);
    assert.equal(linkedDelivery.body.returnRequired,true);
    assert.equal(linkedDelivery.body.event.payload.workIntentEventId,workIntent.body.eventId);
    const feedback=await submitResult({projectId,intakeMode:'PROJECT_DELIVERABLE_RETURN',deliverableEventId:linkedDelivery.body.eventId,result:{return:{outcome:'Owner confirmed usability',observedAt:'2027-01-01T13:00:00Z',sourceRef:'feedback:owner',evidenceRefs:['feedback:record']}}});
    assert.equal(feedback.status,201);
    assert.equal(feedback.body.event.event_name,'SFI_PROJECT_DELIVERABLE_RETURN_RECORDED');
    assert.equal(feedback.body.event.payload.deliverableEventId,linkedDelivery.body.eventId);
    assert.equal(await lifecycleCount(),beforeDeliveryLifecycle,'project feedback must not generate an empirical cycle');


    const candidate = await submitResult({...data,intakeMode:'PRE_CYCLE',projectId});
    assert.equal(candidate.status,201);
    assert.equal(candidate.body.cycleId,null);
    assert.equal(candidate.body.admissionMode,'PRE_CYCLE');
    assert.equal(candidate.body.event.payload.cycleId,null);
    assert.equal(candidate.body.event.payload.projectId,projectId);
    assert.equal(candidate.body.event.payload.projectTenantId,projectTenantId);
    assert.equal(candidate.body.event.logbook_id.startsWith('structured-intake:'),true);
    const admitted = await open(false);
    const wrong = await submitResult({...data,projectId,cycleId:admitted.cycleId,object:{...data.object,objectKey:'other-object'}});
    assert.equal(wrong.status,409);
    const accepted = await submitResult({...data,projectId,cycleId:admitted.cycleId});
    assert.equal(accepted.status,201);
    assert.equal(accepted.body.admissionMode,'CYCLE_LINKED');
    assert.equal(accepted.body.event.payload.openingEventId,(await history(admitted.cycleId)).opened.event_id);
    assert.equal(accepted.body.event.lineage.includes(accepted.body.event.payload.openingEventId),true);
    await record(admitted.cycleId,'SFI_UNIVERSAL_CYCLE_CLOSED',{objectKey:'isolated-test'});
    assert.equal((await submitResult({...data,projectId,cycleId:admitted.cycleId})).status,409);
    const anotherTenant=randomUUID();
    await record(anotherTenant,'SFI_UNIVERSAL_CYCLE_OPENED',{objectKey:'isolated-test',tenantId:'different-tenant'});
    assert.equal((await submitResult({...data,projectId,cycleId:anotherTenant})).status,403);
    // Explicitly distinguish a retrospective result from an expected future RETURN.
    const past=()=>new Date(Date.now()-86400000).toISOString();
    const future=()=>new Date(Date.now()+86400000).toISOString();
    const reportPolicy=async(required:boolean,closesAt:string,historicalClass='EMPIRICAL_CONTRAST')=>{
      const cycleId=randomUUID();
      await record(cycleId,'SFI_UNIVERSAL_CYCLE_OPENED',{objectKey:'isolated-test',projectId,projectTenantId,attractorRefId:'test-attractor',
        returnPolicy:{contract:'SFI-RETURN-REQUIREMENT-1.0',closureClass:required?'INTERVENTION':historicalClass,required,rationale:'Study disposition',
          observation:required?{target:'A',source:'instrument A',expectedSignals:['A present'],contradictionSignals:['A absent'],opensAt:new Date(Date.now()-172800000).toISOString(),closesAt,stoppingRule:'Stop at window end if unavailable'}:null}});
      return cycleId;
    };
    for(const historicalClass of ['EMPIRICAL_CONTRAST','LONGITUDINAL','INTERVENTION']){
    const retrospective=await reportPolicy(false,past(),historicalClass);
    const noHistoricalReport=await signalRequest({operation:'close',cycleId:retrospective,reason:'No report yet'});
    assert.equal(noHistoricalReport.status,409);
    assert.ok(noHistoricalReport.body.closureAssessment.missing.includes('PERSISTED_SCOPED_DISPOSITION_REPORT'));
    assert.ok(!noHistoricalReport.body.closureAssessment.missing.includes('OBSERVED_RETURN'),'optional policy cannot make a later RETURN mandatory simply because of study class');

    const retainedSource=await append({eventName:'TEST_MEASUREMENT',epistemicClass:'observed',confidence:1,logbookId:'universal-evidence:'+retrospective,
      payload:{cycleId:retrospective,tenantId:tenant,projectId,measurement:2},occurredAt:new Date().toISOString()});
    assert.equal(retainedSource.ok,true);
    const observation=retainedSource.data.event_id as string;
    assert.equal((await history(retrospective)).events.some((e:any)=>e.event_id===observation),false,'retained evidence is in its own existing evidence logbook');
    const retrospectiveReport=await submitResult({...data,projectId,cycleId:retrospective,lineage:[observation],result:{...data.result,
      closureDisposition:{kind:'RETROSPECTIVE_REPORTED',method:'Compare retained recorded values',primaryHypothesis:'A exceeds B',rivalHypotheses:['A does not exceed B'],comparison:{A:2,B:3},conclusion:'Recorded A is below B',limitations:['Historical scope'],evidenceRefs:[observation],recurrenceAssessment:'Observed comparison within retained period',interventionRef:observation}}});
    assert.equal(retrospectiveReport.status,201);
    assert.equal(retrospectiveReport.body.nextClosureOperation.body.closure.reportRef,retrospectiveReport.body.eventId);
    const inventedReport=await signalRequest({operation:'close',cycleId:retrospective,reason:'Unpersisted report',closure:{disposition:'RETROSPECTIVE_REPORTED',reportRef:randomUUID(),conclusion:'Invented',comparison:{A:2,B:3}}});
    assert.equal(inventedReport.status,409);
    assert.equal((await history(retrospective)).closures.length,0);
    if(historicalClass==='EMPIRICAL_CONTRAST'){
      const outcome=await continueCycle({cycleId:retrospective,mode:'DOCUMENTED_ONLY',limit:1});
      assert.equal(outcome.processed,1,JSON.stringify(outcome));
      assert.equal(outcome.results[0].state,'DOCUMENTED_CLOSED',JSON.stringify(outcome));
      const reread=await history(retrospective);
      assert.equal(reread.state,'CLOSED');assert.equal(reread.returns.length,0);assert.equal(reread.returnContrasts.length,0);
      assert.equal(reread.closures[0].payload.disposition,'RETROSPECTIVE_REPORTED');
      assert.equal((await continueCycle({cycleId:retrospective,mode:'DOCUMENTED_ONLY',limit:1})).processed,0);
      continue;
    }
    const retrospectiveClosure=await signalRequest({operation:'close',cycleId:retrospective,reason:'Historical comparison finished',...(historicalClass==='LONGITUDINAL'?{closure:{reportRef:retrospectiveReport.body.eventId}}:historicalClass==='INTERVENTION'?{closure:{disposition:'RETROSPECTIVE_REPORTED'}}:{})});
    assert.equal(retrospectiveClosure.status,201,JSON.stringify(retrospectiveClosure.body));
    assert.equal(retrospectiveClosure.body.reread.closureDisposition,'RETROSPECTIVE_REPORTED');
    const retrospectiveRead=await history(retrospective);
    assert.equal(retrospectiveRead.state,'CLOSED');
    assert.equal(retrospectiveRead.closures[0].payload.disposition,'RETROSPECTIVE_REPORTED');
    assert.equal(retrospectiveRead.returns.length,0);
    assert.equal(retrospectiveRead.returnContrasts.length,0);
    assert.equal(retrospectiveClosure.body.closureAssessment.envelope.learningCandidate,null);
    assert.equal(retrospectiveRead.closures[0].payload.closureClass,historicalClass);
    }
    for(const expired of [false,true]){
      const cycleId=await reportPolicy(true,expired?past():future());
      if(expired){
        const noCheck=await signalRequest({operation:'close',cycleId,reason:'Window elapsed without check'});
        assert.equal(noCheck.status,409);
        assert.ok(noCheck.body.closureAssessment.missing.includes('PERSISTED_SCOPED_DISPOSITION_REPORT'));
        assert.ok(!noCheck.body.closureAssessment.missing.includes('OBSERVED_RETURN'));
      }

      const checkedAt=new Date().toISOString();
      const report=await submitResult({...data,projectId,cycleId,result:{...data.result,closureDisposition:{kind:'INCONCLUSIVE',
        checkedAt,checkedSource:'instrument A',method:'Read instrument log through observation cutoff',conclusion:'No observation retrieved',limitations:['Instrument data unavailable'],missingEvidence:['Target measurement A']}}});
      assert.equal(report.status,201);
      const automatic=await continueCycle({cycleId,mode:'DOCUMENTED_ONLY',limit:1});
      assert.equal(automatic.processed,expired?1:0,JSON.stringify(automatic));
      if(expired){
        assert.equal(automatic.results[0].state,'DOCUMENTED_CLOSED',JSON.stringify(automatic));
        const reread=await history(cycleId);
        assert.equal(reread.state,'CLOSED');assert.equal(reread.returns.length,0);assert.equal(reread.returnContrasts.length,0);
        assert.equal(reread.closures[0].payload.disposition,'INCONCLUSIVE');assert.equal(reread.opened.payload.returnPolicy.required,true);
        continue;
      }
      const closure=await signalRequest({operation:'close',cycleId,reason:'Window disposition'});
      assert.equal(closure.status,expired?201:409,JSON.stringify(closure.body));
      const reread=await history(cycleId);
      assert.equal(reread.state,expired?'CLOSED':'AWAITING_RETURN');
      assert.equal(reread.opened.payload.returnPolicy.required,true);
      assert.equal(reread.returns.length,0);
      assert.equal(reread.returnContrasts.length,0);
      if(expired){
        assert.equal(reread.closures[0].payload.disposition,'INCONCLUSIVE');
        assert.equal(reread.closures[0].payload.reason,'Window disposition');
        assert.equal(closure.body.reread.closureDisposition,'INCONCLUSIVE');
        assert.equal(closure.body.closureAssessment.envelope.learningCandidate,null);
      }
    }
    const good=await open();
    const first=await good.submit();
    assert.equal(first.status,201);assert.equal(first.body.returnPersisted,true);
    assert.equal(first.body.calibrated,true);assert.equal(first.body.contrastPersisted,true);
    const before=await history(good.cycleId);
    assert.equal(before.returnContrasts.length,1);assert.equal(before.returnContrasts[0].payload.contract,'SFI-RETURN-CONTRAST-1.3');
    // A later analysis cannot change the predictive snapshot used in closure.
    await record(good.cycleId,'SFI_UNIVERSAL_COGNITIVE_CYCLE_EXECUTED',{hypotheses:[{statement:'later claim'}],predictions:[{statement:'later prediction'}]});
    const closed=await continueCycle({cycleId:good.cycleId});
    assert.equal(closed.results[0].state,'CONTRAST_NOT_CALIBRATED',JSON.stringify(closed));
    const after=await history(good.cycleId);
    assert.equal(after.state,'RETURN_RECORDED');assert.equal(after.returnContrasts.length,2);
    assert.equal(after.returnContrasts[0].payload.classificationSource,'RETURN_DECLARED');
    assert.equal(after.returnContrasts[1].payload.classificationSource,'DETERMINISTIC_INTERVAL');
    assert.equal(after.returnContrasts[1].payload.classification,'INCONCLUSIVE');
    assert.equal(after.returns.length,1,'blocked contrast is not a new material RETURN');
    assert.equal(after.events.filter((e:any)=>e.event_name==='SFI_UNIVERSAL_LEARNING_CANDIDATE_RECORDED').length,0);
    await continueCycle({cycleId:good.cycleId});
    assert.equal((await history(good.cycleId)).returnContrasts.length,2,'same abstention is reused');

    const late=await open(false);
    assert.equal((await late.submit()).body.calibrated,false);await late.run();
    const lateResult=await continueCycle({cycleId:late.cycleId});
    assert.equal(lateResult.results[0].calibrationStatus,'PREDICTION_MISSING');
    assert.equal((await history(late.cycleId)).returnContrasts.length,2);
    await continueCycle({cycleId:late.cycleId});assert.equal((await history(late.cycleId)).returnContrasts.length,2);
    assert.equal(assess({history:await history(late.cycleId),requested:{closureClass:'EMPIRICAL_CONTRAST',updatedConfidence:1}}).ready,false);
    const missing=await open(true,null);
    const absent=await missing.submit();
    assert.equal(absent.body.calibrated,false);
    assert.equal(absent.body.contrast.data.payload.priorConfidence,null);
    assert.equal(absent.body.contrast.data.payload.updatedConfidence,null);
    assert.equal(absent.body.contrast.data.payload.calibrationStatus,'PRIOR_CONFIDENCE_MISSING');
    const unlinked=await open();
    assert.equal((await unlinked.submit([])).body.contrast.data.payload.calibrationStatus,'RETURN_EVIDENCE_UNLINKED');
    assert.equal((await unlinked.submit([good.evidenceRef])).body.contrast.data.payload.calibrationStatus,'RETURN_EVIDENCE_UNVERIFIED');
    assert.equal(modelCalls,0,'declared or blocked contrasts need no model');
    const inferred=await open();
    assert.equal((await inferred.submit([inferred.evidenceRef],null)).body.calibrated,true);
    const inferredScheduled=await continueCycle({cycleId:inferred.cycleId});
    assert.equal(inferredScheduled.results[0].state,'CONTRAST_NOT_CALIBRATED');
    assert.equal(modelCalls,1,'scheduled processing must not call another model');
    const inferredHistory=await history(inferred.cycleId);
    assert.equal(inferredHistory.returnContrasts.length,2);assert.equal(inferredHistory.returns.length,1);
    assert.equal(inferredHistory.returnContrasts[1].payload.classificationSource,'DETERMINISTIC_INTERVAL');
    await continueCycle({cycleId:inferred.cycleId});assert.equal((await history(inferred.cycleId)).returnContrasts.length,2);
    // Isolated test-only measurements use actual append RPC and a frozen
    // interval. No provider invocation and no production evidence.
    const adaptiveCycle=randomUUID();const actor='test-only-adaptive-owner';
    await record(adaptiveCycle,'SFI_UNIVERSAL_CYCLE_OPENED',{objectKey:'isolated-test',actorId:actor});
    const measure=async(sourceId:string,value:number)=>{
      const observedAt=new Date().toISOString();
      const x=await append({eventName:'TEST_FIXTURE_INDEPENDENT_MEASUREMENT',epistemicClass:'observed',
        confidence:0.6,logbookId:'universal-cycle:'+adaptiveCycle,source:{sourceId,sourceType:'TEST_ONLY_INSTRUMENT'},
        payload:{tenantId:tenant,cycleId:adaptiveCycle,measurement:{quantity:'test-volume',unit:'m3',scope:'isolated-scope',value,uncertainty:.2,observedAt}},
        occurredAt:observedAt,lineage:[]});
      assert.equal(x.ok,true,JSON.stringify(x));return x.data.event_id;
    };
    const baselineRef=await measure('test-only-baseline',9);
    const windowStart=new Date(Date.now()+100).toISOString(),windowEnd=new Date(Date.now()+30000).toISOString();
    await record(adaptiveCycle,'SFI_UNIVERSAL_COGNITIVE_CYCLE_EXECUTED',{hypotheses:[{statement:'test-only H',confidence:.6},{statement:'test-only rival H',confidence:.4}],
      predictions:[{statement:'test-only P',expectedSignals:['inside'],contradictionSignals:['outside'],observationWindow:'frozen test',operationalContrast:{contract:'SFI-INDEPENDENT-INTERVAL-RETURN-1.0',quantity:'test-volume',unit:'m3',scope:'isolated-scope',expectedLow:10,expectedHigh:12,baselineRefs:[baselineRef],windowStart,windowEnd}}],discriminatingObservations:['test measurement']});
    await new Promise(resolve=>setTimeout(resolve,150));
    const observed=await measure('test-only-independent-return',15);
    // Append RETURN without invoking the explicit external API/model classifier.
    await record(adaptiveCycle,'SFI_UNIVERSAL_RETURN_RECORDED',{actorId:actor,outcome:{result:'test-only'},evidenceRefs:[observed]},'observed');
    const priorCalls=modelCalls;
    const adaptiveResult=await continueCycle({cycleId:adaptiveCycle});
    assert.equal(adaptiveResult.results[0].state,'CLOSED_AUTONOMOUSLY',JSON.stringify(adaptiveResult));
    const updated=await history(adaptiveCycle);
    const adaptiveContrast=updated.returnContrasts.at(-1).payload;
    assert.equal(adaptiveContrast.classification,'CONTRADICTED');assert.equal(adaptiveContrast.classificationSource,'DETERMINISTIC_INTERVAL');
    const deterministicCandidate=updated.events.find((e:any)=>e.event_name==='SFI_UNIVERSAL_LEARNING_CANDIDATE_RECORDED');
    assert.equal(Number(deterministicCandidate.confidence),0);assert.equal(deterministicCandidate.payload.confidenceAssessment,'UNASSESSED');
    assert.equal(modelCalls,priorCalls);assert.equal(adaptiveContrast.additionalModelCalls,0);assert.equal(adaptiveContrast.updatedConfidence,.6,'no fabricated probability update');
    await continueCycle({cycleId:adaptiveCycle});
    assert.equal((await history(adaptiveCycle)).returnContrasts.length,1);
    const {readAdaptiveUniversalLearningContext:readAdaptive}=load('src/core/cognitive-twin/adaptiveLearningContext.ts');
    const cutoff=new Date(Date.now()+1000).toISOString();
    const scoped=await readAdaptive(6,cutoff,{tenantId:tenant,actorId:actor});
    assert.equal(scoped.adaptiveCandidates.length,1,JSON.stringify(scoped));
    assert.equal(scoped.adaptiveCandidates[0].revision.classification,'CONTRADICTED');
    assert.ok(!('primaryHypothesis' in scoped.adaptiveCandidates[0]));
    assert.equal((await readAdaptive(6,cutoff,{tenantId:tenant,actorId:'other'})).adaptiveCandidates.length,0);
    assert.equal((await readAdaptive(6,cutoff,{tenantId:'other',actorId:actor})).adaptiveCandidates.length,0);
    assert.equal((await promote({candidateEventId:deterministicCandidate.event_id,actorId:'test-root'})).ok,true,'explicit ROOT promotion remains separate');
    const promotedAdaptive=(await history(adaptiveCycle)).events.find((e:any)=>e.event_name==='SFI_UNIVERSAL_LEARNING_PROMOTED');assert.equal(Number(promotedAdaptive.confidence),0);assert.equal(promotedAdaptive.payload.metrologicalIndependenceVerified,false);
    const noPlan=await open();
    await record(noPlan.cycleId,'SFI_UNIVERSAL_RETURN_RECORDED',{actorId:actor,outcome:{result:'untyped observation'},evidenceRefs:[noPlan.evidenceRef]},'observed');
    const held=await continueCycle({cycleId:noPlan.cycleId});assert.equal(held.results[0].state,'CONTRAST_NOT_CALIBRATED');
    const beforeRetry=await history(noPlan.cycleId);assert.equal(beforeRetry.returnContrasts.length,1);
    assert.equal(beforeRetry.returnContrasts[0].payload.classification,'INCONCLUSIVE');
    assert.equal(beforeRetry.returnContrasts[0].payload.additionalModelCalls,0);
    await continueCycle({cycleId:noPlan.cycleId});
    assert.equal((await history(noPlan.cycleId)).returnContrasts.length,1);
    assert.equal(modelCalls,priorCalls,'scheduled untyped RETURN must abstain without model');


  } finally { await db.close(); }
});

test('legacy continuity binding uses canonical opening and current OAuth subject, not caller body',async()=>{
 const {resolveUniversalResumeOwner,verifiedUniversalRunRevision}=await import('./universalSignalCycle');
 const {hashEpistemicEvent}=await import('@/memory/events/eventStore');
 const {canonicalizeEventPayload}=await import('../../../packages/events/src/schema');
 const {createHash}=await import('node:crypto');
 const cycleId='fixture-cycle',taskId='fixture-task',tenantId='sfi',actorId='external:fixture-owner',ownerId='verified-oauth-subject',logbookId='universal-cycle:'+cycleId;
 const now='2026-12-30T21:00:00.000Z';
 function event(id:string,eventName:string,payload:Record<string,unknown>,source:{sourceId:string;sourceType:string},sequence:number,lineage:string[]=[]){
  const checksum=createHash('sha256').update(JSON.stringify(canonicalizeEventPayload(payload))).digest('hex');
  const material={eventId:id,eventName,logbookId,epistemicClass:'derived' as const,schemaVersion:'fixture',source,confidence:1,payload,checksum,lineage,occurredAt:now,hashPrev:null};
  return {event_id:id,event_name:eventName,logbook_id:logbookId,epistemic_class:'derived',schema_version:'fixture',source,confidence:1,payload,checksum,lineage,occurred_at:now,created_at:now,hash_prev:null,hash_self:hashEpistemicEvent(material),sequence};
 }
 const opening=event('opening','SFI_UNIVERSAL_CYCLE_OPENED',{cycleId,taskId,actorId,tenantId},{sourceId:'universal_signal_gateway',sourceType:'cognitive_runtime'},1);
 const completed=event('completed','SFI_UNIVERSAL_COGNITIVE_CYCLE_EXECUTED',{cycleId,taskId,completed:true},{sourceId:'sfi_cognitive_runtime',sourceType:'cognitive_cycle'},21);
 const opts={cycleId,tenantId,actorId,options:{continuityOwnerId:ownerId,authenticatedOAuthPrincipal:{subjectId:ownerId,actorId,tenantId}}};
 assert.equal(verifiedUniversalRunRevision(completed,cycleId,taskId,logbookId),'completed');
 assert.throws(()=>verifiedUniversalRunRevision({...completed,payload:{...completed.payload,taskId:'wrong'}},cycleId,taskId,logbookId),/REVISION_UNVERIFIED/);
 const prospective=resolveUniversalResumeOwner(opening,null,opts);
 assert.equal(prospective.ownerId,ownerId);assert.equal(prospective.needsBridge,true);
 assert.throws(()=>resolveUniversalResumeOwner(opening,null,{...opts,actorId:'external:other'}),/PRINCIPAL_REQUIRED/);
 assert.throws(()=>resolveUniversalResumeOwner(opening,null,{...opts,tenantId:'other'}),/OPENING_SCOPE_UNVERIFIED/);
 assert.throws(()=>resolveUniversalResumeOwner(opening,null,{...opts,options:{continuityOwnerId:ownerId}}),/PRINCIPAL_REQUIRED/);
 assert.throws(()=>resolveUniversalResumeOwner({...opening,payload:{...opening.payload,actorId:'fake'}},null,opts),/OPENING_SCOPE_UNVERIFIED/);
 const bound=event(prospective.bridgeId!,'SFI_UNIVERSAL_LEGACY_OWNER_BOUND',{cycleId,taskId,actorId,tenantId,ownerId,openingEventId:'opening',openingHash:opening.hash_self,finalizedRunEventId:'completed'},{sourceId:'universal_signal_gateway',sourceType:'legacy_owner_binding'},22,['opening','completed']);
 assert.equal(resolveUniversalResumeOwner(opening,bound,opts).needsBridge,false);
 assert.equal(resolveUniversalResumeOwner(opening,bound,{...opts,actorId:'sfi_universal_continuation',options:{internalContinuation:true}}).ownerId,ownerId);
 assert.throws(()=>resolveUniversalResumeOwner(opening,bound,{...opts,actorId:'sfi_universal_continuation',options:{}}),/PRINCIPAL_MISMATCH/);
 const explicit=event('explicit','SFI_UNIVERSAL_CYCLE_OPENED',{cycleId,taskId,actorId,tenantId,continuityOwnerId:ownerId},{sourceId:'universal_signal_gateway',sourceType:'cognitive_runtime'},1);
 assert.throws(()=>resolveUniversalResumeOwner(explicit,null,{...opts,options:{}}),/OWNER_MISMATCH/);
 assert.equal(resolveUniversalResumeOwner(explicit,null,{...opts,actorId:'sfi_universal_continuation',options:{internalContinuation:true}}).ownerId,ownerId);
 assert.throws(()=>resolveUniversalResumeOwner(opening,bound,{...opts,options:{continuityOwnerId:'other-subject',authenticatedOAuthPrincipal:{subjectId:'other-subject',actorId,tenantId}}}),/PRINCIPAL_MISMATCH/);
 assert.throws(()=>resolveUniversalResumeOwner(opening,{...bound,payload:{...bound.payload,ownerId:'other-subject'}},opts),/BINDING_UNVERIFIED/);
 assert.equal('continuityOwnerId' in opening.payload,false,'legacy opening was not mutated');
});
