import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import { buildAuthenticatedGatewayRequest } from '../integrations/mcp/authenticatedGatewayProjection';

// Execute the actual route with in-memory dependency boundaries; no live DB or API writes.
function harness(runError?: string, traceFailure?: "rejected" | "thrown", projectionOutcome?: "ABSTAIN") {
  const events: Record<string, any>[] = [];
  const runs: Record<string, any>[] = [];
  const reads:string[]=[];
  const hash = (input: unknown) => createHash('sha256').update(JSON.stringify(input)).digest('hex');
  const mocks: Record<string, unknown> = {
    'next/server': { NextResponse: { json: (body: unknown, init?: ResponseInit) => Response.json(body, init) } },
    '@/lab/readModel': { readMethodLabState: async () => ({}) },
    '@/lab/mihmFoundationDiagnosticRun': { runMihmFoundationDiagnostic: async (input: Record<string, any>) => {
      if (runError) throw new Error(runError);
      runs.push({ ...input, protocolId: 'mihm_foundation_diagnostic' });
      return { labAnalysisId: 'qa-mihm-analysis', run: { labRunId: 'qa-mihm-run', resultHash: 'qa-mihm-hash', epistemicClass: 'SIMULATED' } };
    } },
    '@/lab/researchPassportPreview': { previewMethodLabRealityPassport: (object: Record<string, any>) => ({ representation: 'READ_ONLY_METHOD_LAB_PREVIEW', sourceObjectId: object.objectId, graphPersisted: false, canonicalAuthority: false }) },
    '@/lab/simulationRun': { runMethodLabSimulation: async (input: Record<string, any>) => {
      if (runError) throw new Error(runError);
      runs.push(input);
      return { labAnalysisId: 'qa-analysis', projectionOutcome, run: { labRunId: 'qa-run', resultHash: 'qa-hash', epistemicClass: 'SIMULATED' } };
    } },
    '@/core/operational/common': { sha256: hash, recordValue: (v: unknown) => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, appendOperationalEvent: async (input: unknown) => {
      if (traceFailure === "thrown") throw new Error("trace unavailable");
      if (traceFailure === "rejected") return { ok: false, error: "trace rejected" };
      return { ok: true, data: input };
    } },
    '@/integrations/auth/externalAuth': {
      authorizeExternalRequest: (req: Request, scope: string) => ({ credential: req.headers.get('x-test-scope') === scope ? { label: 'qa', role: 'root_delegate', subjectId: 'qa-subject', tenantId: 'sfi', authMethod: 'oauth' } : null }),
      externalActor: () => 'external:qa',
    },
    '@/memory/events/eventStore': { appendEpistemicEvent: async (input: Record<string, any>) => {
      const event = { event_id: input.eventId, event_name: input.eventName, payload: input.payload, confidence: input.confidence, occurred_at: input.occurredAt, lineage: input.lineage, uncertainty: input.uncertainty ?? null, checksum: hash(input.payload), hash_prev: 'previous-event-hash', hash_self: hash(input), schema_version: '1.0', logbook_id: input.logbookId };
      events.push(event);
      return { ok: true, data: event };
    } },
    '@/integrations/supabase/server': { createServiceSupabaseClient: () => ({ from: (table: string) => {
      reads.push(table);
      let commandId = '';
      let projection = '*';
      const query = { select: (columns: string) => { projection = columns; return query; }, eq: () => query, in: () => query, order: () => query, limit: () => query,
        then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: table === 'epistemic_events' ? [...events].reverse() : [], error: null }).then(resolve),
        contains: (_: string, input: { commandId: string }) => { commandId = input.commandId; return query; },
        maybeSingle: async () => {
          const event = events.find(e => e.payload.commandId === commandId);
          return { data: !event ? null : projection === '*' ? event : Object.fromEntries(projection.split(',').map(key => [key, event[key]])), error: null };
        },
      };
      return query;
    } }) },
  };
  const source = readFileSync('src/app/api/external/v1/lab/route.ts', 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports: Record<string, any> = {};
  const require = createRequire(import.meta.url);
  const load = (path: string) => {
    const moduleExports: Record<string, any> = {};
    const code = ts.transpileModule(readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    vm.runInNewContext(code, { exports: moduleExports, require: (id: string) => id === 'server-only' ? {} : id in mocks ? mocks[id] : ['@/core/cycle/humanInteractionPolicy', '@/memory/amv/analysisLearningPolicy', '@/core/case-platform/caseExecutionPolicy', '@/agents/runtime/externalCognitivePeer'].includes(id) || id.startsWith('@/root/governance/') ? {} : require(id), Response, Date });
    return moduleExports;
  };
  mocks['../core/graph/realityChainProjection'] = { buildRealityPassport: () => ({}) };
  const editorial = load('src/lab/researchPassportPreview.ts');
  mocks['./researchPassportPreview'] = editorial;
  mocks['@/lab/researchPassportPreview'] = { ...editorial, ...(mocks['@/lab/researchPassportPreview'] as object) };
  mocks['@/lab/researchObjects'] = load('src/lab/researchObjects.ts');
  mocks['@/lab/researchAssurance'] = load('src/lab/researchAssurance.ts');
  mocks['@/lab/researchReviewDossier'] = load('src/lab/researchReviewDossier.ts');
  vm.runInNewContext(compiled, { exports, require: (id: string) => id in mocks ? mocks[id] : require(id), Response, Date });
  return { events, runs, reads, manifest: async () => (await load('src/app/api/external/v1/manifest/route.ts').GET()).json(), post: async (body: unknown, scope = 'lab:write') => exports.POST(new Request('https://sfi.test/api/external/v1/lab', { method: 'POST', headers: { 'x-test-scope': scope, 'content-type': 'application/json' }, body: JSON.stringify(body) })) as Promise<Response> };
}

test('restricted audit is absent from external state even when an internal bootstrap record exists', async () => {
  const h = harness();
  const response = await h.post({ operation: 'state' }, 'lab:read');
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.ok(!body.research.objects.some((o: Record<string, unknown>) => o.objectId === 'SFI-AUDIT-0001'));
});

test('restricted audit cannot be exported or promoted with lab credentials', async () => {
  const h = harness();
  for (const operation of ['report', 'promote']) {
    const response = await h.post({ operation, objectId: 'SFI-AUDIT-0001' },
      operation === 'report' ? 'lab:read' : 'lab:write');
    assert.equal(response.status, 403, operation);
    assert.equal((await response.json()).error, 'research_disclosure_restricted');
  }
  assert.equal(h.events.length, 0);
});

test('restricted audit cannot be reintroduced into the external event ledger through metadata', async () => {
  const h = harness();
  const response = await h.post({
    operation: 'persist', title: 'Unapproved study snapshot', content: 'Do not publish',
    metadata: { kind: 'METHOD_LAB_RESEARCH_OBJECT', researchObject: {
      objectId: 'SFI-AUDIT-0001', publicationState: 'PUBLIC_DERIVATIVE_READY',
    } },
  });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'research_disclosure_restricted');
  assert.equal(h.events.length, 0);
});

