import { NextResponse } from 'next/server';
import { runNeuralGraphAgent, analyzePassportRecord, readPassportNarrative, type NeuralGraphFilter } from '@/agents/services/neuralGraphAgent';
import { requireRootActor } from '@/root/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

const FILTERS = new Set<NeuralGraphFilter>(['evidence', 'signal', 'prospect', 'hypothesis', 'prediction', 'outcome', 'report', 'atlas', 'moph', 'world_vector', 'amv']);

export async function POST(request: Request) {
  const gate = await requireRootActor('agentic.neural_graph.read');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });

  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  if (body.operation === 'passport_read' || body.operation === 'passport_analyze') {
    const kind = body.kind;
    const ref = body.ref;
    if ((kind !== 'event' && kind !== 'node') || typeof ref !== 'string' || !ref.trim() || ref.length > 240) return NextResponse.json({ok:false,error:'passport_reference_required'}, {status:400});
    try {
      const result = body.operation === 'passport_read'
        ? await readPassportNarrative(kind, ref)
        : await analyzePassportRecord({kind,ref,actorId:gate.ctx.user.id});
      return NextResponse.json(result, {status:result.ok?200:503,headers:{'Cache-Control':'private, no-store'}});
    } catch {
      return NextResponse.json({ok:false,error:'passport_material_unavailable'}, {status:503});
    }
  }
  const filters = Array.isArray(body.filters)
    ? body.filters.filter((item): item is NeuralGraphFilter => typeof item === 'string' && FILTERS.has(item as NeuralGraphFilter))
    : undefined;
  const result = await runNeuralGraphAgent({
    query: typeof body.query === 'string' ? body.query : null,
    filters,
    generateInterpretation: body.generateInterpretation === true,
  });
  return NextResponse.json(result);
}
