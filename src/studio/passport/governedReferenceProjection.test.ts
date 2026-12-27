import test from 'node:test';
import assert from 'node:assert/strict';
import { projectStudioDeclaredProject } from './governedReferenceProjection';
import { readStudioAgentRegistryIdentity, listStudioAgentRegistryIdentities } from '@/agents/runtime/studioAgentRegistryIdentity';

test('only explicit valid project classes are projected, never title or agent identity',()=>{
 assert.deepEqual(projectStudioDeclaredProject({title:'KXTXR',agentId:'field_observer'}),{project:null,status:'UNCLASSIFIED',source:'STUDIO_METADATA_DECLARATION_ONLY',evidenceTransferAuthorized:false});
 for(const value of ['personal','SFI','kxtxr']){
  const result=projectStudioDeclaredProject({passport:{project:value}});
  assert.equal(result.project,value.toUpperCase());assert.equal(result.status,'DECLARED_UNVERIFIED');assert.equal(result.evidenceTransferAuthorized,false);
 }
 assert.equal(projectStudioDeclaredProject({activityProject:'SFI',passport:{project:'PERSONAL'}}).status,'CONFLICT');
 assert.equal(projectStudioDeclaredProject({activityProject:'not_a_project',passport:{project:'SFI'}}).status,'INVALID');
 assert.equal(projectStudioDeclaredProject({activityProject:'SFI',passport:{project:'sfi'}}).project,'SFI');
});

test('studio registry projection exposes capability identity but no institutional execution receipt',()=>{
 const value=readStudioAgentRegistryIdentity('field_observer');
 assert.ok(value);assert.equal(value.registryProject,'SFI');assert.equal(value.lifecycle,'DECLARED_REGISTRY_ONLY');
 assert.equal(value.latestExecutionAt,null);assert.deepEqual(value.executionEvidenceRefs,[]);
 assert.equal(value.observedForThisStudioObject,false);assert.equal(value.activityProject,null);
 assert.equal(readStudioAgentRegistryIdentity('unregistered-agent'),null);
 const all=listStudioAgentRegistryIdentities();
 assert.equal(all.counts.total,all.passports.length);
 assert.equal(all.counts.operational,null);assert.ok(all.passports.every(item=>item.latestExecutionAt===null&&item.executionEvidenceRefs.length===0));
});

test('Studio reference entry points use declaration-only projection, not global agent activity reader',async()=>{
 const fs=await import('node:fs');
 for(const p of ['src/app/api/studio/objects/[id]/passport-evidence/route.ts','src/app/api/studio/objects/[id]/governed-refs/route.ts','src/studio/field/studioFieldState.ts']){
  const source=fs.readFileSync(p,'utf8');assert.doesNotMatch(source,/\breadAgentPassports\s*\(/,p);
 }
 const source=fs.readFileSync('src/app/api/studio/objects/[id]/passport-evidence/route.ts','utf8');assert.match(source,/projectStudioDeclaredProject\(objectRead\.data\.metadata\)/);
});
