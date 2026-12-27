import test from 'node:test';
import assert from 'node:assert/strict';
import { createSfiCaseV1 } from './caseEngine';
import { buildSfiRealityChain } from './reportAssembler';
import { projectCaseReconstructionHorizon } from './temporalProvenance';
import * as projection from './episodeReconstruction';
import { resolveGatewayOperation } from '@/integrations/mcp/authenticatedGatewayProjection';

const t0='2026-01-01T00:00:00Z', t1='2026-01-03T00:00:00Z';
const c=createSfiCaseV1({id:'test-case',tenantId:'test-tenant',serviceProfileId:'CUSTOM_RESEARCH',subject:'SYSTEM',scope:'Bounded test only',systemBoundaryRef:{id:'system'},temporalWindow:{mode:'LONGITUDINAL',basis:'OBSERVED_TIME',start:t0,end:t1,cutoff:t1,timezone:'UTC',reconstructionAsOf:null,horizon:null},createdAt:t0});
const envelope=(objects:Parameters<typeof buildSfiRealityChain>[0]['objects'])=>{
 const realityChain=buildSfiRealityChain({caseRecord:c,objects,readComplete:true,t0,t1});
 return {caseRecord:c,realityChain,reconstructionHorizon:projectCaseReconstructionHorizon(objects,[],[],true),readiness:{missingSources:['TEST_NATIVE_MEASUREMENT']}};
};

test('MCP can explicitly request reconstruction, REBUILD, or a private sealed source under respective scopes',()=>{
 assert.equal(resolveGatewayOperation('operateSfiCaseWorkspace','reconstruct_episode')?.scope,'cases:read');
 assert.equal(resolveGatewayOperation('operateSfiCaseWorkspace','rebuild_episode')?.scope,'cases:read');
 assert.equal(resolveGatewayOperation('operateSfiCaseWorkspace','deposit_episode_source')?.scope,'cases:write');
 assert.equal(resolveGatewayOperation('operateSfiCaseWorkspace','read')?.scope,'cases:read');
});
test('missing source and evidence remain explicit; chain passport and horizon are projected without inventing a horizon',()=>{
 const result=projection.projectEpisodeReconstruction(envelope([]));
 assert.equal(result.mode,'RECONSTRUCT');
 assert.equal(result.state,'MISSING');
 assert(result.missing.some(g=>g.code==='EVIDENCE_MISSING'&&g.state==='MISSING'));
 assert(result.missing.some(g=>g.code==='REQUIRED_SOURCE:TEST_NATIVE_MEASUREMENT'));
 assert.equal(result.realityPassport.inputHash,result.realityChain.inputHash);
 assert.equal(result.reconstructionHorizon.horizonCrossedAt,null);
 assert.equal(result.canonicalPromotion,false);
});
test('REBUILD reruns the canonical chain, distinguishes new records from retrospective knowledge and never certifies a caller-supplied hash',()=>{
 const original=projection.projectEpisodeReconstruction(envelope([]));
 const recovered={id:'record',kind:'RECORD',epistemicRole:'RECORD',caseId:c.id,tenantId:c.tenantId,canonicalRef:{id:'test-record',version:'1',hash:'record-hash'},sourceRefs:[],recordRefs:[],evidenceRefs:[],payload:{eventAt:t0},observedAt:t0,createdAt:'2026-01-02T00:00:00Z'};
 const rebuilt=projection.projectEpisodeReconstruction(envelope([recovered]),original.realityChain.inputHash);
 assert.equal(rebuilt.mode,'REBUILD');
 assert.equal(rebuilt.rebuild?.changed,true);
 assert.equal(rebuilt.rebuild?.previousInputHashAuthority,'CALLER_DECLARED_NOT_VERIFIED');
 assert.equal(rebuilt.realityChain.temporal.t0.objectRefs.length,0);
 assert.equal(rebuilt.realityChain.temporal.t1.objectRefs.length,1);
 assert.equal(rebuilt.state,'MISSING');
 assert.equal(original.realityChain.timeline.length,0);
});

test('episode operations are discoverable in institutional policy and the real manifest, with no universal obligation', async()=>{
 const {SFI_CASE_EXECUTION_POLICY}=await import('./caseExecutionPolicy');
 const {GET}=await import('@/app/api/external/v1/manifest/route');
 const manifest=await (await GET()).json();
 const capability=SFI_CASE_EXECUTION_POLICY.episodeReconstruction;
 assert.equal(capability.optional,true);
 assert.equal(capability.gatewayOperationId,'operateSfiCaseWorkspace');
 assert.equal(capability.rebuild,'rebuild_episode');
 assert(manifest.operations.some((o:{id:string})=>o.id==='case-episode-read'));
 assert(manifest.operations.some((o:{id:string})=>o.id==='case-episode-rebuild'));
 assert(manifest.operations.some((o:{id:string})=>o.id==='case-episode-deposit'));
});
test('canonical external case gateway denies anonymous reconstruction and deposit before the owners',async()=>{
 const {POST}=await import('@/app/api/external/v1/cases/route');
 for(const operation of ['reconstruct_episode','rebuild_episode','deposit_episode_source']){
  const response=await POST(new Request('https://systemfriction.org/api/external/v1/cases',{method:'POST',body:JSON.stringify({operation,caseId:'test-case'})}));
  assert.equal(response.status,401);
 }
});

test('unestablished Horizon remains MISSING even if Chain and readiness report no gaps',()=>{
 const env=envelope([]);
 const projected=projection.projectEpisodeReconstruction({...env,realityChain:{...env.realityChain,gaps:[],gapExplanations:[]},readiness:{missingSources:[]},reconstructionHorizon:{...env.reconstructionHorizon,status:'NOT_ESTABLISHED'}});
 assert.equal(projected.state,'MISSING');
 assert(projected.missing.some(g=>g.code==='HORIZON_NOT_ESTABLISHED'));
});

test('private retained material discovery uses case read scope and rejects anonymous requests',async()=>{
 assert.equal(resolveGatewayOperation('operateSfiCaseWorkspace','read_episode_source')?.scope,'cases:read');
 const {GET}=await import('@/app/api/external/v1/manifest/route');
 assert((await (await GET()).json()).operations.some((o:{id:string})=>o.id==='case-episode-source-read'));
 const {POST}=await import('@/app/api/external/v1/cases/route');
 const r=await POST(new Request('https://systemfriction.org/api/external/v1/cases',{method:'POST',body:JSON.stringify({operation:'read_episode_source',caseId:'test-case'})}));
 assert.equal(r.status,401);
});
