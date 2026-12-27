import { getLatestWorldSpectSnapshotRead, readWorldSpectContextAtCutoff } from '@/world/spect/snapshotStore';
import { isWorldPressureWithheld } from '@/world/spect/source-registry';

export async function readScoreFrictionWorldspect(caseId: string) {
  const cleanCaseId = typeof caseId==='string'?caseId.trim():'';
  if (!cleanCaseId) return { ok: false as const, error: 'case_id_required' };
  const read=await getLatestWorldSpectSnapshotRead();
  if (!read.data) return {ok:true as const,case_id:cleanCaseId,data:null,status:'worldspect_not_ready',warning:read.primaryDiagnostic??'snapshot_unavailable'};
  if(isWorldPressureWithheld(read.data.sources,read.data.raw_payload)){
    const nativeContext=await readWorldSpectContextAtCutoff(new Date().toISOString());
    return {ok:true as const,case_id:cleanCaseId,data:null,status:'worldspect_pressure_withheld',nativeContext,warning:'Native context is not admitted pressure; no contrast can be calculated.'};
  }
  return {ok:true as const,case_id:cleanCaseId,data:null,status:'worldspect_not_ready',warning:'No qualified pressure lens implemented for this consumer.'};
}
