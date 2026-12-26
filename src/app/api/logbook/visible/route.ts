import { NextRequest, NextResponse } from 'next/server';
import { requireRootActor } from '@/root/server';
import { readVisibleLogbookEntries } from '@/memory/logbook/query';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { projectExecutionRecordFromEvent } from '@/agents/runtime/executionRecords';
import type { LogbookScope, LogbookViewer } from '@/memory/logbook/permissions';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const gate = await requireRootActor('logbook.visible.read');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });

  if(request.nextUrl.searchParams.get('view')==='activity'){
    const db=createServiceSupabaseClient();
    const names=['SFI_AGENT_EXECUTED','SFI_AGENT_SKIPPED','SFI_UNIVERSAL_COGNITIVE_CHECKPOINT','SFI_HISTORY_RECONSTRUCTION_PROGRESS','SFI_EVIDENCE_RECONSTRUCTED','SFI_EVENT_RECONSTRUCTED'];
    const result=await db.from('epistemic_events').select('event_id,event_name,occurred_at,epistemic_class,payload,source,hash_self').in('event_name',names).order('sequence',{ascending:false}).limit(100);
    if(result.error)return NextResponse.json({ok:false,error:'Activity history could not be read.'},{status:503});
    const entries=(result.data??[]).map(event=>{
      const exec=projectExecutionRecordFromEvent(event);
      if(exec)return {id:event.event_id,at:event.occurred_at,agent:exec.agentId,title:exec.executed?'Agent execution recorded · '+exec.acceptance.status:'Agent execution skipped',acceptance:exec.acceptance,continuity:exec.continuity,journal:exec.journal,purpose:exec.purpose,summary:exec.interpretation.summary,observations:exec.interpretation.observations,hypotheses:exec.interpretation.hypotheses,missing:[...exec.acceptance.gaps,...exec.interpretation.missingEvidence],recommendations:exec.interpretation.recommendations,reason:exec.governance.reasons,epistemic:event.epistemic_class};
      return {id:event.event_id,at:event.occurred_at,agent:'SFI',title:event.event_name==='SFI_UNIVERSAL_COGNITIVE_CHECKPOINT'?'Cognitive cycle checkpoint':event.event_name==='SFI_HISTORY_RECONSTRUCTION_PROGRESS'?'Historical reconstruction checkpoint':'Reconstruction recorded',purpose:null,summary:'A historical record exists. The checkpoint alone does not establish a verified result.',epistemic:event.epistemic_class};
    });
    return NextResponse.json({ok:true,entries,bounded:true},{headers:{'Cache-Control':'private, no-store'}});
  }
  // Identity and authority come only from the verified session. Query parameters
  // may narrow the result, but can never impersonate a role, user, or email.
  const viewer: LogbookViewer = {
    role: 'root',
    user_id: gate.ctx.user.id,
    email: gate.ctx.user.email ?? null,
  };
  const scope = request.nextUrl.searchParams.get('scope') as LogbookScope | 'all' | null;
  const caseId = request.nextUrl.searchParams.get('case_id');
  return NextResponse.json({
    ok: true,
    entries: await readVisibleLogbookEntries(viewer, { scope: scope ?? 'all', case_id: caseId }),
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}
