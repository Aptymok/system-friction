import { readFileSync, writeFileSync } from 'node:fs';

const path = 'public/openapi.json';
const api = JSON.parse(readFileSync(path, 'utf8'));
api.components ??= {};
api.components.schemas ??= {};
api.paths ??= {};

const signalRequest = api.components.schemas.SignalRequest;
if (!signalRequest?.properties) throw new Error('SFI_OPENAPI_SIGNAL_REQUEST_MISSING');

// GPT/Action clients must be able to transport the same structured-result
// contract that the backend accepts. Generic additionalProperties-only objects
// are intentionally avoided here because some Action compilers collapse them
// out of the callable tool surface.
api.components.schemas.StructuredResultObject = {
  type: 'object',
  description: 'Sanitized identity/provenance envelope for the materially inspected object. Raw content, bytes, blobs and base64 are forbidden.',
  properties: {
    objectKey: { type: 'string', description: 'Stable methodological object identity used to match/open/resume cycles.' },
    id: { type: 'string' },
    kind: { type: 'string', description: 'Representation kind such as dataset, document, text, image, audio, video, json, csv or conversation.' },
    name: { type: 'string' },
    mimeType: { type: 'string' },
    logicalFilename: { type: 'string', description: 'Logical/original filename when known.' },
    observedTransportFilename: { type: 'string', description: 'Filename exposed by the transport/client; preserve alias differences rather than silently renaming.' },
    size: { type: 'integer', minimum: 0 },
    objectHash: { type: 'string', description: 'Client-computed material/content fingerprint when available; SHA-256 is preferred.' },
    contentHash: { type: 'string', description: 'Alias for a material/content fingerprint when objectHash is not used.' },
    fingerprint: { type: 'string', description: 'Alternative client content fingerprint.' },
    contentHashBasis: { type: 'string', description: 'Hash basis such as SHA256 or CLIENT_CONTENT_FINGERPRINT. Reference identity must remain distinct from content identity.' },
    materialIdentityVerified: { type: 'boolean' },
    sourceUrl: { type: 'string' },
    assetRef: { type: 'string' },
    metadata: {
      type: 'object',
      description: 'Sanitized non-raw metadata only.',
      additionalProperties: true,
    },
    provenance: {
      type: 'object',
      description: 'Sanitized provenance/lineage metadata. Do not place raw object content here.',
      properties: {
        sourceRef: { type: 'string' },
        caseId: { type: 'string' },
        acquisitionMethod: { type: 'string' },
        observedAt: { type: 'string' },
        logicalFilename: { type: 'string' },
        observedTransportFilename: { type: 'string' },
      },
      additionalProperties: true,
    },
  },
  additionalProperties: true,
};

api.components.schemas.StructuredEpistemicEntry = {
  type: 'object',
  required: ['statement'],
  properties: {
    statement: { type: 'string' },
    basis: { type: 'string' },
    confidence: { type: 'number', minimum: 0, maximum: 1 },
    refs: { type: 'array', items: { type: 'string' } },
  },
  additionalProperties: false,
};

api.components.schemas.StructuredEpistemicPartition = {
  type: 'object',
  description: 'Keep observed/declared/derived/inferred/simulated/missing categories distinct. Nothing in this object is automatically ACCEPTED EVIDENCE.',
  properties: {
    observed: { type: 'array', items: { $ref: '#/components/schemas/StructuredEpistemicEntry' } },
    declared: { type: 'array', items: { $ref: '#/components/schemas/StructuredEpistemicEntry' } },
    derived: { type: 'array', items: { $ref: '#/components/schemas/StructuredEpistemicEntry' } },
    inferred: { type: 'array', items: { $ref: '#/components/schemas/StructuredEpistemicEntry' } },
    simulated: { type: 'array', items: { $ref: '#/components/schemas/StructuredEpistemicEntry' } },
    missing: { type: 'array', items: { $ref: '#/components/schemas/StructuredEpistemicEntry' } },
    unresolved: { type: 'array', items: { $ref: '#/components/schemas/StructuredEpistemicEntry' } },
  },
  additionalProperties: false,
};

