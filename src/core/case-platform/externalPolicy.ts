import type { SfiCaseStatus } from '@/core/contracts/sfi';

export const SFI_EXTERNAL_CASE_TRANSITIONS = [
  'DRAFT',
  'OPEN',
  'OBSERVING',
  'ANALYZING',
  'AWAITING_GOVERNANCE',
  'CLOSED',
  'REJECTED',
] as const satisfies readonly SfiCaseStatus[];

export const SFI_EXTERNAL_CASE_TRANSITION_SET = new Set<SfiCaseStatus>(SFI_EXTERNAL_CASE_TRANSITIONS);

export const SFI_EXTERNAL_CASE_RESERVED_TRANSITIONS = [
  'INTERVENING',
  'AWAITING_RETURN',
] as const satisfies readonly SfiCaseStatus[];

/** Explicit documentary disposition: no implicit administrative close and no
 * evidence, certainty, material RETURN or authority can be manufactured here. */
export function parseDocumentaryClosure(body:Record<string,unknown>) {
  const str=(value:unknown)=>typeof value==='string'?value.trim():'';
  const caseId=str(body.caseId), note=str(body.reason), expectedInputHash=str(body.expectedInputHash), expectedReportId=str(body.expectedReportId);
  const closureMode=body.closureMode;
  if(!caseId||caseId.length>100||body.confirmation!==true) throw new Error('SFI_CASE_DOCUMENTARY_CLOSURE_CONFIRMATION_REQUIRED');
  if(closureMode!=='INCONCLUSIVE'&&closureMode!=='CERTIFIED') throw new Error('SFI_CASE_DOCUMENTARY_CLOSURE_MODE_INVALID');
  if(!note||note.length>2000||!expectedReportId||expectedReportId.length>100||! /^[a-f0-9]{64}$/.test(expectedInputHash)) throw new Error('SFI_CASE_DOCUMENTARY_CLOSURE_BINDING_REQUIRED');
  return {caseId,closureMode,expectedInputHash,expectedReportId,note} as const;
}

export function parseLegacyCaseTransition(body:Record<string,unknown>){
  if(body.status!=='CLOSED')return {};
  const note=typeof body.reason==='string'?body.reason.trim():'';
  if(body.closureMode!=='ADMINISTRATIVE'||body.confirmation!==true||!note||note.length>2000)throw new Error('SFI_CASE_ADMINISTRATIVE_CLOSURE_EXPLICIT_REASON_REQUIRED');
  return {closureMode:'ADMINISTRATIVE' as const,note};
}
export function assertDocumentaryBinding(chain:{inputHash:string;reportRef?:{id:string}|null}|null|undefined,expectedInputHash?:string,expectedReportId?:string){
  if(expectedInputHash&&chain?.inputHash!==expectedInputHash)throw new Error('SFI_CASE_DOCUMENTARY_INPUT_CONFLICT');
  if(expectedReportId&&chain?.reportRef?.id!==expectedReportId)throw new Error('SFI_CASE_DOCUMENTARY_REPORT_CONFLICT');
}
