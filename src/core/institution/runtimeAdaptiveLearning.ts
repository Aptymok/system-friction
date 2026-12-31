import 'server-only';
import {agentScope} from '@/agents/runtime/agentContinuity';
import {parseExplicitUtcInstant} from '@/core/cycle/universalReturnContrastIdempotency';
import type {KernelContext} from '@/agents/runtime/kernelContext';
import {readAdaptiveUniversalLearningContext,SFI_CT_ADAPTIVE_LEARNING_CONTEXT} from '@/core/cognitive-twin/adaptiveLearningContext';

type AdaptiveRead=typeof readAdaptiveUniversalLearningContext;
type Input={consume:boolean;sourceCutoff:string;scopeContext?:KernelContext;adaptiveScope?:{tenantId:string;actorId:string}};
export async function readRuntimeAdaptiveLearning(input:Input,read:AdaptiveRead=readAdaptiveUniversalLearningContext){
 if(!input.consume)return {contract:SFI_CT_ADAPTIVE_LEARNING_CONTEXT,sourceCutoff:input.sourceCutoff,adaptiveCandidates:[],promotedCandidateIds:[],rejectedCandidateIds:[],warning:null,boundary:'CT AVAILABLE but not consumed; adaptive learning is withheld from this execution.',applicability:'NOT_CONSUMED' as const};
 // Only the private symbol installed by the institutional server entry can
 // declare this non-tenant context. Never read any tenant adaptive state here,
 // even if the context's serializable metadata includes tenant-like fields.
 if(input.scopeContext && agentScope(input.scopeContext)?.kind==='INSTITUTIONAL_SYSTEM'){
  const cutoff=parseExplicitUtcInstant(input.sourceCutoff)?.canonical??null;
  return {contract:SFI_CT_ADAPTIVE_LEARNING_CONTEXT,sourceCutoff:cutoff,adaptiveCandidates:[],promotedCandidateIds:[],rejectedCandidateIds:[],warning:cutoff===null?'ADAPTIVE_SCOPE_OR_CUTOFF_REQUIRED':null,boundary:'Tenant-specific adaptive learning is withheld from this trusted institutional system scope; no tenant data read, canon mutation, authority or RETURN claimed.',applicability:cutoff===null?'SCOPE_OR_CUTOFF_INVALID' as const:'NOT_APPLICABLE_INSTITUTIONAL_SCOPE' as const};
 }
 // Existing human/externally authenticated entry points install the private
 // tenant owner marker; serialized checkpoint continuation does not restore it.
 // Until a verified server-side re-entry binds the owner, withhold tenant data.
 // A provider actor alias is not assumed equivalent to the canonical owner.
 const trustedScope=input.scopeContext?agentScope(input.scopeContext):null;
 const cutoff=parseExplicitUtcInstant(input.sourceCutoff)?.canonical??null;
 const requested=input.adaptiveScope;
 if(!cutoff||!requested?.tenantId||!requested.actorId||trustedScope?.kind!=='TENANT_OWNER'||trustedScope.tenantId!==requested.tenantId||trustedScope.ownerId!==requested.actorId){
  return {contract:SFI_CT_ADAPTIVE_LEARNING_CONTEXT,sourceCutoff:cutoff,adaptiveCandidates:[],promotedCandidateIds:[],rejectedCandidateIds:[],warning:!cutoff||!requested?.tenantId||!requested.actorId?'ADAPTIVE_SCOPE_OR_CUTOFF_REQUIRED':'ADAPTIVE_TRUSTED_TENANT_SCOPE_REQUIRED',boundary:'Adaptive tenant read withheld because exact trusted tenant, owner and cutoff binding is not established; no data read.',applicability:'SCOPE_OR_CUTOFF_INVALID' as const};
 }
 const result=await read(6,input.sourceCutoff,requested);
 return {...result,applicability:result.warning?'SCOPED_READ_UNAVAILABLE' as const:'SCOPED_READ' as const};
}