api.components.schemas.StructuredHypothesis = {
  type: 'object',
  required: ['statement'],
  properties: {
    id: { type: 'string' },
    statement: { type: 'string' },
    role: { type: 'string', enum: ['primary', 'rival'] },
    confidence: { type: 'number', minimum: 0, maximum: 1 },
    supportRefs: { type: 'array', items: { type: 'string' } },
    contradictionRefs: { type: 'array', items: { type: 'string' } },
    discriminatingTest: { type: 'string' },
  },
  additionalProperties: true,
};

api.components.schemas.StructuredRisk = {
  type: 'object',
  required: ['statement'],
  properties: {
    id: { type: 'string' },
    statement: { type: 'string' },
    likelihood: { type: 'number', minimum: 0, maximum: 1 },
    impact: { type: 'number', minimum: 0, maximum: 1 },
    basis: { type: 'string' },
    refs: { type: 'array', items: { type: 'string' } },
  },
  additionalProperties: true,
};

api.components.schemas.StructuredMeasurementBundle = {
  type: 'object',
  description: 'Sanitized material measurements. Use the explicit common fields when applicable and custom only for additional bounded measurements.',
  properties: {
    summary: { type: 'string' },
    sheetCount: { type: 'integer', minimum: 0 },
    rowCount: { type: 'integer', minimum: 0 },
    analyzableRowCount: { type: 'integer', minimum: 0 },
    malformedRows: { type: 'integer', minimum: 0 },
    headers: { type: 'array', items: { type: 'string' } },
    fields: { type: 'array', items: { type: 'string' } },
    timeCoverage: {
      type: 'object',
      properties: {
        start: { type: 'string' },
        end: { type: 'string' },
        basis: { type: 'string' },
      },
      additionalProperties: true,
    },
    missingness: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          field: { type: 'string' },
          missing: { type: 'integer', minimum: 0 },
          share: { type: 'number', minimum: 0, maximum: 1 },
        },
        additionalProperties: true,
      },
    },
    categories: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          dimension: { type: 'string' },
          value: { type: 'string' },
          count: { type: 'integer', minimum: 0 },
          share: { type: 'number', minimum: 0, maximum: 1 },
        },
        additionalProperties: true,
      },
    },
    temporalConsistency: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string' },
          leftColumn: { type: 'string' },
          rightColumn: { type: 'string' },
          comparableRows: { type: 'integer', minimum: 0 },
          violations: { type: 'integer', minimum: 0 },
          violationShare: { type: 'number', minimum: 0, maximum: 1 },
          interpretation: { type: 'string' },
        },
        additionalProperties: true,
      },
    },
    durations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string' },
          startColumn: { type: 'string' },
          endColumn: { type: 'string' },
          comparableRows: { type: 'integer', minimum: 0 },
          negativeRows: { type: 'integer', minimum: 0 },
          medianHours: { type: 'number' },
          p90Hours: { type: 'number' },
          meanHours: { type: 'number' },
          maxHours: { type: 'number' },
        },
        additionalProperties: true,
      },
    },
    recurrence: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string' },
          count: { type: 'integer', minimum: 0 },
          share: { type: 'number', minimum: 0, maximum: 1 },
          basis: { type: 'string' },
        },
        additionalProperties: true,
      },
    },
    measurementLimitations: { type: 'array', items: { type: 'string' } },
    custom: { type: 'object', additionalProperties: true },
  },
  additionalProperties: true,
};

api.components.schemas.StructuredPerturbation = {
  type: 'object',
  properties: {
    action: { type: 'string' },
    rationale: { type: 'string' },
    reversibility: { type: 'string' },
    riskLevel: { type: 'string' },
    expectedEffect: { type: 'string' },
    constraints: { type: 'array', items: { type: 'string' } },
  },
  additionalProperties: true,
};

