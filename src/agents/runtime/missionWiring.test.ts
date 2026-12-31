import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as agentic from './agenticCapabilityRegistry';
import { listBoundedCognitiveMissions } from './missionCatalog';
import { validateMissionDispatchRequest } from './missionDispatch';

test('direct agentic declarations point only to real route files; nested/internal are not direct endpoints', () => {
  for (const entry of agentic.SFI_AGENTIC_CAPABILITIES) {
    if (entry.route !== null) assert.ok(existsSync(join(process.cwd(), 'src/app', entry.route,'route.ts')), entry.id);
  }
  const world=agentic.SFI_AGENTIC_CAPABILITIES.find(entry=>entry.id==='world_vector_agent')!;
  const prediction=agentic.SFI_AGENTIC_CAPABILITIES.find(entry=>entry.id==='prediction_agent')!;
  assert.equal(world.route,null);
  assert.equal(world.invocationKind,'INTERNAL_FUNCTION_NO_DIRECT_ROUTE');
  assert.equal(prediction.route,null);
  assert.equal(prediction.invocationKind,'NESTED_UNDER_GOVERNED_PARENT');
  assert.equal(prediction.governedParentRoute,'/api/root/agentic/client-finder');
  assert.ok(existsSync(join(process.cwd(),'src/app',prediction.governedParentRoute,'route.ts')));
  assert.equal(world.executionEvidence,null);
  assert.equal(prediction.executionEvidence,null);
});

test('queue contract explicitly separates shape-incompatible and human-reserved roles without marking execution',()=>{
  const definitions=listBoundedCognitiveMissions();
  assert.equal(definitions.length,21);
  const cross=definitions.find(m=>m.agentId==='cross_impact')!;
  assert.equal(cross.c07Queue.state,'INCOMPATIBLE_SINGLE_CASE_PROJECT_LANE');
  assert.deepEqual(cross.c07Queue.eligibleTargetKinds,[]);
  assert.equal(cross.c07Queue.boundary,'STRUCTURAL_ELIGIBILITY_ONLY_NOT_AUTHORITY_OR_DISPATCH');
  assert.equal(cross.targetBindingState,'REQUIRES_AUTHORIZED_EXISTING_OBJECT');
  assert.equal(cross.minimumTargets,2);
  assert.deepEqual(cross.inputKinds,['NODE','EVIDENCE']);
  const states=definitions.reduce<Record<string,number>>((a,m)=>(a[m.c07Queue.state]=(a[m.c07Queue.state]??0)+1,a),{});
  assert.deepEqual(states,{STRUCTURALLY_ELIGIBLE:18,HUMAN_APPROVAL_RESERVED:2,INCOMPATIBLE_SINGLE_CASE_PROJECT_LANE:1});
  for(const m of definitions)assert.equal(m.executionObservation,'NOT_EXECUTED_BY_MISSION_CATALOG');
});

const request=(agentId:string,targets:Array<{kind:string,id:string}>)=>({agentId,missionId:'SFI-C06:'+agentId,purpose:'local-fixture',anchors:[{kind:'CASE',id:'fixture-case'}],targets});
test('cross impact remains valid only as a multi-target structural contract, not this single-object queue',()=>{
  const single=request('cross_impact',[{kind:'CASE',id:'fixture-case'}]);
  const pair=request('cross_impact',[{kind:'NODE',id:'fixture-node'},{kind:'EVIDENCE',id:'fixture-evidence'}]);
  assert.deepEqual(validateMissionDispatchRequest(single),{ok:false,status:400,error:'mission_target_count_invalid'});
  assert.equal(validateMissionDispatchRequest(pair).ok,true); // structural validation only; no execution, no authority.
  for(const body of [single,pair])assert.deepEqual(validateMissionDispatchRequest(body,'C07_QUEUE'),{
    ok:false,status:409,error:'queue_mission_contract_incompatible_with_single_case_project_lane'
  });
  assert.deepEqual(validateMissionDispatchRequest({...pair,agentId:'meta_orchestrator'},'C07_QUEUE'),{ok:false,status:400,error:'mission_agent_mismatch'});
});

