import { NextResponse } from 'next/server';
import { requireRootActor, requireRootViewer } from '@/root/server';
import { appendEpistemicEvent, streamEpistemicEvents, reconstructHistoricalEventBatch, HISTORICAL_RECONSTRUCTION_EVENT } from '@/memory/events/eventStore';
import { isEpistemicClass } from '../../../../../packages/events/src/schema';

export const dynamic = 'force-dynamic';

export async function GET() {
  const gate = await requireRootViewer('root.sfi.events.read');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });

  const events = await streamEpistemicEvents('SFI', 200);
  return NextResponse.json({
    ok: events.ok,
    source: 'epistemic_events',
    eventCount: events.data?.length ?? 0,
    events: events.data ?? [],
    ...(events.ok ? {} : { error: 'sfi_event_stream_failed' }),
  }, { status: events.ok ? 200 : 503 });
}

export async function POST(request: Request) {
  const gate = await requireRootActor('root.sfi.events.append');
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });

  const body = await request.json().catch(() => ({}));
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ ok: false, error: 'event_object_required' }, { status: 400 });
  }
  const input = body as Record<string, unknown>;
  if(input.operation==='reconstruct_history'){
    const afterSequence=Number(input.afterSequence??0);
    const throughSequence=input.throughSequence===undefined?undefined:Number(input.throughSequence);
    const limit=Number(input.limit??5);
    if(!Number.isSafeInteger(afterSequence)||afterSequence<0||!Number.isSafeInteger(limit)||limit<1||limit>5||(throughSequence!==undefined&&(!Number.isSafeInteger(throughSequence)||throughSequence<afterSequence)))return NextResponse.json({ok:false,error:'invalid_reconstruction_batch_bounds'},{status:400});
    const result=await reconstructHistoricalEventBatch({actorId:gate.ctx.user.id,afterSequence,throughSequence,limit,persist:input.persist===true});
    return NextResponse.json(result,{status:result.ok?200:503,headers:{'Cache-Control':'private, no-store'}});
  }
  const eventName = typeof input.eventName === 'string' ? input.eventName.trim() : '';
  if(eventName===HISTORICAL_RECONSTRUCTION_EVENT)return NextResponse.json({ok:false,error:'use_historical_reconstruction_operation'},{status:400});
  const epistemicClass = input.epistemicClass;
  const confidence = Number(input.confidence);
  const source = input.source && typeof input.source === 'object' && !Array.isArray(input.source)
    ? input.source as Record<string, unknown>
    : null;
  const sourceId = typeof source?.sourceId === 'string' ? source.sourceId.trim() : '';
  const sourceType = typeof source?.sourceType === 'string' ? source.sourceType.trim() : '';

  if (!eventName || !isEpistemicClass(epistemicClass) || !Number.isFinite(confidence) || confidence < 0 || confidence > 1 || !sourceId || !sourceType) {
    return NextResponse.json({ ok: false, error: 'eventName_epistemicClass_confidence_and_source_required' }, { status: 400 });
  }

  const event = await appendEpistemicEvent({
    eventName,
    epistemicClass: epistemicClass as any,
    confidence,
    payload: 'payload' in input ? input.payload : {},
    occurredAt: typeof input.occurredAt === 'string' ? input.occurredAt : new Date().toISOString(),
    source: { sourceId, sourceType },
    lineage: Array.isArray(input.lineage) ? input.lineage.filter((item): item is string => typeof item === 'string') : [],
    uncertainty: typeof input.uncertainty === 'string' ? input.uncertainty : undefined,
    logbookId: 'SFI',
    actorId: gate.ctx.user.id,
  });

  return NextResponse.json(event, { status: event.ok ? 201 : 400 });
}
