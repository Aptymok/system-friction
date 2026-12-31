import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function source(path:string){return readFileSync(join(process.cwd(),path),'utf8');}
function assertOnlyPrimaryStatusPath(){
  // Run this before import to prevent invoking a live legacy reader on RED.
  const body=source('src/memory/data-plane/dataPlaneReconciliationControl.ts');
  assert.doesNotMatch(body,/dataPlaneContinuityStore|primaryMirrorCertification|continuityPostgres|readPrimaryOutboxStatus|probeNeonDataPlane/);
  assert.match(body,/probePrimaryDataPlane/);
}

const PRIMARY_FIXTURE='https://primary-fixture.invalid';
const ENV=['NEXT_PUBLIC_SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','SFI_CONTINUITY_CRON_SECRET','CRON_SECRET'] as const;
async function withLocalPrimary(run:(calls:{url:string,method:string}[],setResponse:(status:number)=>void)=>Promise<void>){
  const before=globalThis.fetch;
  const original=Object.fromEntries(ENV.map(key=>[key,process.env[key]]));
  const calls:Array<{url:string,method:string}>=[];
  let status=200;
  process.env.NEXT_PUBLIC_SUPABASE_URL=PRIMARY_FIXTURE;
  process.env.SUPABASE_SERVICE_ROLE_KEY='local-fixture-only';
  process.env.SFI_CONTINUITY_CRON_SECRET='local-fixture-only';
  globalThis.fetch=async(input,init)=>{
    const url=String(input);
    calls.push({url,method:String(init?.method)});
    assert.equal(url,PRIMARY_FIXTURE+'/rest/v1/profiles?select=user_id&limit=1');
    assert.equal(init?.method,'GET');
    return new Response(status===200?'[]':'fixture sensitive provider detail',{status});
  };
  try{await run(calls,next=>{status=next;});}
  finally{
    globalThis.fetch=before;
    for(const key of ENV){if(original[key]===undefined)delete process.env[key];else process.env[key]=original[key];}
  }
}

test('status reads only bounded primary REST; retired replication fields remain unresolved/not applicable',async()=>{
  assertOnlyPrimaryStatusPath();
  const {readDataPlaneReconciliationStatus}=await import('./dataPlaneReconciliationControl');
  await withLocalPrimary(async(calls)=>{
    const result=await readDataPlaneReconciliationStatus();
    assert.equal(result.contract,'SFI-PRIMARY-DATA-PLANE-STATUS-1.0');
    assert.equal(result.replicationEnabled,false);
    assert.equal(result.primaryRead.state,'READ_CONFIRMED');
    assert.equal(result.primaryRead.httpStatus,200);
    assert.equal(result.primaryRead.scope,'BOUNDED_PRIMARY_PROFILE_SELECT');
    assert.equal(result.primaryWriteState,'NOT_TESTED');
    assert.equal(result.continuityProbeState,'NOT_PERFORMED');
    assert.equal(result.safeRecoveryEligible,false);
    assert.equal(result.blocker,'SFI_REPLICATION_RETIRED_BY_FOUNDER');
    assert.equal(result.primaryOutbox,null);
    assert.equal(result.journal,null);
    assert.equal(result.primaryMirrorCertificate,null);
    assert.equal(result.replication.canonicalParityRequired,false);
    assert.equal(calls.length,1);
  });
});

test('primary read failure or absent configuration remains explicit without a continuity fallback or raw provider detail',async()=>{
  assertOnlyPrimaryStatusPath();
  const {readDataPlaneReconciliationStatus}=await import('./dataPlaneReconciliationControl');
  await withLocalPrimary(async(calls,setResponse)=>{
    setResponse(503);
    const failed=await readDataPlaneReconciliationStatus();
    assert.equal(failed.primaryRead.state,'READ_HTTP_ERROR');
    assert.equal(failed.primaryRead.httpStatus,503);
    assert.equal(failed.replicationEnabled,false);
    assert.doesNotMatch(JSON.stringify(failed),/fixture sensitive provider detail/);
    assert.equal(calls.length,1);
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    const missing=await readDataPlaneReconciliationStatus();
    assert.equal(missing.primaryRead.state,'NOT_CONFIGURED');
    assert.equal(missing.primaryRead.httpStatus,null);
    assert.equal(calls.length,1); // no retry, no alternate provider
  });
});

