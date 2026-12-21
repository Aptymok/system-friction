import { NextResponse } from 'next/server';
import { requireRootActor, requireRootViewer } from '@/root/server';
import { appendEpistemicEvent, streamEpistemicEvents, reconstructHistoricalEventBatch, HISTORICAL_RECONSTRUCTION_EVENT, PASSPORT_ANALYSIS_EVENT, EVIDENCE_RECONSTRUCTION_EVENT, RECONSTRUCTION_PROGRESS_EVENT } from '@/memory/events/eventStore';
import { analyzePassportRecord } from '@/agents/services/neuralGraphAgent';
import { isEpistemicClass } from '../../../../../packages/events/src/schema';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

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
    // An interpreted backfill advances only after the individual analysis has
    // been saved and read back. Bounded to one model request per HTTP call.
    const investigate=input.investigate===true&&input.persist===true;
    const result=await reconstructHistoricalEventBatch({actorId:gate.ctx.user.id,afterSequence,throughSequence,limit:investigate?1:limit,persist:input.persist===true});
    if(investigate&&result.ok&&result.results?.length){
      const item=result.results[0] as {originalEventId:string};
      try {
        const narrative=await analyzePassportRecord({kind:'event',ref:item.originalEventId,actorId:gate.ctx.user.id});
        if(!narrative.ok||!narrative.reading)return NextResponse.json({...result,ok:false,complete:false,nextAfterSequence:afterSequence,error:narrative.ok?'event_analysis_missing':narrative.error},{status:503,headers:{'Cache-Control':'private, no-store'}});
        return NextResponse.json({...result,results:[{...item,narrative:narrative.reading}]},{headers:{'Cache-Control':'private, no-store'}});
      }catch{
        return NextResponse.json({...result,ok:false,complete:false,nextAfterSequence:afterSequence,error:'event_analysis_unavailable'},{status:503,headers:{'Cache-Control':'private, no-store'}});
      }
    }
    return NextResponse.json(result,{status:result.ok?200:503,headers:{'Cache-Control':'private, no-store'}});
  }
  const eventName = typeof input.eventName === 'string' ? input.eventName.trim() : '';
  if(eventName===PASSPORT_ANALYSIS_EVENT)return NextResponse.json({ok:false,error:'use_passport_analysis_operation'},{status:400});
  if([HISTORICAL_RECONSTRUCTION_EVENT,EVIDENCE_RECONSTRUCTION_EVENT,RECONSTRUCTION_PROGRESS_EVENT].includes(eventName))return NextResponse.json({ok:false,error:'use_historical_reconstruction_operation'},{status:400});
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