test('all-research report excludes restricted audit while preserving ordinary operation', async () => {
  const h = harness();
  const response = await h.post({ operation: 'report' }, 'lab:read');
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.ok(!body.data.research.objects.some((o: Record<string, unknown>) => o.objectId === 'SFI-AUDIT-0001'));
  const counts=body.data.research.publicationStateCounts;
  assert.equal(Object.values(counts).reduce((sum:number,n)=>sum+Number(n),0),body.data.research.objects.length);
  for(const state of Object.keys(counts))assert.equal(counts[state],body.data.research.objects.filter((o:Record<string,unknown>)=>o.publicationState===state).length);
});

test('ROOT report and promotion enforce restricted study gate without erasing internal research', () => {
  const route = readFileSync('src/app/api/root/method-lab/research/route.ts', 'utf8');
  assert.ok(route.includes("if (isResearchDisclosureRestricted(objectId))"));
  assert.ok(route.includes("object.publicationState !== 'PRIVATE'"));
  const registry = readFileSync('src/lab/researchObjects.ts','utf8');
  assert.ok(registry.includes("objectId: 'SFI-AUDIT-0001'"));
  assert.ok(registry.includes("publicationState: 'PRIVATE'"));
  assert.ok(!registry.includes('2458'), 'no unverified institutional sample count in public bootstrap code');
  assert.ok(!registry.includes('INEGI warranty workflow'), 'institutional source label not in public bootstrap');
});

test('research promotion rejects a Lab-write-only credential without creating authority', async () => {
  const h = harness();
  const result = await h.post({
    operation: 'promote', objectId: 'SFI-KNIGHT-2012-TRIPLE-RESEARCH-001',
    expectedVersion: '0.4.0', expectedPackageHash: 'a'.repeat(64),
  }, 'lab:write');
  assert.equal(result.status, 403);
  assert.equal((await result.json()).error, 'institutional_root_oauth_and_propose_scope_required');
  assert.equal(h.events.length, 0);
});

test('publication executor requires execute plus lab:read and cannot self-authorize via MCP',async()=>{
  const h=harness();
  for(const operation of ['export_hub_package','pending_hub_publications','verify_hub_delivery']){
    const body={operation,proposalId:'proposal',expectedVersion:'1.0',expectedPackageHash:'a'.repeat(64)};
    const denied=await h.post(body,'execute');
    assert.equal(denied.status,403);
    assert.equal((await denied.json()).error,'institutional_root_oauth_execute_and_lab_read_required');
  }
  const selfApproval=await h.post({operation:'authorize_hub_publication'},'execute');
  assert.equal(selfApproval.status,400);
  assert.equal(h.events.length,0);
});