test('C07 retains human approval gate and accepts only structurally applicable work objects',()=>{
  for(const role of ['multi_stakeholder_bootstrap','project_execution_manager'])
    assert.deepEqual(validateMissionDispatchRequest(request(role,[{kind:'CASE',id:'fixture-case'}]),'C07_QUEUE'),{
      ok:false,status:403,error:'reserved_human_approval_required'
    });
  assert.equal(validateMissionDispatchRequest(request('meta_orchestrator',[{kind:'CASE',id:'fixture-case'}]),'C07_QUEUE').ok,true);
  assert.deepEqual(validateMissionDispatchRequest(request('evidence_hunter',[{kind:'EVIDENCE',id:'fixture-evidence'}]),'C07_QUEUE'),{
    ok:false,status:400,error:'queue_requires_single_case_or_project_read_only_request'
  });
});

test('legacy cron compatibility endpoint cannot invoke the engine; it returns a guarded retirement notice',async()=>{
  // This assertion must precede import and invocation; on the red baseline it
  // prevents an actual unguarded call from ever running against real services.
  const source=readFileSync(join(process.cwd(),'src/app/api/cron/sfi-cognitive-cycle-smoketest/route.ts'),'utf8');
  assert.doesNotMatch(source,/import .*runInstitutionalCycle|import .*runIntegratedInstitutionalCycle/);
  const legacy=await import('../../app/api/cron/sfi-cognitive-cycle-smoketest/route');
  const {NextRequest}=await import('next/server');
  const old=process.env.SFI_CRON_SECRET;
  const oldMode=process.env.SFI_SCHEDULED_EGRESS_MODE;
  try{
    process.env.SFI_CRON_SECRET='fixture-only-secret';
    for(const handler of [legacy.GET,legacy.POST]){
      assert.equal((await handler(new NextRequest('http://localhost/api/cron/sfi-cognitive-cycle-smoketest'))).status,401);
      for(const mode of ['restricted','enabled']){
        process.env.SFI_SCHEDULED_EGRESS_MODE=mode;
        const resp=await handler(new NextRequest('http://localhost/api/cron/sfi-cognitive-cycle-smoketest',{headers:{authorization:'Bearer fixture-only-secret'}}));
        const body=await resp.json();
        assert.equal(resp.status,410);
        assert.equal(body.writesPerformed,false);
        assert.equal(body.compatibilityRoute,true);
        assert.equal(body.syntheticEvidence,false);
        assert.equal(body.canonicalRoute,'/api/cron/sfi-institutional-cycle');
        assert.equal(resp.headers.get('cache-control'),'no-store');
      }
    }
  } finally {
    if(old===undefined)delete process.env.SFI_CRON_SECRET;else process.env.SFI_CRON_SECRET=old;
    if(oldMode===undefined)delete process.env.SFI_SCHEDULED_EGRESS_MODE;else process.env.SFI_SCHEDULED_EGRESS_MODE=oldMode;
  }
});

