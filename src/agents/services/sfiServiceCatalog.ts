import { resolveUniversalMethodReferences } from '@/core/institutional/resolvedDevelopmentRegistry';

export type SfiOfferId =
  | 'SFI-DR01'
  | 'MOP-H-PILOT'
  | 'SFI-AI01'
  | 'SFI-GOV01'
  | 'SFI-NA01'
  | 'SFI-CX01';

export type SfiOfferStatus = 'canonical_public' | 'internal_provisional';

export type SfiOffer = {
  id: SfiOfferId;
  name: string;
  status: SfiOfferStatus;
  problemClasses: string[];
  observableSignals: string[];
  method: string[];
  deliverables: string[];
  exclusions: string[];
  uniqueCombination: string;
  defaultDurationDays: number;
  minimumEvidenceSources: number;
};

export const SFI_SERVICE_CATALOG: readonly SfiOffer[] = [
  {
    id: 'SFI-DR01',
    name: 'Diagnóstico de Fricción Sistémica',
    status: 'canonical_public',
    problemClasses: [
      'bloqueos persistentes sin causa compartida',
      'información fragmentada entre áreas',
      'decisiones repetidas sin memoria de resultados',
      'señales visibles sin ruta verificable de intervención',
      'crecimiento o transformación con pérdida de coherencia operativa',
    ],
    observableSignals: [
      'reclamos recurrentes',
      'retrabajo',
      'desalineación entre operación y experiencia',
      'cambios de política sin cierre longitudinal',
      'múltiples fuentes que describen el mismo patrón con vocabularios distintos',
    ],
    method: [
      'mapa de fricción',
      'normalización y clasificación epistemológica de evidencia',
      'Neural Graph y relaciones entre observaciones',
      'AMV memory scan',
      'hipótesis y predicción provisional',
      'perturbación mínima gobernada',
      'ventana de retorno y calibración',
    ],
    deliverables: [
      'mapa de fricción sistémica',
      'ledger de evidencia y contraevidencia',
      'cadena causal provisional',
      'matriz de riesgos y oportunidades',
      'intervención mínima reversible',
      'ventana de observación y criterios de cierre',
      'reporte ejecutivo y sesión de lectura',
    ],
    exclusions: [
      'auditoría financiera o legal',
      'diagnóstico médico o psicológico',
      'promesa de crecimiento o rentabilidad',
      'implementación tecnológica completa',
      'predicción de colapso como certeza',
    ],
    uniqueCombination: 'SFI combina evidencia trazable, observación longitudinal, lectura de campo, intervención mínima y calibración prediction→outcome dentro de un mismo contrato gobernado. Esto es una combinación específica de SFI; no demuestra exclusividad absoluta frente a todo el mercado.',
    defaultDurationDays: 28,
    minimumEvidenceSources: 3,
  },
  {
    id: 'MOP-H-PILOT',
    name: 'Piloto MOP-H de perturbación mínima',
    status: 'canonical_public',
    problemClasses: [
      'sistema atorado con una acción reversible disponible',
      'incertidumbre que puede reducirse con una prueba delimitada',
      'necesidad de observar retorno antes de escalar una decisión',
    ],
    observableSignals: [
      'intentos múltiples sin criterio de comparación',
      'debate prolongado sin prueba mínima',
      'riesgo de sobrerreacción organizacional',
    ],
    method: [
      'declaración del sistema atorado',
      'hipótesis gobernada',
      'acción reversible de bajo costo',
      'ventana de retorno normalmente de 72 horas',
      'comparación entre predicción, fidelidad y resultado',
    ],
    deliverables: [
      'protocolo de intervención',
      'criterios de éxito y fallo',
      'registro antes/después',
      'lectura de retorno',
    ],
    exclusions: [
      'intervenciones irreversibles',
      'automatización sin aprobación',
      'cambio organizacional masivo',
    ],
    uniqueCombination: 'MOP-H convierte incertidumbre en una observación controlada, reversible y trazable, vinculada al sistema de evidencia y aprendizaje de SFI.',
    defaultDurationDays: 7,
    minimumEvidenceSources: 2,
  },
  {
    id: 'SFI-AI01',
    name: 'Lectura de fricción en sistemas de IA',
    status: 'internal_provisional',
    problemClasses: ['agentes sin trazabilidad', 'automatización con autoridad ambigua', 'modelos sin ciclo de calibración'],
    observableSignals: ['salidas no auditables', 'decisiones automáticas sin evidencia', 'errores recurrentes sin aprendizaje gobernado'],
    method: ['mapa de autoridad', 'evidencia de ejecución', 'riesgo', 'calibración'],
    deliverables: ['matriz de autoridad', 'inventario de decisiones', 'plan de observabilidad'],
    exclusions: ['certificación de seguridad', 'pentest', 'garantía de exactitud del modelo'],
    uniqueCombination: 'Aplicación interna provisional de los contratos SFI a agentes y modelos; requiere aprobación del fundador antes de ofrecerse externamente.',
    defaultDurationDays: 21,
    minimumEvidenceSources: 3,
  },
  {
    id: 'SFI-GOV01',
    name: 'Lectura de gobernanza y coordinación institucional',
    status: 'internal_provisional',
    problemClasses: ['autoridad fragmentada', 'decisiones sin trazabilidad', 'políticas sin retorno observado'],
    observableSignals: ['duplicidad de decisiones', 'escalamientos repetidos', 'reglas contradictorias'],
    method: ['mapa de autoridad', 'ledger de decisiones', 'riesgo y perturbación mínima'],
    deliverables: ['mapa de gobernanza', 'matriz de colisiones', 'protocolo de cierre'],
    exclusions: ['asesoría jurídica', 'lobby', 'representación regulatoria'],
    uniqueCombination: 'Aplicación interna provisional del modelo de gobernanza SFI; requiere aprobación antes de comercializarse.',
    defaultDurationDays: 28,
    minimumEvidenceSources: 3,
  },
  {
    id: 'SFI-NA01',
    name: 'Lectura de narrativa y señal cultural',
    status: 'internal_provisional',
    problemClasses: ['narrativa fragmentada', 'pérdida de coherencia entre objeto, campo y respuesta'],
    observableSignals: ['mensajes contradictorios', 'propagación sin continuidad', 'desalineación cultural'],
    method: ['ScoreFriction', 'campo cultural', 'trayectoria y evidencia'],
    deliverables: ['mapa narrativo', 'lectura de campo', 'prueba de señal'],
    exclusions: ['garantía de viralidad', 'valoración moral o artística'],
    uniqueCombination: 'Aplicación provisional de Studio, ScoreFriction y Atlas a narrativa; no es todavía una oferta pública canónica.',
    defaultDurationDays: 21,
    minimumEvidenceSources: 3,
  },
  {
    id: 'SFI-CX01',
    name: 'Lectura sistémica de experiencia de cliente',
    status: 'internal_provisional',
    problemClasses: ['reclamos recurrentes', 'rupturas entre promesa y operación', 'soporte reactivo sin memoria longitudinal'],
    observableSignals: ['quejas repetidas', 'devoluciones', 'fallas de entrega', 'inconsistencia omnicanal'],
    method: ['evidencia de cliente', 'mapa operativo', 'trayectoria de fricción', 'MOP-H'],
    deliverables: ['mapa de ruptura CX', 'priorización de causas', 'piloto reversible'],
    exclusions: ['operación de call center', 'implementación CRM', 'investigación de mercado representativa'],
    uniqueCombination: 'Aplicación provisional del ciclo evidencia→campo→intervención→retorno a experiencia de cliente.',
    defaultDurationDays: 21,
    minimumEvidenceSources: 3,
  },
] as const;

