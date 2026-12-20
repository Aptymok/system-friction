import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { appendEpistemicEvent } from '@/memory/events/eventStore';
import { authorizeExternalRequest, externalActor } from '@/integrations/auth/externalAuth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const EVENT_NAME = 'external.well_here_we_are.record.persisted';
const LOGBOOK_ID = 'WHA';

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${stable(item)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

export async function POST(request: Request) {
  const auth = authorizeExternalRequest(request, 'journal:write');
  const credential = auth.credential;
  if (!credential) {
    return NextResponse.json({
      ok: false,
      error: 'unauthorized',
      auth: {
        tokenPresent: auth.tokenPresent,
        registryConfigured: auth.registryConfigured,
        scopeAllowed: auth.scopeAllowed,
        requestedScope: 'journal:write',
        acceptedHeaders: ['Authorization: Bearer <token>', 'X-SFI-Token: <token>'],
      },
    }, { status: 401 });
  }

  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const commandId = typeof body.commandId === 'string' ? body.commandId.trim().slice(0, 240) : '';
  const eventType = body.eventType === 'repository_commit' || body.eventType === 'publication' ? body.eventType : null;
  const record = body.record && typeof body.record === 'object' && !Array.isArray(body.record)
    ? body.record as Record<string, unknown> : null;
  if (!commandId || !eventType || !record) {
    return NextResponse.json({ ok: false, error: 'command_id_event_type_and_record_required' }, { status: 400 });
  }

  // Explicit allowlists keep private journal entries, drafts, credentials and local archive data out of SFI.
  let payload: Record<string, unknown>;
  let epistemicClass: 'imported' | 'observed' = 'imported';
  if (eventType === 'repository_commit') {
    const commitSha = typeof record.commitSha === 'string' ? record.commitSha.trim() : '';
    const changedPaths = Array.isArray(record.changedPaths)
      ? record.changedPaths.filter((item): item is string => typeof item === 'string').slice(0, 100)
      : [];
    if (!/^[a-f0-9]{40}$/i.test(commitSha)) {
      return NextResponse.json({ ok: false, error: 'valid_commit_sha_required' }, { status: 400 });
    }
    payload = {
      eventType,
      repository: 'Aptymok/Well-Here-we-are.',
      commitSha,
      branch: typeof record.branch === 'string' ? record.branch.slice(0, 80) : 'main',
      changedPaths,
      repositoryUrl: 'https://github.com/Aptymok/Well-Here-we-are.',
    };
  } else {
    const articleId = typeof record.articleId === 'string' ? record.articleId.trim() : '';
    const title = typeof record.title === 'string' ? record.title.trim().slice(0, 180) : '';
    const slug = typeof record.slug === 'string' ? record.slug.trim().slice(0, 180) : '';
    const publishedAt = typeof record.publishedAt === 'string' ? record.publishedAt : '';
    const excerpt = typeof record.excerpt === 'string' ? record.excerpt.trim().slice(0, 1200) : '';
    const category = typeof record.category === 'string' ? record.category.slice(0, 80) : '';
    const articleUrl = typeof record.articleUrl === 'string' ? record.articleUrl.slice(0, 500) : '';
    const bodyText = typeof record.bodyText === 'string' ? record.bodyText.slice(0, 12000) : '';
    if (!articleId || !title || !slug || !publishedAt || !excerpt) {
      return NextResponse.json({ ok: false, error: 'published_article_fields_required' }, { status: 400 });
    }
    epistemicClass = 'observed';
    payload = {
      eventType,
      publicationState: 'PUBLISHED',
      articleId,
      title,
      slug,
      category,
      publishedAt,
      excerpt,
      bodyText,
      articleUrl,
      sourceRepository: 'Aptymok/Well-Here-we-are.',
    };
  }

  const fingerprint = sha256(stable({ eventType, payload }));
  const eventId = `well-here-we-are:${sha256(commandId)}`;
  const { createServiceSupabaseClient } = await import('@/integrations/supabase/server');
  const db = createServiceSupabaseClient();
  const existing = await db.from('epistemic_events')
    .select('*')
    .eq('event_name', EVENT_NAME)
    .contains('payload', { commandId })
    .limit(1)
    .maybeSingle();
  if (existing.error) {
    return NextResponse.json({ ok: false, error: 'journal_idempotency_lookup_failed', details: existing.error.message }, { status: 503 });
  }
  if (existing.data) {
    const stored = existing.data.payload as Record<string, unknown>;
    if (stored.fingerprint !== fingerprint) {
      return NextResponse.json({ ok: false, error: 'journal_command_id_conflict', commandId, eventId: existing.data.event_id }, { status: 409 });
    }
    return NextResponse.json({ ok: true, idempotent: true, event: existing.data }, { status: 200 });
  }

  const result = await appendEpistemicEvent({
    eventId,
    eventName: EVENT_NAME,
    epistemicClass,
    confidence: null,
    payload: { commandId, fingerprint, ...payload },
    occurredAt: new Date().toISOString(),
    source: { sourceId: 'WELL_HERE_WE_ARE', sourceType: 'independent_editorial_journal' },
    logbookId: LOGBOOK_ID,
    lineage: [`repository:Aptymok/Well-Here-we-are.`, `command:${commandId}`],
    uncertainty: eventType === 'repository_commit'
      ? 'Repository metadata records a code change; it does not establish runtime deployment or operational validation.'
      : 'Publication content was publicly available from the journal endpoint at ingestion time; SFI ingestion does not independently validate its claims.',
    actorId: externalActor(credential),
    returnMode: 'receipt',
  });

  if (!result.ok) {
    return NextResponse.json({ ok: false, error: 'journal_event_persistence_failed', details: result.details ?? result.error }, { status: 503 });
  }
  return NextResponse.json({
    ok: true,
    idempotent: false,
    persisted: true,
    eventId,
    logbookId: LOGBOOK_ID,
    event: result.data,
    authorityBoundary: {
      journalRemainsEditorialSourceOfTruth: true,
      sfiMayClassifyAndReuseAsEvidence: true,
      automaticCanonicalPromotion: false,
      privateJournalDataTransferred: false,
    },
  }, { status: 201 });
}
