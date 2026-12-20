import { NextResponse } from 'next/server';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';
import { AccessDeniedError, requireFounder } from '@/root/system/access/server';

export const dynamic = 'force-dynamic';

type ActorContext = {
  actorId: string;
  actorRole: string;
  actorType: string;
  permissions: ['MODEL_EXECUTE', 'SYSTEM_ADMIN'] | ['MODEL_EXECUTE'];
  mode: 'authenticated' | 'local_test';
};

function jsonError(status: number, code: string, message: string, details?: unknown) {
  return NextResponse.json({
    ok: false,
    route: '/api/sfi/execution',
    error: {
      code,
      message,
      details,
    },
  }, { status });
}

function localExecutionToken(request: Request) {
  return request.headers.get('x-sfi-local-execution-token') ?? '';
}

function localExecutionEnabled(request: Request) {
  const expected = process.env.SFI_EXECUTION_LOCAL_TOKEN;
  const hostname = new URL(request.url).hostname;
  const loopback = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
  return (
    loopback &&
    Boolean(expected) &&
    localExecutionToken(request) === expected
  );
}

async function resolveActor(request: Request): Promise<ActorContext> {
  if (localExecutionEnabled(request)) {
    return {
      actorId: 'LOCAL_SFI_EXECUTION_ACTOR',
      actorRole: 'LOCAL_TEST',
      actorType: 'SYSTEM',
      permissions: ['MODEL_EXECUTE'],
      mode: 'local_test',
    };
  }

  const gate = await requireFounder();
  return {
    actorId: gate.user.id,
    actorRole: gate.profile?.role === 'system' ? 'SYSTEM_ADMIN' : 'FOUNDER',
    actorType: 'USER',
    permissions: ['MODEL_EXECUTE', 'SYSTEM_ADMIN'],
    mode: 'authenticated',
  };
}

function sanitizeEvent(row: Record<string, unknown>) {
  return {
    id: row.id,
    eventId: row.event_id,
    eventName: row.event_name,
    logbookId: row.logbook_id,
    epistemicClass: row.epistemic_class,
    confidence: row.confidence,
    payload: row.payload,
    occurredAt: row.occurred_at,
    createdAt: row.created_at,
  };
}

async function readObservableExecutions(trace: string | null) {
  const service = createServiceSupabaseClient();
  let query = service
    .from('epistemic_events')
    .select('id,event_id,event_name,logbook_id,epistemic_class,confidence,payload,occurred_at,created_at')
    .like('event_name', 'sfi.pipeline.%')
    .order('occurred_at', { ascending: false })
    .limit(trace ? 200 : 50);

  if (trace) {
    query = query.eq('logbook_id', trace);
  }

  const { data, error } = await query;
  if (error) {
    return {
      ok: false,
      error: error.message,
      events: [],
    };
  }

  const events = (data ?? []).map((row) => sanitizeEvent(row as Record<string, unknown>));
  const latestTrace = events[0]?.logbookId ?? null;
  const traceEvents = trace
    ? events
    : events.filter((event) => event.logbookId === latestTrace);

  return {
    ok: true,
    trace: trace ?? latestTrace,
    events: traceEvents,
    agentStates: traceEvents
      .filter((event) => event.eventName === 'sfi.pipeline.agent.executed' || event.eventName === 'sfi.pipeline.agent.failed')
      .map((event) => {
        const payload = event.payload && typeof event.payload === 'object'
          ? event.payload as Record<string, any>
          : {};
        const result = payload.result && typeof payload.result === 'object'
          ? payload.result as Record<string, any>
          : {};
        const agent = payload.agent && typeof payload.agent === 'object'
          ? payload.agent as Record<string, any>
          : {};
        return {
          agentId: agent.id ?? event.eventName,
          name: agent.name ?? agent.id ?? event.eventName,
          status: event.eventName === 'sfi.pipeline.agent.failed'
            ? 'FAILED'
            : result.status === 'SUCCESS'
              ? 'OPERATIONAL'
              : 'BLOCKED',
          resultStatus: result.status ?? 'FAILED',
          confidence: result.confidence ?? event.confidence,
          durationMs: payload.durationMs ?? null,
        };
      }),
  };
}

export async function GET(request: Request) {
  try {
    await resolveActor(request);
    const url = new URL(request.url);
    const trace = url.searchParams.get('trace');
    const result = await readObservableExecutions(trace);
    if (!result.ok) {
      return jsonError(503, 'OBSERVABILITY_UNAVAILABLE', 'Could not read persisted SFI execution trace.', result.error);
    }
    return NextResponse.json({
      ok: true,
      route: '/api/sfi/execution',
      observability: { ...result, source: 'HISTORICAL_PIPELINE_RECEIPTS', currentCycle: '/api/external/v1/signal' },
    });
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      return jsonError(error.status, error.code, error.message);
    }
    return jsonError(500, 'SFI_EXECUTION_READ_FAILED', 'SFI execution observability failed.');
  }
}

// Historic traces remain readable. Raw caller payloads cannot be silently
// promoted to admitted evidence or replayed under the modern authority contract.
export async function POST(request: Request) {
  try {
    await resolveActor(request);
    return jsonError(410, 'LEGACY_PIPELINE_RETIRED',
      'The fixed-order pipeline is retired. Use the governed signal cycle or the ROOT cognitive execution contract.', {
        cycle: '/api/external/v1/signal',
        rootCapability: '/api/root/cognitive-runtime',
        historicalRead: 'GET /api/sfi/execution?trace=<logbookId>',
        returnObservation: 'NOT_OBSERVED',
      });
  } catch (error) {
    if (error instanceof AccessDeniedError) return jsonError(error.status, error.code, error.message);
    return jsonError(500, 'SFI_EXECUTION_AUTH_FAILED', 'Could not establish execution authority.');
  }
}
