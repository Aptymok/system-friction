import type { SfiRealityChain } from './reportAssembler';
import type { projectCaseReconstructionHorizon } from './temporalProvenance';

export const SFI_EPISODE_RECONSTRUCTION = 'SFI-CASE-EPISODE-RECONSTRUCTION-1.0' as const;

type EpisodeInput = {
  caseRecord: { id: string; temporalWindow: unknown };
  realityChain: SfiRealityChain;
  reconstructionHorizon: ReturnType<typeof projectCaseReconstructionHorizon>;
  readiness: { missingSources: readonly string[] };
};

/** This is a voluntary projection of existing Case Platform owners, not a new
 * evidence ledger or a historical snapshot authenticated by a caller's hash. */
export function projectEpisodeReconstruction(input: EpisodeInput, previousInputHash?: string) {
  const {caseRecord, realityChain, reconstructionHorizon}=input;
  if (caseRecord.id !== realityChain.caseId) throw new Error('SFI_EPISODE_CASE_CONFLICT');
  if (previousInputHash !== undefined && !/^[a-f0-9]{64}$/.test(previousInputHash)) {
    throw new Error('SFI_EPISODE_PREVIOUS_HASH_INVALID');
  }
  const issues = new Map<string,{code:string;state:'MISSING'|'BLOCKED'|'CONFLICTED';detail:string;next:string}>();
  const add=(code:string,state:'MISSING'|'BLOCKED'|'CONFLICTED',detail:string,next:string)=>issues.set(code,{code,state,detail,next});
  for(const [i,code] of realityChain.gaps.entries()){
    const state=/MISMATCH|CYCLE|CONFLICT|INVALIDATED/.test(code)?'CONFLICTED':
      /MISSING|UNRESOLVED_REFERENCE|REMOVED_FROM_CASE/.test(code)?'MISSING':'BLOCKED';
    add(code,state,realityChain.gapExplanations[i]??code,realityChain.nextObservation);
  }
  for(const sourceType of input.readiness.missingSources){
    const protocol=/^SOURCE_PROTOCOL_|^DECLARED_BY_PROTOCOL$/.test(sourceType);
    add('REQUIRED_SOURCE:'+sourceType,protocol?'BLOCKED':'MISSING',sourceType,
      protocol?'Resolve the applicable source protocol before searching.':'Recover the specified source within the case boundary and verify its provenance.');
  }
  // Case Horizon is a current inventory, not an actor's retrospective access or
  // an assertion that a missing copy no longer exists.
  if(reconstructionHorizon.status==='READ_INCOMPLETE')add('HORIZON_READ_INCOMPLETE','BLOCKED','Horizon inventory is incomplete.','Reread the authorized case.');
  if(reconstructionHorizon.status==='NOT_ESTABLISHED')add('HORIZON_NOT_ESTABLISHED','MISSING','Registered material has not established reconstruction Horizon.','Recover and assess applicable records without inferring an exact loss time.');
  if(reconstructionHorizon.status==='GAPS_PRESENT')add('HORIZON_GAPS_PRESENT','MISSING','Registered Horizon inventory contains unresolved gaps.','Inspect Horizon gaps and recover only authorized material.');
  const missing=[...issues.values()].filter(i=>i.state==='MISSING');
  const state=missing.length?'MISSING' as const:issues.size?'BLOCKED_OR_CONFLICTED' as const:'RECONSTRUCTED_FROM_REGISTERED_RECORDS' as const;
  return {
    contract:SFI_EPISODE_RECONSTRUCTION,
    mode:previousInputHash===undefined?'RECONSTRUCT' as const:'REBUILD' as const,
    state, episode:{caseId:caseRecord.id,subject:realityChain.subject,scope:realityChain.scope,temporalWindow:caseRecord.temporalWindow},
    realityChain,
    // Existing case Passport and Chain share the same canonical body.
    realityPassport:{contract:realityChain.contract,document:'realityChain',inputHash:realityChain.inputHash,caseId:caseRecord.id},
    reconstructionHorizon,
    missing,issues:[...issues.values()],
    rebuild:previousInputHash===undefined?null:{previousInputHash,previousInputHashAuthority:'CALLER_DECLARED_NOT_VERIFIED' as const,
      currentInputHash:realityChain.inputHash,changed:previousInputHash!==realityChain.inputHash,
      boundary:'New reconstruction from current registered records; prior evidence and its registration time are not rewritten.'},
    next:issues.size?'Consult the existing case source requirements and Evidence Hunter/authorized acquisition surfaces, recover and assess applicable material, then call rebuild_episode with the prior inputHash. Retain unresolved gaps; no external search was executed by this projection.':'Review the reconstructed document and independent verification limits.',
    historicalTruthEstablished:false as const,canonicalPromotion:false as const,executionAuthority:false as const,
  };
}