test('research promotion scope stays lab:write; governance and ROOT checks are additional server-side gates', () => {
  const request = buildAuthenticatedGatewayRequest({
    operationId: 'operateSfiLab',
    body: { operation: 'promote', objectId: 'SFI-KNIGHT-2012-TRIPLE-RESEARCH-001',
      expectedVersion: '0.4.0', expectedPackageHash: 'a'.repeat(64) },
  });
  assert.equal(request.scope, 'lab:write');
  assert.equal(request.body.operation, 'promote');
});

test('persist rejects non-string title/content without coercing objects into evidence', async () => {
  for (const body of [{ title: {}, content: 'text' }, { title: 'title', content: { text: 'nested' } }]) {
    const h = harness();
    assert.equal((await h.post({ operation: 'persist', ...body })).status, 400);
    assert.equal(h.events.length, 0);
  }
});

test('research persist rejects unsupported returnState before writing an event', async () => {
  const h = harness();
  const bad = await h.post({
    operation: 'persist', title: 'SFI Corrigibility Test 001', content: 'Readback regression',
    metadata: { kind: 'METHOD_LAB_RESEARCH_OBJECT', researchObject: {
      objectId: 'SFI-CORRIGIBILITY-TEST-001',
      returnState: 'OCTOBER_NOT_OBSERVED',
    } },
  });
  assert.equal(bad.status, 400);
  const error = await bad.json();
  assert.equal(error.error, 'method_lab_research_return_state_invalid');
  assert.ok(error.acceptedReturnStates.includes('PENDING'));
  assert.equal(h.events.length, 0, 'invalid return state must not leave a persisted event');

  const good = await h.post({
    operation: 'persist', title: 'SFI Corrigibility Test 001', content: 'Valid successor event',
    metadata: { kind: 'METHOD_LAB_RESEARCH_OBJECT', researchObject: {
      objectId: 'SFI-CORRIGIBILITY-TEST-001',
      returnState: 'PENDING',
      state: 'OCTOBER_BLOCKED_DATA_HISTORICAL_REPRODUCED',
    } },
  });
  assert.equal(good.status, 201);
  assert.equal(h.events.length, 1);
  assert.equal(h.events[0].payload.metadata.researchObject.returnState, 'PENDING');
});

test('persist and report(commandId) preserve retrospective provenance with idempotency', async () => {
  const h = harness();
  const body = { operation: 'persist', commandId: 'qa-retrospective', title: 'External research', content: 'Bounded source reconstruction', source: 'outside_sfi_method_lab', confidence: 0, refs: ['pdf:sha256:qa'], metadata: { origin: 'outside_sfi_method_lab', conductedAt: '2026-09-21', registrationType: 'RETROSPECTIVE', state: 'EXPERIMENTAL', canonicalPromotion: false, independentReproducibility: 'PENDING' } };
  const created = await h.post(body);
  assert.equal(created.status, 201);
  const receipt = await created.json();
  const replay = await h.post(body);
  assert.equal((await replay.json()).idempotent, true);
  assert.equal(h.events.length, 1);
  const report = await h.post({ operation: 'report', commandId: body.commandId }, 'lab:read');
  assert.equal(report.status, 200);
  const read = await report.json();
  assert.equal(read.event.event_id, receipt.event.event_id);
  assert.deepEqual(read.event, receipt.event, 'read-back must preserve the complete original receipt, including chain verification fields');
  assert.deepEqual(read.event.payload.metadata, body.metadata);
  assert.notEqual(read.event.occurred_at.slice(0, 10), body.metadata.conductedAt);
  assert.equal((await h.post({ ...body, content: 'changed' })).status, 409);
  assert.equal(h.events.length, 1);
});

test('receipt read requires lab:read and returns missing honestly', async () => {
  const h = harness();
  assert.equal((await h.post({ operation: 'report', commandId: 'absent' }, 'lab:write')).status, 401);
  assert.equal((await h.post({ operation: 'report', commandId: 'absent' }, 'lab:read')).status, 404);
});

