import { NextResponse } from 'next/server';
import { requireRootActor, requireRootViewer } from '@/root/server';
import { readInstitutionalEvidenceInventory } from '@/memory/evidence/readInstitutionalEvidenceInventory';
import { readHistoricalReconstructionProgress, advanceHistoricalReconstruction } from '@/memory/events/eventStore';
import { scheduledEgressEnabled } from '@/core/continuity/scheduledEgressGuard';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { readInteractiveCaseIndex } from '@/root/interactiveReadModel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const gate = await requireRootViewer('root.evidence.inventory.read');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });

  // Case labels are membership-scoped. Never query the global tenant case table.
  const [inventoryRead, caseRead, reconstructionRead] = await Promise.allSettled([
    readInstitutionalEvidenceInventory(25),
    readInteractiveCaseIndex(gate.ctx.user.id),
    gate.ctx.isRoot?readHistoricalReconstructionProgress():Promise.resolve(null),
  ]);
  const inventory=inventoryRead.status==='fulfilled'?inventoryRead.value:null;
  const caseIndex=caseRead.status==='fulfilled'?caseRead.value:{cases:[],warnings:['Case index unavailable']};
  const reconstruction=reconstructionRead.status==='fulfilled'?reconstructionRead.value:{ok:false,status:'READ_UNAVAILABLE'};

  return NextResponse.json({
    ok: true,
    status: inventory&&inventory.warnings.length === 0 && caseIndex.warnings.length === 0 ? 'READY' : 'DEGRADED',
    reconstruction,
    scheduledReconstructionEnabled:scheduledEgressEnabled(),
    ...(inventory?{}:{error:'Evidence inventory could not be read'}),
    inventory,
    cases: (caseIndex.cases ?? []).map((item) => ({
      id: item.id, subject: item.subject, status: item.status, updatedAt: item.updatedAt,
    })),
    caseWarnings: caseIndex.warnings,
    caseBoundary: 'Membership-scoped case index; case objects are not copied or admitted as ROOT evidence.',
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}

// Explicit ROOT retry of the same bounded continuation; never run on GET.
export async function POST() {
  const gate=await requireRootActor('root.evidence.reconstruction.advance');
  if(!gate.ok)return NextResponse.json(gate.body,{status:gate.status});
  const primary=await createServiceSupabaseClient().from('sfi_continuity_state').select('mode').eq('id','institution').maybeSingle();
  if(primary.error||!primary.data||primary.data.mode==='EMERGENCY_HALT')return NextResponse.json({ok:false,status:'PRIMARY_AUTHORITY_UNAVAILABLE_OR_HALTED'},{status:503});
  const result=await advanceHistoricalReconstruction(gate.ctx.user.id).catch(()=>({ok:false,status:'RUNTIME_UNAVAILABLE',processed:0}));
  return NextResponse.json(result,{status:result.ok?200:503,headers:{'Cache-Control':'private, no-store'}});
}
