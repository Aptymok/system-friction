import { NextRequest, NextResponse } from 'next/server';
import { requireRootViewer } from '@/root/server';
import { buildSfiEvidenceRequirements } from '@/core/case-platform/evidenceRequirements';

export const dynamic = 'force-dynamic';

const ROUTE = '/api/sfi/evidence-requirements';

export async function GET(request: NextRequest) {
  const gate = await requireRootViewer('sfi.evidence-requirements.read');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });
  const proposalId = request.nextUrl.searchParams.get('proposal_id');
  const caseId = request.nextUrl.searchParams.get('case_id')?.trim() || null;
  if (!caseId) {
    return NextResponse.json({ ok: false, route: ROUTE, error: 'case_id_required' }, { status: 400 });
  }

  try {
    return NextResponse.json({
      ok: true,
      route: ROUTE,
      data: await buildSfiEvidenceRequirements({ proposalId, caseId }),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'sfi_evidence_requirements_failed';
    return NextResponse.json({
      ok: false,
      route: ROUTE,
      error: message,
      data: {
        ok: false,
        generated_at: new Date().toISOString(),
        source: 'sfi_evidence_requirements',
        case_id: caseId,
        degraded: true,
        degraded_sources: [{ source: 'sfi_evidence_requirements_route', error: message }],
        current_response: {
          decision: 'unavailable',
          blocking_condition: null,
          target_id: proposalId,
          external_execution_allowed: false,
        },
        items: [],
      },
    }, { status: 500 });
  }
}