test('existing cron status route keeps auth and retirement; only GET may perform the bounded primary probe',async()=>{
  assertOnlyPrimaryStatusPath();
  const cron=await import('../../app/api/cron/data-plane-reconcile/route');
  const {NextRequest}=await import('next/server');
  const {attemptBoundedDataPlaneReconciliation}=await import('./dataPlaneReconciliationControl');
  await withLocalPrimary(async(calls)=>{
    const url='http://localhost/api/cron/data-plane-reconcile';
    const denied=await cron.GET(new NextRequest(url));
    assert.equal(denied.status,401);
    assert.equal(calls.length,0);
    const req=new NextRequest(url,{headers:{authorization:'Bearer local-fixture-only'}});
    const observed=await cron.GET(req);
    assert.equal(observed.status,200);
    assert.equal(observed.headers.get('cache-control'),'no-store');
    const status=await observed.json();
    assert.equal(status.effect,'READ');
    assert.equal(status.status.primaryRead.state,'READ_CONFIRMED');
    assert.equal(calls.length,1);
    assert.equal((await cron.POST(req)).status,410);
    assert.equal((await attemptBoundedDataPlaneReconciliation(20)).replicationEnabled,false);
    assert.equal(calls.length,1);
  });
});

test('ROOT, manifest and MCP advertise read-only primary status and mark old write commands retired',()=>{
  const root=source('src/app/api/external/v1/root/operate/route.ts');
  assert.doesNotMatch(root,/attemptBoundedDataPlaneReconciliation|replayVerifiedSourceObservations/);
  assert.match(root,/id: 'data_plane_status', effect: 'READ'/);
  for(const id of ['data_plane_emergency','data_plane_copy_verified'])
    assert.match(root,new RegExp("id: '"+id+"', effect: 'RETIRED_NO_EFFECT'"));
  assert.match(root,/emergency:null,verifiedInsertReplay:null/);
  const manifest=source('src/app/api/external/v1/manifest/route.ts');
  assert.match(manifest,/retiredOperations: \['data_plane_emergency', 'data_plane_copy_verified'\]/);
  assert.doesNotMatch(manifest,/bounded emergency replay command/);
  const gateway=source('src/integrations/mcp/authenticatedGatewayProjection.ts');
  assert.match(gateway,/data_plane_status/);
  assert.match(gateway,/retired replication operations/);
});

test('missing ROOT OAuth blocks the status and both retired operations before any primary or continuity read',async()=>{
  const previous=globalThis.fetch;
  let calls=0;
  globalThis.fetch=async()=>{calls++;throw new Error('NO_NETWORK_LOCAL_FIXTURE');};
  try{
    const {POST}=await import('../../app/api/external/v1/root/operate/route');
    for(const operation of ['data_plane_status','data_plane_emergency','data_plane_copy_verified']){
      const resp=await POST(new Request('http://localhost/api/external/v1/root/operate',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation})
      }));
      assert.equal(resp.status,401);
    }
    assert.equal(calls,0);
  }finally{globalThis.fetch=previous;}
});

test('a network exception is an explicit probe failure, not healthy, not absent data and not a replay invitation',async()=>{
  assertOnlyPrimaryStatusPath();
  const {readDataPlaneReconciliationStatus}=await import('./dataPlaneReconciliationControl');
  const previous=globalThis.fetch;
  const original=Object.fromEntries(ENV.map(key=>[key,process.env[key]]));
  let calls=0;
  process.env.NEXT_PUBLIC_SUPABASE_URL=PRIMARY_FIXTURE;
  process.env.SUPABASE_SERVICE_ROLE_KEY='local-fixture-only';
  globalThis.fetch=async(input,init)=>{
    calls++;
    assert.equal(String(input),PRIMARY_FIXTURE+'/rest/v1/profiles?select=user_id&limit=1');
    assert.equal(init?.method,'GET');
    throw new Error('fixture transport failure; secret not exported');
  };
  try{
    const status=await readDataPlaneReconciliationStatus();
    assert.equal(status.primaryRead.state,'READ_PROBE_FAILED');
    assert.equal(status.primaryRead.httpStatus,null);
    assert.equal(status.dataPlane.primaryLastOkAt,null);
    assert.equal(status.safeRecoveryEligible,false);
    assert.equal(calls,1);
    assert.doesNotMatch(JSON.stringify(status),/secret not exported/);
  }finally{
    globalThis.fetch=previous;
    for(const key of ENV){if(original[key]===undefined)delete process.env[key];else process.env[key]=original[key];}
  }
});