api.components.schemas.StructuredPrediction = {
  type: 'object',
  properties: {
    statement: { type: 'string' },
    confidence: { type: 'number', minimum: 0, maximum: 1 },
    expectedSignals: { type: 'array', items: { type: 'string' } },
    contradictionSignals: { type: 'array', items: { type: 'string' } },
    observationWindow: { type: 'string' },
  },
  additionalProperties: true,
};

api.components.schemas.StructuredAnalysisResult = {
  type: 'object',
  description: 'For analysis, measurements and epistemicPartition are mandatory. For PROJECT_DELIVERABLE, delivery is mandatory; an operational receipt is not a scientific evidence admission.',
  properties: {
    summary: { type: 'string' },
    return:{type:'object',required:['outcome','observedAt','sourceRef','evidenceRefs'],properties:{outcome:{type:'string'},observedAt:{type:'string',format:'date-time'},sourceRef:{type:'string'},evidenceRefs:{type:'array',items:{type:'string'}}}},
    delivery: { type:'object', required:['outputRef','sha256','verifiedAt','verificationMethod','verificationRef'], properties:{
      outputRef:{type:'string'},sha256:{type:'string',description:'64-character SHA-256 of output, without prefix'},verifiedAt:{type:'string',format:'date-time'},verificationMethod:{type:'string'},verificationRef:{type:'string'}
    }, additionalProperties:false },
    measurements: { $ref: '#/components/schemas/StructuredMeasurementBundle' },
    epistemicPartition: { $ref: '#/components/schemas/StructuredEpistemicPartition' },
    hypotheses: { type: 'array', items: { $ref: '#/components/schemas/StructuredHypothesis' } },
    rivals: { type: 'array', items: { $ref: '#/components/schemas/StructuredHypothesis' } },
    risks: { type: 'array', items: { $ref: '#/components/schemas/StructuredRisk' } },
    invariants: { type: 'array', items: { type: 'string' } },
    perturbation: { $ref: '#/components/schemas/StructuredPerturbation' },
    prediction: { $ref: '#/components/schemas/StructuredPrediction' },
    unresolved: { type: 'array', items: { type: 'string' } },
    metadata: { type: 'object', additionalProperties: true },
  },
  additionalProperties: true,
};

api.components.schemas.StructuredResultAnalyzer = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    provider: { type: 'string' },
    model: { type: 'string' },
    method: { type: 'string' },
    version: { type: 'string' },
  },
  additionalProperties: true,
};