test('actual C07 intake denies gated or incompatible contracts before the work-object reader/queue writer',async()=>{
  const before=globalThis.fetch;
  const old=process.env.SFI_C07_MISSION_QUEUE_ENABLED;
  let networkCalls=0;
  globalThis.fetch=async()=>{networkCalls++;throw Error('NETWORK_FORBIDDEN_LOCAL_FIXTURE');};
  try{
    process.env.SFI_C07_MISSION_QUEUE_ENABLED='true';
    const {enqueueAuthorizedC07Mission}=await import('./queuedMissionIntake');
    const cross=await enqueueAuthorizedC07Mission(request('cross_impact',[{kind:'CASE',id:'fixture-case'}]),'fixture-user');
    assert.deepEqual(cross,{status:409,body:{ok:false,error:'queue_mission_contract_incompatible_with_single_case_project_lane'}});
    const twoNodes=await enqueueAuthorizedC07Mission(request('cross_impact',[{kind:'NODE',id:'fixture-node'},{kind:'EVIDENCE',id:'fixture-evidence'}]),'fixture-user');
    assert.deepEqual(twoNodes,cross);
    const held=await enqueueAuthorizedC07Mission(request('project_execution_manager',[{kind:'PROJECT',id:'fixture-project'}]),'fixture-user');
    assert.deepEqual(held,{status:403,body:{ok:false,error:'reserved_human_approval_required'}});
    assert.equal(networkCalls,0);
  }finally{
    globalThis.fetch=before;
    if(old===undefined)delete process.env.SFI_C07_MISSION_QUEUE_ENABLED;else process.env.SFI_C07_MISSION_QUEUE_ENABLED=old;
  }
});

test('ROOT UI uses the server-derived lane for both menu and enqueue; no manual fallback',()=>{
  const source=readFileSync(join(process.cwd(),'src/root/ui/SfiRootWorkspace.tsx'),'utf8');
  assert.match(source,/missionDefinitions\.filter\(mission=>canQueueMissionTarget\(mission,targetKind\)\)/);
  assert.match(source,/operation==='queue_mission'&&\(!canQueueMissionTarget\(mission,kind\)/);
  assert.match(source,/mission\.c07Queue\.eligibleTargetKinds\.includes\(kind\)/);
  assert.match(source,/Why some agents are not in this queue/);
  assert.doesNotMatch(source,/operation:'execute_mission'/);
});

test('persisted worker claims enforce the same central C07 structural and human gates',async()=>{
  const {checkQueuedMissionClaim,canonicalQueuedRequestDigest}=await import('./queuedMissionWorker');
  const old=process.env.SFI_C07_MISSION_QUEUE_ENABLED;
  process.env.SFI_C07_MISSION_QUEUE_ENABLED='true';
  const now=Date.parse('2026-12-31T00:00:00Z');
  const claim=(payload:Record<string,unknown>)=>{
    const p:Record<string,unknown>={workObjectRevision:'2026-12-30T00:00:00Z',...payload};
    return {id:'fixture-job',lease_token:'fixture-token',lease_until:'2026-12-31T00:15:00Z',expires_at:'2026-12-31T01:00:00Z',status:'RUNNING',
      tenant_id:'fixture-tenant',actor_id:'fixture-user',execution_id:'63bfdd78-e6bd-490d-a159-fb8f24374a2e',
      mission_id:p.missionId,agent_id:p.agentId,request_payload:p,request_digest:canonicalQueuedRequestDigest(p)};
  };
  try{
    const valid=checkQueuedMissionClaim(claim(request('meta_orchestrator',[{kind:'CASE',id:'fixture-case'}])),now);
    assert.equal(valid.ok,true); // Claim shape only, not an authorized lease/tenant observation.
    for(const targets of [[{kind:'CASE',id:'fixture-case'}],[{kind:'NODE',id:'fixture-node'},{kind:'EVIDENCE',id:'fixture-evidence'}]])
      assert.deepEqual(checkQueuedMissionClaim(claim(request('cross_impact',targets)),now),{
        ok:false,reason:'MISSION_CONTRACT_REJECTED:queue_mission_contract_incompatible_with_single_case_project_lane'
      });
    assert.deepEqual(checkQueuedMissionClaim(claim(request('project_execution_manager',[{kind:'CASE',id:'fixture-case'}])),now),{
      ok:false,reason:'RESERVED_HUMAN_APPROVAL_REQUIRED'
    });
  }finally{
    if(old===undefined)delete process.env.SFI_C07_MISSION_QUEUE_ENABLED;else process.env.SFI_C07_MISSION_QUEUE_ENABLED=old;
  }
});
