import test from 'node:test';
import assert from 'node:assert/strict';
import * as policy from './externalPolicy';
import { GET } from '@/app/api/external/v1/manifest/route';
import { resolveGatewayOperation } from '@/integrations/mcp/authenticatedGatewayProjection';

test('case-owner documentary report and explicit closure contracts are advertised in the case gateway', async()=>{
 const manifest=await (await GET()).json();
 assert.equal(resolveGatewayOperation('operateSfiCaseWorkspace','generate_report')?.scope,'cases:write');
 assert.equal(resolveGatewayOperation('operateSfiCaseWorkspace','close_documentary_case')?.scope,'cases:write');
 assert(manifest.operations.some((o:{id:string})=>o.id==='case-documentary-report'));
 assert(manifest.operations.some((o:{id:string})=>o.id==='case-documentary-close'));
 const {POST}=await import('@/app/api/external/v1/cases/route');
 for(const operation of ['generate_report','close_documentary_case']) assert.equal((await POST(new Request('https://systemfriction.org/api/external/v1/cases',{method:'POST',body:JSON.stringify({operation,caseId:'test'})}))).status,401);
});

test('documentary closure requires explicit mode, confirmation, current input hash, exact report and reason',()=>{
 const parse=(policy as unknown as {parseDocumentaryClosure?:Function}).parseDocumentaryClosure;
 assert.equal(typeof parse,'function');
 const good={caseId:'case-1',closureMode:'INCONCLUSIVE',confirmation:true,expectedInputHash:'a'.repeat(64),expectedReportId:'report-1',reason:'Bounded source recovery exhausted; limitations retained.'};
 assert.deepEqual(parse!(good),{caseId:'case-1',closureMode:'INCONCLUSIVE',expectedInputHash:'a'.repeat(64),expectedReportId:'report-1',note:good.reason});
 for(const bad of [{...good,confirmation:false},{...good,closureMode:'ADMINISTRATIVE'},{...good,expectedInputHash:'bad'},{...good,expectedReportId:''},{...good,reason:''},{...good,closureMode:undefined}]) assert.throws(()=>parse!(bad),/SFI_CASE_DOCUMENTARY_CLOSURE_/);
});

test('explicit administrative closure cannot be confused with documentary closure',()=>{
 const parse=(policy as unknown as {parseLegacyCaseTransition?:Function}).parseLegacyCaseTransition;
 assert.equal(typeof parse,'function');
 assert.deepEqual(parse!({status:'ANALYZING'}),{});
 assert.throws(()=>parse!({status:'CLOSED'}),/ADMINISTRATIVE/);
 assert.throws(()=>parse!({status:'CLOSED',closureMode:'CERTIFIED',reason:'not through legacy transport'}),/ADMINISTRATIVE/);
 assert.deepEqual(parse!({status:'CLOSED',closureMode:'ADMINISTRATIVE',reason:'Owner explicitly withdraws this request',confirmation:true}),{closureMode:'ADMINISTRATIVE',note:'Owner explicitly withdraws this request'});
});

test('exact current chain and report bindings fail closed independently',()=>{
 const assertBindings=(policy as unknown as {assertDocumentaryBinding?:Function}).assertDocumentaryBinding;
 assert.equal(typeof assertBindings,'function');
 const chain={inputHash:'a'.repeat(64),reportRef:{id:'report-1'}};
 assert.doesNotThrow(()=>assertBindings!(chain,'a'.repeat(64),'report-1'));
 assert.throws(()=>assertBindings!(chain,'b'.repeat(64),'report-1'),/INPUT_CONFLICT/);
 assert.throws(()=>assertBindings!(chain,'a'.repeat(64),'report-2'),/REPORT_CONFLICT/);
 assert.throws(()=>assertBindings!(null,'a'.repeat(64),'report-1'),/INPUT_CONFLICT/);
});