test('published Lab run example passes MCP projection and runtime; every required field is enforced', async () => {
  const h = harness();
  const manifest = await h.manifest();
  const published = manifest.operations.find((op: any) => op.id === 'lab-run');
  assert.ok(published.body.example, 'manifest must publish the accepted payload');
  const schema = JSON.parse(readFileSync('public/openapi.json', 'utf8')).components.schemas.LabRequest;
  const required = schema.oneOf.find((branch: any) => branch.properties.operation.enum.includes('run')).required;
  assert.deepEqual(published.body.required, required);
  assert.deepEqual(published.body.protocolIds, schema.properties.protocolId.enum);
  for (const protocolId of published.body.protocolIds) {
    const request = buildAuthenticatedGatewayRequest({ operationId: 'operateSfiLab', body: { ...published.body.example, protocolId } });
    assert.equal(request.scope, 'lab:run');
    assert.equal((await h.post(request.body, request.scope)).status, 200);
  }
  for (const field of required) {
    const body = { ...published.body.example };
    delete body[field];
    assert.equal((await h.post(body, 'lab:run')).status, 400);
  }
  assert.equal((await h.post(published.body.example, 'lab:write')).status, 401);
  assert.equal(h.runs.length, published.body.protocolIds.length);
});

test('run rejects unsupported protocols and mixed/blank evidence IDs rather than dropping invalid entries', async () => {
  const h = harness();
  for (const evidenceIds of [[], [' '], ['valid', 7]]) {
    assert.equal((await h.post({ operation: 'run', protocolId: 'economic_simulation', evidenceIds }, 'lab:run')).status, 400);
  }
  const invalid = await h.post({ operation: 'run', protocolId: 'chronos_olympics', evidenceIds: ['valid'] }, 'lab:run');
  assert.equal(invalid.status, 400);
  assert.deepEqual((await invalid.json()).acceptedProtocolIds, ['sociotechnical_simulation', 'economic_simulation', 'mihm_foundation_diagnostic']);
  assert.equal(h.runs.length, 0);
});

