import { NextResponse } from 'next/server';
import { requireRootViewer } from '@/root/server';
import { buildOperationalCycle } from '@/methods/scorefriction/operationalCycle';
import { answerAmvOperationalQuestion } from '@/memory/amv/experimentAnswer';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const gate = await requireRootViewer('scorefriction.amv.ask.read');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });
  const body = await request.json().catch(() => ({}));
  const state = await buildOperationalCycle({
    case_id: typeof body.case_id === 'string' ? body.case_id : 'SFI-OP-LOCAL',
    objective: typeof body.objective === 'string' ? body.objective : null,
    scope: body.scope,
    analysis_modes: ['MIHM', 'PSI', 'WORLDSPECT', 'SCOREFRICTION', 'AMV'],
    evaluated_object: body.evaluated_object ?? body.text ?? '',
    run_contrast: true,
  });
  const answer = answerAmvOperationalQuestion(String(body.question ?? ''), state);
  return NextResponse.json({ ok: true, answer, state });
}
