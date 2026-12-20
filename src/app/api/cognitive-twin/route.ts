import { NextRequest, NextResponse } from 'next/server';
import { requireGovernedActor } from '@/core/operational/common';
import { analyzeOperationalInput } from '@/world/observatory/operational/analysis';
import { logOperationalEvent } from '@/world/observatory/operational/storage';

export async function POST(req: NextRequest) {
  const gate = await requireGovernedActor('cognitive_twin.analyze');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });

  const form = await req.formData();
  const text = String(form.get('text') ?? '');
  const file = form.get('file');
  const buffer = file instanceof File ? Buffer.from(await file.arrayBuffer()) : undefined;

  const reading = analyzeOperationalInput({
    text,
    fileName: file instanceof File ? file.name : undefined,
    mimeType: file instanceof File ? file.type : undefined,
    buffer,
  });

  const cognitiveVector = {
    semanticDensity: reading.vector.R_sem,
    coherence: reading.vector.C_s,
    friction: reading.vector.F_s,
    latency: reading.ldi,
    identityTrace: reading.metadata.hash,
  };

  logOperationalEvent('cognitive_twin', { actorId: gate.ctx.user.id, reading, cognitiveVector });

  return NextResponse.json({
    success: true,
    source: 'observatory/operational/analysis',
    cognitiveTwinService: 'available_not_invoked',
    reading,
    vector: cognitiveVector,
  });
}
