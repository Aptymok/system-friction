/** Owner-scoped Studio can link institutional agent declarations without
 * reading the global activity ledger. A registered role is not evidence
 * of execution by or for a Studio object, tenant, or project. */
import { SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY } from './convergedRegistry';
import { SFI_AGENTIC_CAPABILITIES } from './agenticCapabilityRegistry';

type RegistryIdentity={
  id:string;name:string;namespace:'cognitive_runtime'|'agentic_runtime';
  registryProject:'SFI';registryBound:true;
  lifecycle:'DECLARED_REGISTRY_ONLY';executorBound:null;latestExecutionAt:null;
  executionEvidenceRefs:string[];observedForThisStudioObject:false;
  activityProject:null;epistemicBoundary:'REGISTRY_IDENTITY_NOT_EXECUTION_EVIDENCE';
};
const identity=(id:string,name:string,namespace:RegistryIdentity['namespace']):RegistryIdentity=>({
  id,name,namespace,registryProject:'SFI',registryBound:true,lifecycle:'DECLARED_REGISTRY_ONLY',
  executorBound:null,latestExecutionAt:null,executionEvidenceRefs:[],observedForThisStudioObject:false,
  activityProject:null,epistemicBoundary:'REGISTRY_IDENTITY_NOT_EXECUTION_EVIDENCE',
});
export function listStudioAgentRegistryIdentities(){
  const cognitive=SFI_CONVERGED_COGNITIVE_AGENT_REGISTRY.map(a=>identity(a.id,a.name,'cognitive_runtime'));
  const agentic=SFI_AGENTIC_CAPABILITIES.map(a=>identity(a.id,a.name,'agentic_runtime'));
  const passports=[...cognitive,...agentic].sort((a,b)=>a.name.localeCompare(b.name,'es'));
  return {
    registryProject:'SFI' as const,projection:'STATIC_REGISTRY_DECLARATIONS_ONLY' as const,
    counts:{total:passports.length,cognitive:cognitive.length,agentic:agentic.length,executorBound:null,assigned:null,operational:null,gated:null,degraded:null,missing:null},
    passports,
  };
}
export function readStudioAgentRegistryIdentity(agentId:string):RegistryIdentity|null{
  return listStudioAgentRegistryIdentities().passports.find(a=>a.id===agentId)??null;
}