test('Lab evidence resolver rejects missing persisted evidence instead of accepting caller IDs', async () => {
  const exports: Record<string, any> = {};
  const query = { select: () => query, in: async () => ({ data: [], error: null }) };
  const code = ts.transpileModule(readFileSync('src/lab/persistedEvidenceResolver.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, require: (id: string) => id === 'server-only' ? {} : { createServiceSupabaseClient: () => ({ from: () => query }) } });
  await assert.rejects(exports.resolveMethodLabEvidence(['missing-row']), /METHOD_LAB_PERSISTED_EVIDENCE_NOT_FOUND:missing-row/);
  await assert.rejects(exports.resolveMethodLabEvidence([]), /METHOD_LAB_EVIDENCE_IDS_REQUIRED/);
});

test('Method Lab evidence resolver rejects unassessed confidence instead of converting it to zero', async () => {
  const loadResolver = (tables: Record<string, Record<string, unknown>[]>) => {
    const exports: Record<string, any> = {};
    const code = ts.transpileModule(readFileSync('src/lab/persistedEvidenceResolver.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    const db = { from: (table: string) => {
      const query = {
        select: () => query,
        in: async () => ({ data: tables[table] ?? [], error: null }),
      };
      return query;
    } };
    vm.runInNewContext(code, { exports, require: (id: string) => id === 'server-only' ? {} : { createServiceSupabaseClient: () => db } });
    return exports.resolveMethodLabEvidence as (ids: string[]) => Promise<Array<{ confidence: number }>>;
  };

  const rootResolver = loadResolver({
    root_evidence_entries: [{ id: 'root-evidence-null', evidence_type: 'test', epistemic_event_id: 'event-null', created_at: '2026-12-05T00:00:00.000Z' }],
    sfi_evidence_ledger: [],
    epistemic_events: [{ event_id: 'event-null', confidence: null, epistemic_class: 'observed', occurred_at: '2026-12-05T00:00:00.000Z' }],
  });
  await assert.rejects(rootResolver(['root-evidence-null']), /METHOD_LAB_EVIDENCE_CONFIDENCE_UNASSESSED/);

  const ledgerResolver = loadResolver({
    root_evidence_entries: [],
    sfi_evidence_ledger: [{ id: 'ledger-evidence-null', evidence_kind: 'test', trust_score: null, created_at: '2026-12-05T00:00:00.000Z' }],
  });
  await assert.rejects(ledgerResolver(['ledger-evidence-null']), /METHOD_LAB_EVIDENCE_CONFIDENCE_UNASSESSED/);

  const zeroResolver = loadResolver({
    root_evidence_entries: [],
    sfi_evidence_ledger: [{ id: 'ledger-evidence-zero', evidence_kind: 'test', trust_score: 0, created_at: '2026-12-05T00:00:00.000Z' }],
  });
  const [zero] = await zeroResolver(['ledger-evidence-zero']);
  assert.equal(zero.confidence, 0, 'an explicitly assessed zero remains distinct from unassessed null');
});

test('published research metadata survives MCP, receipt and real object projection without duplicate creation', async () => {
  const h = harness();
  const researchMetadata = { kind: 'METHOD_LAB_RESEARCH_OBJECT', origin: 'outside_sfi_method_lab', conductedAt: '2026-09-21', registration: 'retrospective', canonicalPromotion: false, researchObject: { objectId: 'qa-research', title: 'Bounded research', state: 'EXPERIMENTAL', returnState: 'PENDING', evidenceRefs: ['source-pdf'], limitations: ['Independent reproducibility NOT ESTABLISHED'] } };
  const body = { operation: 'persist', commandId: 'qa-research-registration', title: 'Bounded research', content: 'Source reconstruction', researchMetadata };
  const projected = buildAuthenticatedGatewayRequest({ operationId: 'operateSfiLab', body });
  const schema = JSON.parse(readFileSync('public/openapi.json', 'utf8')).components.schemas.LabRequest;
  assert.equal(schema.properties.researchMetadata.type, 'object', 'legacy manifest payload must also be documented in OpenAPI');
  assert.deepEqual(schema.not.required, ['metadata', 'researchMetadata']);
  assert.equal((await h.post(projected.body, projected.scope)).status, 201);
  const receipt = await (await h.post({ operation: 'report', commandId: body.commandId }, 'lab:read')).json();
  assert.deepEqual(receipt.event.payload.metadata, { ...researchMetadata, researchObject: { ...researchMetadata.researchObject, editorialContract: 'SFI-RESEARCH-EDITORIAL-1.0' } });
  const report = await h.post({ operation: 'report', objectId: 'qa-research' }, 'lab:read');
  assert.equal(report.status, 200);
  const object = (await report.json()).researchObject;
  assert.equal(object.state, 'DISCLOSURE_NOT_AUTHORIZED');
  assert.equal(receipt.event.payload.metadata.researchObject.state,'EXPERIMENTAL','genuine requester receipt retains actual persisted research state');
  assert.equal(object.source, 'EXTERNAL_AGENT');
  assert.equal(object.returnState, 'PENDING');
  const passportReport = await (await h.post({ operation: 'report', objectId: 'qa-research' }, 'lab:read')).json();
  assert.equal(passportReport.researchPassportPreview?.representation, 'READ_ONLY_METHOD_LAB_PREVIEW');
  assert.equal(passportReport.researchAssurance?.p3CertificationStatus, 'NOT_CERTIFIED');
  assert.equal(passportReport.researchReviewDossier?.certificationStatus, 'NOT_CERTIFIED');
  assert.equal(passportReport.researchReviewDossier?.transportAuthorized, false);
  assert.equal(passportReport.researchReviewDossier?.independentReviewStatus, 'PENDING');
  assert.equal(passportReport.researchReviewDossier?.p0FreshIntegrityReceipt, 'NOT_ATTACHED_MUST_BE_CAPTURED_AT_APPROVAL');
  assert.equal(passportReport.researchAssurance?.p5PublicationStatus, 'NOT_PUBLISHED_BY_ASSESSMENT');
  assert.equal(passportReport.researchAssurance?.eligibleForGovernedReview, false, 'a private research object cannot pass a public assurance boundary');
  assert.equal(passportReport.researchPassportPreview?.graphPersisted, false);
  assert.equal(passportReport.publicationPackage,null,'private objects have no external publication package');
  assert.equal(passportReport.researchObject.title,'Institutional research — disclosure not authorized');
  assert.ok(!JSON.stringify(passportReport).includes('source-pdf'),'raw source references stay in ROOT review');
  assert.ok(!JSON.stringify(passportReport).includes('Bounded research'),'private title not exposed in external ordinary review');
  assert.ok(!h.reads.includes('sfi_lab_analyses')&&!h.reads.includes('sfi_cognitive_twin_evaluations'),'object-scoped report does not query unrelated tables');
  const { researchMetadata: ignored, ...canonical } = body;
  assert.equal((await h.post({ ...canonical, metadata: researchMetadata })).status, 200);
  assert.equal(h.events.length, 1);
  assert.equal((await h.post({ ...canonical, metadata: { ...researchMetadata, conductedAt: '2026-09-22' } })).status, 409, 'metadata correction cannot silently rewrite an existing command');
  assert.equal(h.events.length, 1);
});

test('explicit null research confidence survives source normalization and public package as NOT_ASSESSED', async () => {
  const h = harness();
  const objectId = 'qa-confidence-null';
  const initial = { objectId, objectClass: 'RESEARCH', title: 'Confidence boundary',
    publicationState: 'PUBLIC_DERIVATIVE_READY', confidence: 0,
    epistemicState: 'NOT_TESTED', returnState: 'NOT_APPLICABLE', version: '1.0.0' };
  assert.equal((await h.post({operation:'persist',commandId:'qa-confidence-zero',title:'Confidence boundary',
    content:'Explicitly calibrated zero in test fixture',metadata:{kind:'METHOD_LAB_RESEARCH_OBJECT',researchObject:initial}})).status, 201);
  const corrected = { ...initial, version:'1.0.1', confidence:null };
  assert.equal((await h.post({operation:'persist',commandId:'qa-confidence-null',title:'Confidence boundary',
    content:'Explicitly unassessed confidence, not zero',metadata:{kind:'METHOD_LAB_RESEARCH_OBJECT',researchObject:corrected}})).status, 201);
  const result = await h.post({operation:'report',objectId},'lab:read');
  assert.equal(result.status,200);
  const json = await result.json();
  assert.equal(json.researchObject.version,'1.0.1');
  assert.equal(json.researchObject.confidence,null,'null must override earlier assessed zero');
  assert.equal(json.publicationPackage.manifest.object.confidence,null);
  const trace = json.publicationPackage.files.find((f: {path:string})=>f.path==='PUBLIC_TRACE.md');
  assert.ok(trace.sha256&& !('content' in trace),'READY review returns fingerprint only; exact bytes require authorized egress');
  assert.equal(json.publicationPackage.contentOmitted,true);
  assert.equal(json.publicationPackage.transportAuthorized,false);
});

test('external private and working research review cannot retrieve package bytes; reviewer flag needs sovereign scope',async()=>{
 const h=harness();
 for(const publicationState of ['PRIVATE','WORKING']){
   const objectId='QA-'+publicationState;
   const payload={objectId,objectClass:'RESEARCH',title:'SECRET_TITLE',publicTitle:'SECRET_CANDIDATE_TITLE',summary:'SECRET_RAW_SUMMARY',publicSummary:'SECRET_PUBLIC_DRAFT',evidenceRefs:['PRIVATE_SOURCE'],publicationState,state:'SECRET_PRIVATE_STATE',version:'SECRET_PRIVATE_VERSION',method:'SECRET_METHOD'};
   assert.equal((await h.post({operation:'persist',commandId:objectId,title:'internal',content:'private record',metadata:{kind:'METHOD_LAB_RESEARCH_OBJECT',researchObject:payload}})).status,201);
   const report=await (await h.post({operation:'report',objectId},'lab:read')).json();
   assert.equal(report.publicationPackage,null);assert.equal(report.researchObject.objectId,objectId);
   assert.equal(report.researchObject.state,'DISCLOSURE_NOT_AUTHORIZED');assert.equal(report.researchObject.version,'WITHHELD');
   for(const secret of ['SECRET_TITLE','SECRET_CANDIDATE_TITLE','SECRET_RAW_SUMMARY','SECRET_PUBLIC_DRAFT','PRIVATE_SOURCE','SECRET_PRIVATE_STATE','SECRET_PRIVATE_VERSION','SECRET_METHOD'])assert.ok(!JSON.stringify(report).includes(secret),secret);
   const denied=await h.post({operation:'report',objectId,reviewerPreview:true},'lab:read');
   assert.equal(denied.status,403);
 }
 assert.ok(!h.reads.includes('sfi_lab_analyses')&&!h.reads.includes('sfi_cognitive_twin_evaluations'));
 const record=h.events.find(e=>e.payload.commandId==='QA-PRIVATE');
 delete record?.payload.requesterPrincipal;
 const legacy=await h.post({operation:'report',commandId:'QA-PRIVATE'},'lab:read');
 assert.equal(legacy.status,403,'unbound legacy receipts require explicit ROOT reviewer');
});

test('malformed or ambiguous metadata is rejected instead of silently discarded', async () => {
  for (const metadata of [[], 'text', null]) {
    const h = harness();
    assert.equal((await h.post({ operation: 'persist', title: 't', content: 'c', metadata })).status, 400);
    assert.equal(h.events.length, 0);
  }
  const h = harness();
  assert.equal((await h.post({ operation: 'persist', title: 't', content: 'c', metadata: { origin: 'one' }, researchMetadata: { origin: 'two' } })).status, 400);
  assert.equal(h.events.length, 0);
});

test('a persisted simulated run with an unconfirmed external receipt reports a partial outcome without inviting a rerun', async () => {
  for (const failure of ['rejected', 'thrown'] as const) {
    const h = harness(undefined, failure);
    const response = await h.post({operation:'run',protocolId:'economic_simulation',evidenceIds:['qa-evidence']},'lab:run');
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.ok, false);
    assert.equal(body.analysisPersisted, true);
    assert.equal(body.tracePersisted, false);
    assert.equal(body.outcome, 'LAB_ANALYSIS_PERSISTED_TRACE_UNCONFIRMED');
    assert.equal(body.retryAllowed, false);
    assert.equal(body.result.labAnalysisId, 'qa-analysis');
    assert.equal(body.result.run.epistemicClass, 'SIMULATED');
    assert.equal(h.runs.length, 1);
  }
});

test('economic protocol can resolve existing, public measured world evidence without opening that source to other protocols',async()=>{
  const world={id:'world-1',source_id:'worldbank-fp-cpi-totl-zg',publisher:'World Bank',observation_kind:'measurement',source_url:'https://api.worldbank.org/v2/country/WLD/indicator/FP.CPI.TOTL.ZG',observed_at:'2025-12-31T00:00:00Z',released_at:null,fetched_at:'2026-12-17T21:52:25Z',confidence:0.9,payload:{indicator:'FP.CPI.TOTL.ZG',date:'2025',value:3.17},raw_hash:'sha256:qa',availability:'available'};
  const region={...world,id:'region-1',source_id:'inegi-indicators',publisher:'INEGI',observation_kind:'statistical_series_point',source_url:'https://www.inegi.org.mx/servicios/api_indicadores.html',payload:{indicatorId:'qa',geography:'01',referencePeriod:'2026/03',frequency:'TRIMESTRAL',unit:'percent',value:2.8}};
  const enoe={...region,id:'enoe-1',source_id:'inegi-enoe-public',released_at:'2026-11-26T05:59:59.999Z',fetched_at:'2026-12-20T22:00:00Z'};
  const calls:string[]=[];
  const exports:Record<string,any>={};
  const code=ts.transpileModule(readFileSync('src/lab/persistedEvidenceResolver.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const db={from:(table:string)=>{calls.push(table);const q={select:()=>q,in:async()=>({data:table==='world_source_observations'?[world,region,enoe]:[],error:null})};return q;}};
  vm.runInNewContext(code,{exports,require:(id:string)=>id==='server-only'?{}:{createServiceSupabaseClient:()=>db}});
  await assert.rejects(exports.resolveMethodLabEvidence([world.id]),/METHOD_LAB_PERSISTED_EVIDENCE_NOT_FOUND/);
  assert.ok(!calls.includes('world_source_observations'));
  const result=await exports.resolveMethodLabEvidence([world.id],{allowPublicWorldObservations:true});
  assert.equal(result[0].id,world.id);
  assert.equal(result[0].payload.epistemicClass,'IMPORTED');
  assert.equal(result[0].payload.availableAt,world.fetched_at);
  assert.equal(result[0].payload.payload.value,3.17);
  assert.equal(result[0].payload.rawHash,world.raw_hash);
  const regional=await exports.resolveMethodLabEvidence([region.id],{allowPublicWorldObservations:true});
  assert.equal(regional[0].payload.payload.geography,'01');
  assert.equal(regional[0].payload.observationKind,'statistical_series_point');
  assert.equal(regional[0].payload.availableAt,region.fetched_at);
  const official=await exports.resolveMethodLabEvidence([enoe.id],{allowPublicWorldObservations:true});
  assert.equal(official[0].payload.availableAt,enoe.fetched_at,'historical publication does not backdate institutional knowledge');
  assert.equal(official[0].payload.releasedAt,enoe.released_at);
});

test('economic abstention retains persisted analysis without advertising a successful projection',async()=>{
  const h=harness(undefined,undefined,'ABSTAIN');
  const res=await h.post({operation:'run',protocolId:'economic_simulation',evidenceIds:['qa-evidence']},'lab:run');
  const body=await res.json();
  assert.equal(res.status,200);assert.equal(body.ok,false);assert.equal(body.analysisPersisted,true);
  assert.equal(body.tracePersisted,true);assert.equal(body.projectionOutcome,'ABSTAIN');
  assert.equal(body.retryAllowed,false);
});


test('ROOT public ENOE discovery requires comparable measured series, geography, publication and acquisition time',async()=>{
  const metrics=[['participation_rate','percent_of_population_age_15_plus'],['unemployment_rate','percent_of_labor_force'],['underemployment_rate','percent_of_employed_population'],['labor_informality_rate','percent_of_employed_population']];
  const fixture=metrics.flatMap(([name,unit])=>Array.from({length:8},(_,i)=>{
    const ordinal=2024*4+3+i,year=Math.floor(ordinal/4),quarter=ordinal%4+1,observed=Date.UTC(year,quarter*3,1)-1;
    return {id:name+'-'+i,source_id:'inegi-enoe-public',publisher:'INEGI',observation_kind:'statistical_series_point',source_url:'https://www.inegi.org.mx/example.pdf',observed_at:new Date(observed).toISOString(),released_at:new Date(observed+60*86400000).toISOString(),fetched_at:'2026-12-20T20:00:00Z',confidence:.98,payload:{indicatorId:'ENOE:'+name,geography:'01',referencePeriod:year+'-Q'+quarter,frequency:'QUARTERLY',unit,value:i+1},raw_hash:'qa',availability:'available'};
  }));
  let sourceRows=[...fixture,{...fixture[0],id:'other-geo',payload:{...fixture[0].payload,geography:'02'}},{...fixture[0],id:'future-acquisition',fetched_at:'2026-12-21T00:00:00Z'}];
  const calls:unknown[][]=[];
  const exports:Record<string,any>={};
  const code=ts.transpileModule(readFileSync('src/lab/persistedEvidenceResolver.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const q={select:()=>q,eq:(...args:unknown[])=>{calls.push(args);return q;},lte:(...args:unknown[])=>{calls.push(args);return q;},order:()=>q,limit:async(n:number)=>{assert.equal(n,96);return {data:sourceRows,error:null}}};
  vm.runInNewContext(code,{exports,require:(id:string)=>id==='server-only'?{}:{createServiceSupabaseClient:()=>({from:(table:string)=>{assert.equal(table,'world_source_observations');return q;}})}});
  const cutoff='2026-12-20T23:00:00Z';
  const actual=await exports.resolvePublicEnoeEvidence('MX-INEGI:01',cutoff);
  assert.equal(actual.length,32);
  assert.ok(calls.some(a=>a[0]==='payload->>geography'&&a[1]==='01'));
  assert.ok(calls.some(a=>a[0]==='fetched_at'&&a[1]===cutoff));
  assert.ok(actual.every((x:any)=>x.payload.epistemicClass==='IMPORTED'&&x.payload.payload.geography==='01'));
  await assert.rejects(exports.resolvePublicEnoeEvidence('MX-INEGI:99',cutoff),/SCOPE_OR_CUTOFF_INVALID/);
  await assert.rejects(exports.resolvePublicEnoeEvidence('MX-INEGI:01','2026-12-19T23:00:00Z'),/EVIDENCE_INSUFFICIENT/);
  sourceRows=fixture.filter(x=>x.payload.indicatorId!=='ENOE:underemployment_rate');
  await assert.rejects(exports.resolvePublicEnoeEvidence('MX-INEGI:01',cutoff),/EVIDENCE_INSUFFICIENT/);
  sourceRows=fixture.map(x=>({...x,payload:{...x.payload,unit:'unknown'}}));
  await assert.rejects(exports.resolvePublicEnoeEvidence('MX-INEGI:01',cutoff),/EVIDENCE_INSUFFICIENT/);
});


test('automatic international evidence reads exact provider country, vintages and annual history',async()=>{
  const indicators=['NY.GDP.MKTP.KD.ZG','FP.CPI.TOTL.ZG','SL.UEM.TOTL.ZS'];
  const fixture=indicators.flatMap(indicator=>Array.from({length:12},(_,i)=>{
    const date=String(2014+i);
    return {id:indicator+date,source_id:'worldbank-'+indicator,publisher:'World Bank',observation_kind:'measurement',
      source_url:'https://api.worldbank.org/v2/country/IRL/indicator/'+indicator,observed_at:date+'-12-31T23:59:59.999Z',released_at:null,
      fetched_at:'2026-12-20T20:00:00Z',confidence:.9,payload:{indicator,date,countryCode:'IRL',value:i+1},raw_hash:'qa',availability:'available'};
  }));
  let sourceRows=[...fixture,{...fixture[0],id:'wrong-country',payload:{...fixture[0].payload,countryCode:'GBR'}},{...fixture[0],id:'wrong-url',source_url:'https://api.worldbank.org/v2/country/GBR/indicator/'+indicators[0]},{...fixture[0],id:'future-read',fetched_at:'2026-12-21T00:00:00Z'}];
  const calls:unknown[][]=[],exports:Record<string,any>={};
  const code=ts.transpileModule(readFileSync('src/lab/persistedEvidenceResolver.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const q={select:()=>q,eq:(...args:unknown[])=>{calls.push(args);return q;},lte:()=>q,order:()=>q,limit:async(n:number)=>{assert.equal(n,96);return {data:sourceRows,error:null}}};
  vm.runInNewContext(code,{exports,require:(id:string)=>id==='server-only'?{}:{createServiceSupabaseClient:()=>({from:(table:string)=>{assert.equal(table,'world_source_observations');return q;}})}});
  const result=await exports.resolvePublicWorldBankEvidence('IRL','2026-12-20T23:00:00Z');
  assert.equal(result.length,36);assert.ok(result.every((x:any)=>x.payload.payload.countryCode==='IRL'&&x.payload.releasedAt===null));
  assert.ok(calls.some(a=>a[0]==='payload->>countryCode'&&a[1]==='IRL'));
  await assert.rejects(exports.resolvePublicWorldBankEvidence('IRL','2026-12-19T23:00:00Z'),/EVIDENCE_INSUFFICIENT/);
  sourceRows=fixture.filter(x=>x.payload.indicator!==indicators[0]);
  await assert.rejects(exports.resolvePublicWorldBankEvidence('IRL','2026-12-20T23:00:00Z'),/EVIDENCE_INSUFFICIENT/);
});