api.components.schemas.MaterialWorkIntent = {
 type:'object',description:'Agent or user proposes purpose, expected output, later RETURN and actual evidence needs. No file type mechanically determines RETURN.',
 properties:{
  mode:{type:'string',enum:['DELIVERABLE','RESEARCH','OBSERVATION','PROTOTYPE']},purpose:{type:'string'},expectedOutput:{type:'string'},
  returnProposal:{type:'object',properties:{required:{type:'boolean'},expectation:{type:'string'},rationale:{type:'string'},origin:{type:'string',enum:['USER','AGENT','SFI']},disposition:{type:'string',enum:['PROPOSED','DECLARED','AUTHORIZED_SCOPE']}},additionalProperties:false},
  evidenceNeeds:{type:'array',items:{type:'object',required:['key','requirement','phase'],properties:{key:{type:'string'},requirement:{type:'string'},phase:{type:'string',enum:['BEFORE_EXECUTION','BEFORE_COMPLETION','LATER_RETURN']},source:{type:'string'},responsibility:{type:'string',enum:['USER','SFI']},reference:{type:'string'}}}}
 },additionalProperties:false
};
const executionRequest=api.components.schemas.ExecutionContractRequest;
if(executionRequest?.properties){
 executionRequest.properties.projectId={type:'string',format:'uuid'};
 executionRequest.properties.workIntent={$ref:'#/components/schemas/MaterialWorkIntent'};
}
signalRequest.properties.workIntent={$ref:'#/components/schemas/MaterialWorkIntent'};
const executionRoute=api.paths['/api/external/v1/execution-contract']?.post;
if(executionRoute)executionRoute.description='Ask SFI for the project-bound work contract before executing: purpose, proposed RETURN, evidence needs, missing items, next MCP operation. Supply workIntent from natural conversation. No raw content or execution authority.';
api.components.schemas.StructuredResultRequest = {
  type: 'object',
  required: ['projectId', 'intakeMode'],
  description: 'Every formal work record needs an active authorized project. Use CYCLE_LINKED or PRE_CYCLE for research analysis; use PROJECT_DELIVERABLE for completed operational work with output verification. A receipt is never a cycle.',
  properties: {
    projectId: {type:'string',format:'uuid',description:'Active project of the authenticated member, required.'},
    cycleId: { type: 'string', format: 'uuid', description: 'Existing open cycle UUID, only for CYCLE_LINKED.' },
    intakeMode: { type: 'string', enum: ['PRE_CYCLE', 'CYCLE_LINKED','PROJECT_WORK_INTENT','PROJECT_DELIVERABLE','PROJECT_DELIVERABLE_RETURN'], description: 'PRE_CYCLE is a research candidate. CYCLE_LINKED requires an open cycle for the same project and object. PROJECT_WORK_INTENT records a proposal or agreed scope before execution. PROJECT_DELIVERABLE records output completion; PROJECT_DELIVERABLE_RETURN links later feedback to delivery. No research cycle for operational work.' },
    question: { type: 'string', description:'Required for research analysis, optional for operational deliverable.' },
    objective: { type: 'string' },
    workIntent:{$ref:'#/components/schemas/MaterialWorkIntent'},
    priorIntentEventId:{type:'string'},workIntentEventId:{type:'string'},deliverableEventId:{type:'string'},
    confidence: { type: 'number', minimum: 0, maximum: 1 },
    lineage: { type: 'array', items: { type: 'string' } },
    object: { $ref: '#/components/schemas/StructuredResultObject' },
    result: { $ref: '#/components/schemas/StructuredAnalysisResult' },
    analyzer: { $ref: '#/components/schemas/StructuredResultAnalyzer' },
  },
  additionalProperties: false,
};

const structuredResultPath = api.paths['/api/external/v1/result']?.post;
if (!structuredResultPath) throw new Error('SFI_OPENAPI_STRUCTURED_RESULT_PATH_MISSING');
structuredResultPath.summary = 'Persist a sanitized structured material-analysis result without raw object persistence';
structuredResultPath.description = [
  'All writes require an active project and authenticated project membership. Research: CYCLE_LINKED or PRE_CYCLE. Operational work: PROJECT_DELIVERABLE records completion and an operator-attested verification reference, without research cycle, required RETURN or effect claim.',
  'The Action surface explicitly exposes object identity/provenance, measurements, epistemic partition, primary/rival hypotheses, risks, invariants and optional perturbation/prediction.',
  'Raw binary/file/bytes/blob/base64 content remains forbidden and is stripped server-side.',
  'This operation does not create ACCEPTED EVIDENCE, canonical truth, RETURN, closure or learning promotion.',
].join(' ');
structuredResultPath.responses['403'] = { description: 'Project membership/authority invalid or cycle belongs to another tenant' };
structuredResultPath.responses['409'] = { description: 'Cycle opening missing, wrong object, or already closed' };
structuredResultPath.responses['503'] = { description: 'Cycle admission cannot be reconstructed' };