function normalize(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function getCanonicalOffers() {
  return SFI_SERVICE_CATALOG.filter((offer) => offer.status === 'canonical_public');
}

export function getOfferById(id: string | null | undefined) {
  return SFI_SERVICE_CATALOG.find((offer) => offer.id === id) ?? null;
}

export function matchSfiOffer(input: string, allowProvisional = false) {
  const source = normalize(input);
  const candidates = SFI_SERVICE_CATALOG.filter((offer) => allowProvisional || offer.status === 'canonical_public')
    .map((offer) => {
      const terms = [...offer.problemClasses, ...offer.observableSignals].map(normalize);
      const matches = terms.filter((term) => term.split(/\s+/).some((token) => token.length > 5 && source.includes(token)));
      return { offer, score: matches.length / Math.max(1, terms.length), matches };
    })
    .sort((a, b) => b.score - a.score);

  return candidates[0] ?? { offer: getCanonicalOffers()[0], score: 0, matches: [] };
}

/** Demand-side fit is a hypothesis about scope, not evidence of delivery or buyer intent.
 * Match the prospect's own stated need against the existing catalogue, including provisional work.
 */
export function compareExternalNeed(statement: string) {
  const source = normalize(statement);
  const rules: Array<{ id: SfiOfferId; terms: RegExp; gap: string; next: string }> = [
    {id:'SFI-AI01',terms:/\b(ai |artificial intelligence|agentic|algorithmic|machine learning|automated decision|evaluacion de ia|inteligencia artificial|alignment dataset)/i,gap:'A bounded evaluation protocol, independently labelled test data and observed validation for this exact use case.',next:'Reuse the existing evaluation and Reality Chain methods; build and independently verify a small domain-specific pilot before promising a service.'},
    {id:'SFI-GOV01',terms:/governance|accountability|oversight|authority|gobernanza|rendicion de cuentas|trazabilidad de decisiones/i,gap:'A demonstrated authority/evidence/RETURN case for the requested institution and an approved external service scope.',next:'Reconstruct one public case and its missing evidence; propose a scoped collaboration, not a certification.'},
    {id:'SFI-CX01',terms:/customer experience|consumer protection|member experience|journey measurement|customer service|experiencia del cliente|proteccion al consumidor/i,gap:'Permissioned customer evidence, validation metrics and a domain-specific pilot.',next:'Use evidence mapping and a reversible test; seek an authorized data or implementation partner if needed.'},
    {id:'SFI-DR01',terms:/risk advisory|risk assessment|internal audit|operational risk|systemic risk|operational assessment|process improvement|program evaluation|research synthesis|external validation|benefit.cost|auditabilidad|friccion sistemica|riesgo operativo/i,gap:'Evidence of delivery against the exact requested scope, domain-specific validation and any required credentials.',next:'Prepare an evidence-backed diagnostic scope and identify excluded work before offering a pilot.'},
    {id:'MOP-H-PILOT',terms:/controlled pilot|reversible intervention|minimal intervention|field experiment|pilot evaluation|perturbacion minima/i,gap:'A measurable baseline, authorized reversible intervention and defined observation window.',next:'Design a minimal test under the existing MOP-H protocol; do not execute without authority.'},
    {id:'SFI-NA01',terms:/cultural research|narrative research|cultural impact|public narrative|investigacion cultural/i,gap:'A domain-specific cultural evidence corpus and externally reviewed outcome criteria.',next:'Use ScoreFriction/Studio to propose a bounded research pilot.'},
  ];
  const matches = rules.filter(rule => rule.terms.test(source));
  const references: Record<SfiOfferId,string[]> = {
    'SFI-AI01':['REALITY_CHAIN','REALITY_PASSPORT','SFI_INFERENCE','OBSERVATION_AND_RESULT_CONTRAST','root-acp'],
    'SFI-GOV01':['REALITY_CHAIN','REALITY_PASSPORT','root-acp','OBSERVATION_AND_RESULT_CONTRAST'],
    'SFI-DR01':['MIHM','SFI_INFERENCE','evidence-provenance','MOP_H','OBSERVATION_AND_RESULT_CONTRAST'],
    'MOP-H-PILOT':['MOP_H','OBSERVATION_AND_RESULT_CONTRAST'],
    'SFI-CX01':['MIHM','MOP_H','evidence-provenance'],
    'SFI-NA01':['SCOREFRICTION','FAD','evidence-provenance'],
  };
  const registeredMethods=resolveUniversalMethodReferences(matches.flatMap(rule=>references[rule.id]));
  const constraints: string[] = [];
  if (/prequalif|pre-qualif|vendor registration|passport procurement|registered vendor/i.test(source)) constraints.push('Verify procurement registration, prequalification and all participation dates before bidding.');
  if (/financial audit|accounting|legal advice|statutory audit|assurance certification|certified public accountant/i.test(source)) constraints.push('Excluded regulated audit/accounting/legal or certification work: require an appropriately qualified partner or decline.');
  if (/benefit.cost|monetiz|econometric|cost.benefit/i.test(source)) constraints.push('Quantitative economic valuation and causal estimation require a specialist and validation; not an established SFI offer.');
  if (/health data|public health|clinical|medical/i.test(source)) constraints.push('Verify domain expertise, data governance and access; collaborate with appropriate health-data experts.');
  if (/principal investigator|u.s..based university|us.based university|university affiliation/i.test(source)) constraints.push('Verify institutional eligibility and obtain a qualified academic lead when required.');
  if (/dataset|ground.truth|expert labels|benchmark/i.test(source)) constraints.push('Establish dataset provenance, independent ground truth and reproducible baseline comparisons.');
  return {
    disposition: matches.length===0?'CAPABILITY_GAP' as const:constraints.length?'PARTNER_OR_SCOPE_REVIEW' as const:matches.some(rule=>getOfferById(rule.id)?.status==='canonical_public')?'CATALOG_FIT_TO_VALIDATE' as const:'PROVISIONAL_FIT_TO_VALIDATE' as const,
    existing: matches.map(rule=>{ const offer=getOfferById(rule.id)!; return {id:offer.id,name:offer.name,status:offer.status,method:offer.method,deliverables:offer.deliverables,exclusions:offer.exclusions}; }),
    registeredMethods,
    missing: [...matches.map(rule=>rule.gap),...constraints,...registeredMethods.filter(m=>m.status!=='CANDIDATE_NOT_EXECUTION'||m.declaredState!=='READY').map(m=>`Verify ${m.method} for this deliverable; registry state ${m.declaredState??m.status} is not execution evidence.`),...(!matches.length?['No demonstrated catalog match. Confirm the external requirement and identify a reusable capability or qualified partner before building anything.']:[])],
    next: matches.length?matches.map(rule=>rule.next):['Decompose the requested deliverable into requirements; search the existing SFI capability registry and partner options; decline if neither can cover the need.'],
    boundary: 'Catalog match is not verified delivery capacity, buyer interest, bid eligibility or authority. Provisional offers are not approved for external sale.',
  };
}

/** A demand signal is never itself an approved buyer, bid or contract.
 * Evaluate only explicit dates and primary source identity; unknown stays unknown. */
export function qualifyExternalDemand(input:{organization?:unknown;title?:unknown;sourceUrl?:unknown;demand?:unknown;dueDate?:unknown;evidenceState?:unknown}, asOf=new Date().toISOString().slice(0,10)){
  const string=(v:unknown)=>typeof v==='string'?v.trim():'';
  const parseDate=(v:unknown)=>{
    const raw=string(v);
    if(!/^(?:\d{4}-\d{2}-\d{2}(?:T.*)?|[A-Z][a-z]+\s+\d{1,2},?\s+\d{4})$/.test(raw))return null;
    const parsed=Date.parse(raw);
    return Number.isFinite(parsed)?new Date(parsed).toISOString().slice(0,10):null;
  };
  const demand=string(input.demand), organization=string(input.organization),dueDate=parseDate(input.dueDate);
  let primary=false;
  try{const url=new URL(string(input.sourceUrl));primary=url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&!url.hash&&(/(^|\.)gov$|(^|\.)gob\.mx$/.test(url.hostname));}catch{}
  const priorDates:string[]=[];
  const participation=/pre[- ]?qualif|pre[- ]?admission|registration|mandatory|eligib|participat|admission/i;
  for(const phrase of demand.split(/\n|[;.!?]\s+/)){
    if(!participation.test(phrase)||!/(?:\bby\b|deadline|due|no later than|before|must)/i.test(phrase))continue;
    for(const match of phrase.matchAll(/\b(?:\d{4}-\d{2}-\d{2}|(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4})\b/g)){
      const date=parseDate(match[0]);if(date)priorDates.push(date);
    }
  }
  const earlierParticipationDate=[...new Set(priorDates)].sort().find(d=>d<asOf&&(!dueDate||d<dueDate))??null;
  const state=input.evidenceState!=='OFFICIAL_NOTICE'||!primary?'SOURCE_VERIFICATION_REQUIRED'
    :!organization?'ORGANIZATION_UNVERIFIED'
    :earlierParticipationDate?'PARTICIPATION_DATE_ELAPSED'
    :dueDate&&dueDate<asOf?'RESPONSE_DATE_ELAPSED'
    :!dueDate?'RESPONSE_DATE_UNVERIFIED'
    :/\b(?:request for information|sources sought|public comment|no-cost pilot|unpaid pilot)\b/i.test(string(input.title)+' '+demand)?'NONCOMMERCIAL_SIGNAL_REVIEW_REQUIRED'
    :'PRIMARY_NOTICE_REVIEW_REQUIRED';
  return {state,asOf,dueDate,earlierParticipationDate,primary,requiresEligibilityReview:true,contactApproved:false,
    action:state==='PRIMARY_NOTICE_REVIEW_REQUIRED'?'Verify full notice, eligibility, participation dates and scope before preparing a private proposal.':'Resolve the recorded source or timing restriction before any proposal or contact.'};
}
