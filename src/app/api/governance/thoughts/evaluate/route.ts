import { NextResponse } from 'next/server';
import { getServerUserContext } from '@/integrations/server/productionBackend';
import { evaluateThoughtClosure } from '@/core/cognitive/thoughtClosure';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const ctx = await getServerUserContext();

  if (!ctx.user) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));

  const result = await evaluateThoughtClosure({
    actorId: ctx.user.id,
    thoughtType: body?.thoughtType,
    claim: body?.claim,
    evidence: Array.isArray(body?.evidence)
      ? body.evidence
      : Array.from({ length: Number(body?.evidenceCount ?? 0) }, (_, index) => ({
        type: Array.isArray(body?.evidenceTypes) ? body.evidenceTypes[index] ?? 'declared' : 'declared',
        confidence: 0.5,
      })),
    payload: body?.payload && typeof body.payload === 'object' ? body.payload : {},
  });

  return NextResponse.json(result, {
    status: result.ok ? 200 : 400,
  });
}