api.paths['/api/external/v1/result'].get={
  operationId:'readSfiProjectDeliverables',summary:'Read operational project delivery records',description:'Authenticated project-member readback of completed work records; no scientific claim or RETURN is implied.',
  parameters:[{name:'projectId',in:'query',required:true,schema:{type:'string',format:'uuid'}},{name:'limit',in:'query',schema:{type:'integer',minimum:1,maximum:50}}],
  responses:{'200':{description:'Project deliverables',content:{'application/json':{schema:{$ref:'#/components/schemas/GenericResponse'}}}},'400':{description:'Project ID required'},'403':{description:'Unauthorized project'},'503':{description:'Read unavailable'}},
  'x-sfi-scope':'observe',security:[{sfiOAuth:['observe']}]
};
signalRequest.properties.returnPolicy={type:'object',description:'Declare at opening, before cognitive execution. Required on run unless resuming the same frozen policy. The objective determines whether a later RETURN is required, independent of methodological class. Required RETURN needs an observation design. No post-result downgrade.',required:['closureClass','required','rationale'],properties:{
  closureClass:{type:'string',enum:['DESCRIPTIVE_DELIMITED','EMPIRICAL_CONTRAST','LONGITUDINAL','INTERVENTION']},
  rationale:{type:'string'},required:{type:'boolean',description:'Explicitly declared from the purpose; never mechanically derived from closure class.'},
  observation:{type:'object',required:['target','source','expectedSignals','contradictionSignals','opensAt','closesAt','stoppingRule'],properties:{
    target:{type:'string'},source:{type:'string'},expectedSignals:{type:'array',items:{type:'string'}},contradictionSignals:{type:'array',items:{type:'string'}},
    opensAt:{type:'string',format:'date-time'},closesAt:{type:'string',format:'date-time'},stoppingRule:{type:'string'}
  }}
}};
signalRequest.properties.projectId={type:'string',format:'uuid',description:'Required for new intake/run; resume must match the persisted cycle project. Return/close inherit the verified opening project.'};
signalRequest.properties.continueWithOpenCycles = {
  type: 'boolean',
  description: 'Explicitly allow an independent parallel cycle for the same object. Do not use this to continue the same methodological question; use resumeCycleId instead.',
};
signalRequest.properties.resumeCycleId = {
  type: 'string',
  description: 'Open universal cycle id to reuse when a capability was remediated or a new observation for the same object becomes available. The existing logbook and prior failed/degraded runs are preserved.',
};
signalRequest.properties.resumeReason = {
  type: 'string',
  description: 'Reason for same-cycle rerun, for example CAPABILITY_REMEDIATION_OR_NEW_OBSERVATION.',
};
signalRequest.properties.aiSynthesis = {
  type: 'boolean',
  default: true,
  description: 'Run one bounded governed AI synthesis after deterministic cognitive execution. Set false only when deterministic outputs alone are desired.',
};
signalRequest.properties.closure = {
  type: 'object',
  additionalProperties: true,
  properties:{disposition:{type:'string',enum:['RETROSPECTIVE_REPORTED','INCONCLUSIVE']},reportRef:{type:'string',description:'Canonical persisted CYCLE_LINKED structured result event identifier'}},
  description: 'Methodological closure envelope. Preserve the opening policy. Observed empirical RETURN requires verified contrast/calibration; descriptive closure requires conclusion and limitations. For optional historical contrast use {disposition: RETROSPECTIVE_REPORTED, reportRef: persisted CYCLE_LINKED result event ID}; for expired required observation without RETURN use {disposition: INCONCLUSIVE, reportRef: persisted source-check result event ID}. The opening policy chooses the applicable disposition if the caller omits the selector, using the latest matching persisted report. No calibration or learning claim for either.',
};

const signalPath = api.paths['/api/external/v1/signal']?.post;
if (!signalPath) throw new Error('SFI_OPENAPI_SIGNAL_PATH_MISSING');
signalPath.summary = 'Resolve, observe, run, resume, contrast and close a governed universal SFI cycle';
signalPath.description = [
  'Supports status/intake/run/return/close for institutional signal cycles. Intake/run require an explicitly authorized active project; PROJECT_DELIVERABLE uses the result route instead. New run requires a prospective returnPolicy; this classification is immutable for the cycle.',
  'Intake returns unresolved questions, material-observation sufficiency, evidence requirements and any suggested same-object resume cycle.',
  'Run fails closed before cognitive inference when the object lacks material observation or required public evidence.',
  'Use resumeCycleId to rerun the same open cycle after ingestion/capability remediation; prior runs remain in the same logbook.',
  'A bounded AI synthesis may generate falsifiable primary/rival hypotheses and discriminating predictions after deterministic execution.',
  'Return is contrasted against predictions. Close is rejected until the methodological closure envelope is sufficient.',
  'Closure does not enter institutional learning automatically; learning remains quarantined until governed ROOT promotion.',
].join(' ');
signalPath.responses ??= {};
signalPath.responses['409'] = { description: 'Clarification, object observation, same-cycle resume validation or methodological closure is incomplete' };
signalPath.responses['424'] = { description: 'Required public evidence could not be acquired sufficiently' };

api.paths['/api/external/v1/bootstrap'] = {
  get: {
    operationId: 'getSfiCognitiveBootstrap',
    summary: 'Hydrate the authorized AI client with the current governed SFI cognitive contract',
    description: 'Returns a versioned compact context capsule: constitution hash/reference, ontology, epistemic rules, methodology, learning policy, sealed Cognitive Spine snapshot identity, bounded memory/approved decisions, promoted calibrated learning and current open-cycle state. Prior context remains context, not a new observation.',
    'x-sfi-scope': 'observe',
    security: [{ sfiOAuth: ['observe'] }],
    parameters: [{
      name: 'caseId',
      in: 'query',
      required: false,
      schema: { type: 'string' },
      description: 'Optional current case identifier used to bind the bootstrap capsule to the caller workflow. It does not expand visibility by itself.',
    }],
    responses: {
      '200': { description: 'Versioned SFI cognitive bootstrap capsule', content: { 'application/json': { schema: { $ref: '#/components/schemas/GenericResponse' } } } },
      '401': { description: 'Unauthorized or observe scope missing' },
      '503': { description: 'Bootstrap materialization failed; caller must not silently substitute an unversioned persona prompt' },
    },
  },
};

api['x-sfi-governance'] ??= {};
api['x-sfi-governance'].universalCycleBoundary =
  'SOURCE/OBSERVATION/DERIVATION/INFERENCE/SIMULATION/RETURN/CONTRAST/CLOSURE remain distinct. Same-cycle rerun preserves prior history. AI synthesis is inference only. Closure completeness does not canonize truth.';
api['x-sfi-governance'].learningQuarantineBoundary =
  'SFI_STRUCTURED_ANALYSIS_RESULT_RECEIVED and closed cycles do not directly enter the Cognitive Spine. TEST_SYNTHETIC, FAILED_EXPERIMENT and unpromoted OPERATIONAL_EVIDENCE remain outside institutional learning. Only ROOT-governed SFI_UNIVERSAL_LEARNING_PROMOTED records derived from CALIBRATED_RETURN may enter the universal-cycle learning source plane.';
api['x-sfi-governance'].cognitiveBootstrapBoundary =
  'Bootstrap exposes a sealed bounded institutional context for an authorized session. It does not mint evidence, authorize actions, inherit PERSON_CT into institutional state, or promote learning.';
api['x-sfi-governance'].structuredResultActionBoundary =
  'The structured-result Action schema must expose the backend-required object + result payload, including measurements and epistemic partition. Tool-schema truncation is a blocking contract failure, not permission to degrade the payload into lineage or metadata.';
api['x-sfi-governance'].preferredObjectFlow = [
  'cognitive-bootstrap',
  'case-intake-resolution',
  'execution-contract or governed ingestion',
  'material-observation hydration',
  'sufficiency gate',
  'evidence requirement resolution',
  'bounded public source acquisition when required',
  'minimum relevant cognitive runtime',
  'bounded AI synthesis',
  'return',
  'contrast/calibration',
  'methodological closure',
  'learning quarantine',
  'ROOT learning promotion when eligible',
];

writeFileSync(path, `${JSON.stringify(api, null, 2)}\n`);
console.log(JSON.stringify({
  ok: true,
  openapi: path,
  universalCycle: true,
  structuredResultActionContract: true,
  sameCycleResume: true,
  aiSynthesis: true,
  closureGate: true,
  cognitiveBootstrap: true,
  learningQuarantine: true,
  version: api.info?.version ?? null,
}));
