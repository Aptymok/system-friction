import {createHash} from 'node:crypto';
import {WORLDSPECT_SOURCE_REGISTRY} from '@/world/spect/source-registry';
import {parseExplicitUtcInstant} from '@/core/cycle/universalReturnContrastIdempotency';

export const CASE_EVIDENCE_REVIEW='SFI-CASE-EVIDENCE-REVIEW-1.0' as const;
export const CASE_EVIDENCE_REQUIREMENTS='SFI-CASE-EVIDENCE-REQUIREMENTS-1.0' as const;
export const CASE_PUBLIC_SEARCH='SFI-CASE-PUBLIC-EVIDENCE-SEARCH-1.0' as const;
export const REQUIREMENT_COVERAGE_MINIMUM=0.79;
type Row=Record<string,unknown>;
type Ref={id?:string;hash?:string|null;version?:string|null};
type ObjectRow={id?:string;kind:string;canonicalRef?:Ref;payload:Row;observedAt?:string|null;createdAt?:string;sourceRefs?:Ref[];recordRefs?:Ref[];evidenceRefs?:Ref[]};
type CaseRow={id:string;tenantId:string;subject:string;scope:string;temporalWindow:{mode:string;basis:string;start?:string|null;end?:string|null;cutoff:string}};
const row=(v:unknown):Row=>v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
const text=(v:unknown)=>typeof v==='string'&&v.trim()?v.trim():null;
const sha=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const exact=(a:unknown,b:unknown)=>{const x=row(a),y=row(b);return !!text(x.id)&&x.id===y.id&&sha(x.hash)&&x.hash===y.hash&&(x.version??null)===(y.version??null)};
const canonical=(v:unknown):unknown=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.entries(v as Row).sort(([a],[b])=>a.localeCompare(b)).map(([k,val])=>[k,canonical(val)])):v;
export const caseReviewHash=(v:unknown)=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
export const caseReviewId=(v:unknown)=>{const h=caseReviewHash(v);return h.slice(0,8)+'-'+h.slice(8,12)+'-5'+h.slice(13,16)+'-8'+h.slice(17,20)+'-'+h.slice(20,32);};
const validClock=(v:unknown)=>parseExplicitUtcInstant(typeof v==='string'?v.replace(' ','T').replace(/([+-]\d{2})$/,'$1:00'):v);
export const beforeOrAt=(a:unknown,b:unknown)=>{const x=validClock(a),y=validClock(b);return !!x&&!!y&&x.microseconds<=y.microseconds;};

// Existing institutional source registry supplies known exact public hosts;
// multi-tenant repository hosts cannot grant broad host trust.
const registeredHosts=new Set(WORLDSPECT_SOURCE_REGISTRY.map(s=>new URL(s.documentation).hostname.toLowerCase()).filter(h=>h!=='github.com'));
// Exact issuer disclosure routes already recorded in the public Anthropic
// documentary case. A publisher's entire commercial domain is not trusted.
const issuerDisclosurePaths=new Set(['/system-cards','/transparency','/news/an-update-on-independent-evaluators','/responsible-scaling-policy/updates']);
const isMetrReview=(url:URL)=>url.hostname==='metr.org'&&url.pathname==='/blog/2026-10-20-misalignment-risk-report-august-2026-review/'&&!url.search;
const isIssuerDisclosure=(url:URL)=>url.hostname==='www.anthropic.com'&&issuerDisclosurePaths.has(url.pathname)&&!url.search;
export const isSecFiling=(url:URL)=>url.hostname==='www.sec.gov'&&/^\/Archives\/edgar\/data\/\d{1,10}\/\d{18}\/[A-Za-z0-9][A-Za-z0-9_.-]*\.htm$/i.test(url.pathname)&&!url.search;
const eligibleDeclaredPublicType=(type:string|null,url:URL|null)=>url&&isMetrReview(url)?type==='INDEPENDENT_PUBLIC_EVALUATION':!!type&&(type.startsWith('OFFICIAL_PUBLIC_')
 ||['PUBLIC_BENCHMARK_SCHEMA','PUBLIC_BENCHMARK_PORTAL','PUBLIC_PORTAL','PUBLIC_DOCUMENT','PUBLIC_BENCHMARK'].includes(type)
 ||!!url&&(['OFFICIAL_SEC_FILING_INDEX','OFFICIAL_SEC_SUBMITTED_DOCUMENT'].includes(type)&&isSecFiling(url)
 ||['ISSUER_TECHNICAL_DISCLOSURE','ISSUER_PUBLIC_STATEMENT','ISSUER_VERSIONED_POLICY'].includes(type)&&isIssuerDisclosure(url)));
/** Known official/registered-public host namespace is a retrieval boundary, not certification of the source claim. */
export function publicOfficialUrl(value:unknown):URL|null{
 if(typeof value!=='string'||value.length>2000)return null;
 try{const u=new URL(value),h=u.hostname.toLowerCase();
  const knownPublisher=(h==='open.spotify.com'&&/^\/album\/[A-Za-z0-9]{22}\/?$/.test(u.pathname))
   ||(h==='miaa.mx'&&/^\/contabilidad\/\d{4}\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+\.pdf$/i.test(u.pathname))||isIssuerDisclosure(u)||isMetrReview(u);
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||(!/(^|\.)(gov|gob\.mx|gov\.[a-z]{2,}|europa\.eu)$/.test(h)&&!registeredHosts.has(h)&&!knownPublisher))return null;
  if(knownPublisher&&u.search)return null;
  if(h==='dof.gob.mx'&&u.pathname==='/abrirPDF.php'){
   const entries=[...u.searchParams.entries()];
   return entries.length===3&&new Set(entries.map(([k])=>k)).size===3&&/^\d{4}$/.test(u.searchParams.get('anio')??'')&&/^\d{8}-[A-Z]{2,5}\.pdf$/.test(u.searchParams.get('archivo')??'')&&u.searchParams.get('repo')===''?u:null;
  }
  // No secrets or identity searches over public HTTP. Allow only non-sensitive
  // official archive query keys, not arbitrary user-provided parameters.
  for(const [k,v] of u.searchParams)if(!/^(format|eventid|starttime|endtime|minmagnitude|maxmagnitude|limit|orderby|p|year|month|page|offset)$/i.test(k)||!/^[-A-Za-z0-9_.:TZ+ ]{1,80}$/.test(v))return null;
  return u;
 }catch{return null;}
}
export function planCaseEvidenceReview(input:{caseRecord:CaseRow;objects:readonly ObjectRow[];now:string;readiness?:unknown;sourceProtocolReadiness?:unknown}){
 const {caseRecord,objects,now}=input;
 const policies=objects.filter(o=>o.kind==='RECORD'&&o.payload.contract===CASE_PUBLIC_SEARCH);
 const textScope=caseRecord.scope.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const packetOnly=/(packet.only|supplied packet|supplied .*casebook|do not (use|import) external|sin (fuentes|informacion|hechos) extern|solo (el )?paquete|strictly from the supplied|confidential only|private only|personal case|caso personal|vida privada|sin internet|no internet|no public search)/.test(textScope)
  ||policies.some(o=>o.payload.policy==='PACKET_ONLY'||o.payload.webForbidden===true);
 const explicit=policies.length===1&&!!text(policies[0].canonicalRef?.id)&&sha(policies[0].canonicalRef?.hash)&&policies[0].payload.policy==='PUBLIC_OFFICIAL_KNOWN_LINKS_ONLY'&&policies[0].payload.caseId===caseRecord.id&&policies[0].payload.caseCutoff===caseRecord.temporalWindow.cutoff&&Array.isArray(policies[0].payload.allowedUrls)&&policies[0].payload.allowedUrls.length>0&&policies[0].payload.allowedUrls.every(u=>!!publicOfficialUrl(u));
 const publicScope=explicit||/(?:caso|estudio) documental publico|public documentary|independent public source|official public source/.test(textScope);
 const policy=packetOnly?'PACKET_ONLY':publicScope&&(policies.length===0||explicit)?'PUBLIC_KNOWN_LINKS_ONLY':'PUBLIC_SCOPE_NOT_DECLARED';
 const targets:{sourceRef:Ref;authorizationRef?:Ref;url:string;host:string;sourceType:string;declaredSourceVersion:unknown;declaredPublisher:unknown;priorByteHash:string|null}[]=[];
 const skipped:{sourceRef:string|null;reason:string}[]=[];
 if(policy==='PUBLIC_KNOWN_LINKS_ONLY'){
  for(const source of objects.filter(o=>o.kind==='SOURCE')){
   const p=source.payload,m=row(p.metadata),url=publicOfficialUrl(p.externalRef),type=text(p.sourceType);
   // This independently published review has one exact admitted public
   // route. It may be retrieved only from an actually registered SOURCE
   // with verified-link metadata, even when an explicit allowlist exists.
   if(url&&isMetrReview(url)&&(type!=='INDEPENDENT_PUBLIC_EVALUATION'||!text(source.canonicalRef?.id)||!sha(source.canonicalRef?.hash)||!text(m.sourceStatus)?.startsWith('PUBLIC_URL_VERIFIED'))){
    skipped.push({sourceRef:source.canonicalRef?.id??null,reason:'INDEPENDENT_REVIEW_REQUIRES_REGISTERED_VERIFIED_SOURCE'});continue;
   }
   if(!explicit&&!eligibleDeclaredPublicType(type,url))continue;
   if(!url||!text(source.canonicalRef?.id)){skipped.push({sourceRef:source.canonicalRef?.id??null,reason:'PUBLIC_OFFICIAL_HOST_OR_SAFE_URL_NOT_BOUND'});continue;}
   if(!explicit&&!(text(m.sourceStatus)?.startsWith('PUBLIC_URL_VERIFIED')||m.snapshotStatus==='OBSERVED_TOOL_FETCH'||m.publicRetrievalAuthorized===true)){
    skipped.push({sourceRef:source.canonicalRef?.id??null,reason:'PUBLIC_LINK_AUTHORIZATION_NOT_RECORDED'});continue;
   }
   if(explicit&&Array.isArray(policies[0].payload.allowedUrls)&&!policies[0].payload.allowedUrls.some(v=>publicOfficialUrl(v)?.toString()===url.toString())){skipped.push({sourceRef:source.canonicalRef?.id??null,reason:'LINK_OUTSIDE_FROZEN_ALLOWLIST'});continue;}
   // A rolling feed retrieved today cannot reconstruct the contents of a
   // historical T0. The old feed metadata remains a record, never raw bytes.
   const cutoff=validClock(caseRecord.temporalWindow.cutoff),current=validClock(now);
   if(/\/summary\/[^/]*(hour|day|week|month)\.geojson$/i.test(url.pathname)&&(!cutoff||!current||current.microseconds-cutoff.microseconds>86400000000n)){
    skipped.push({sourceRef:source.canonicalRef?.id??null,reason:'HISTORICAL_ROLLING_FEED_REQUIRES_EXACT_ARCHIVE_QUERY'});continue;
   }
   if(targets.some(x=>x.url===url.toString()))continue;
   targets.push({sourceRef:source.canonicalRef!,...(explicit?{authorizationRef:policies[0].canonicalRef}:{}),url:url.toString(),host:url.hostname,sourceType:type??'UNDECLARED',declaredSourceVersion:m.officialApiVersion??m.sourceVersion??null,declaredPublisher:m.sourcePublisher??null,
    priorByteHash:m.sha256Basis==='EXACT_SOURCE_RESPONSE_BYTES'&&sha(source.canonicalRef?.hash)?source.canonicalRef.hash:null});
  }
 }
 // A case-bound, exact allowlist is an independently recorded authorization:
 // no existing SOURCE object is necessary to retrieve its candidate bytes.
 // The authorization RECORD is kept separate, never passed as a SOURCE ref.
 if(policy==='PUBLIC_KNOWN_LINKS_ONLY'&&explicit){
  const declaration=policies[0];
  for(const value of declaration.payload.allowedUrls as unknown[]){
   const url=publicOfficialUrl(value)!;
   if(targets.some(t=>t.url===url.toString())||isMetrReview(url))continue;
   const cutoff=validClock(caseRecord.temporalWindow.cutoff),current=validClock(now);
   if(/\/summary\/[^/]*(hour|day|week|month)\.geojson$/i.test(url.pathname)&&(!cutoff||!current||current.microseconds-cutoff.microseconds>86400000000n))continue;
   targets.push({sourceRef:{},authorizationRef:declaration.canonicalRef,url:url.toString(),host:url.hostname,sourceType:'UNCLASSIFIED_PUBLIC_CANDIDATE',declaredSourceVersion:null,declaredPublisher:null,priorByteHash:null});
  }
 }
 const query=explicit?text(policies[0].payload.publicQuery):null,queryHost=explicit?text(policies[0].payload.officialHost):null;
 // Queries have to be explicitly marked public and non-sensitive by the
 // authorized case protocol. Never turn case prose into a public search.
 const lookbackDays=explicit?Math.min(30,Math.max(1,Math.round(Number(policies[0].payload.lookbackDays)||7))):7;
 const cutoffClock=validClock(caseRecord.temporalWindow.cutoff),nowClock=validClock(now);
 const withinIndexWindow=!!cutoffClock&&!!nowClock&&nowClock.microseconds-cutoffClock.microseconds<=BigInt(lookbackDays)*86400000000n;
 const discovery=policy==='PUBLIC_KNOWN_LINKS_ONLY'&&explicit&&withinIndexWindow&&policies[0].payload.publicQueryNonSensitive===true&&query&&query.length<=180&&/^[\p{L}\p{N} .,_-]+$/u.test(query)&&queryHost&&publicOfficialUrl('https://'+queryHost+'/')&&targets.some(t=>t.host===queryHost)
  ?{query,host:queryHost,lookbackDays}:null;
 return {policy,targets:targets.slice(0,8),skipped:skipped.slice(0,20),discovery,
  acquisition:proposeAcquisitionTasks({caseRecord,objects,now,readiness:input.readiness,sourceProtocolReadiness:input.sourceProtocolReadiness,policy,targets:targets.slice(0,8),discovery}),
  next:policy==='PACKET_ONLY'?'Review supplied packet only; record unsupported links.':policy!=='PUBLIC_KNOWN_LINKS_ONLY'?'Record the specific public evidence scope and authorized official link, or supply the private source through the existing case intake.':!targets.length?'Identify an exact authorized archival or documentary source; no appropriate linked material was found in this case.':'Reconcile retrieval identity, time, provenance and proposition with an independent reviewer.',
  discoveryBoundary:discovery?'DECLARED_PUBLIC_QUERY_ONLY':query&&!withinIndexWindow?'HISTORICAL_DISCOVERY_REQUIRES_EXACT_ARCHIVE_QUERY':'NO_AUTHORIZED_BOUNDED_PUBLIC_QUERY; NO BROAD SEARCH OF CASE PROSE',
  closureAuthorized:false};
}

/** This is an acquisition queue proposal, not a new source protocol, evidence,
 * or a grant of authority. Case strings are never turned into web queries. */
function proposeAcquisitionTasks(input:{caseRecord:CaseRow;objects:readonly ObjectRow[];now:string;readiness?:unknown;sourceProtocolReadiness?:unknown;policy:string;targets:readonly {sourceRef:Ref;authorizationRef?:Ref;url:string;sourceType:string}[];discovery:unknown}){
 const {caseRecord,objects,policy,targets,discovery,now}=input;
 const readiness=row(input.readiness),protocol=row(input.sourceProtocolReadiness);
 const reserved=new Set(['DECLARED_BY_PROTOCOL','SOURCE_PROTOCOL_UNAVAILABLE','SOURCE_PROTOCOL_INVALID']);
 const required=(Array.isArray(readiness.missingSources)?readiness.missingSources:[]).filter((x):x is string=>typeof x==='string'&&/^[A-Z][A-Z0-9_]{2,49}$/.test(x));
 const missing=[...new Set(required.filter(x=>!reserved.has(x)))].slice(0,12);
 const tasks:Row[]=[];
 const reviewClock=Date.parse(now.slice(0,10)+'T00:00:00Z');
 const reviewBy=Number.isFinite(reviewClock)?new Date(reviewClock+86400000).toISOString():null;
 const add=(stage:string,responsibility:string,sourceType:string|null,action:string,refs:unknown[]=[],authorizedUrls:string[]=[])=>tasks.push({id:caseReviewId([caseRecord.id,caseRecord.temporalWindow.cutoff,stage,sourceType,refs,authorizedUrls]),state:'PROPOSED_NOT_EXECUTED',stage,responsibility,sourceType,action,recordRefs:refs,authorizedUrls,windowStart:caseRecord.temporalWindow.start??null,windowEnd:caseRecord.temporalWindow.end??null,caseCutoff:caseRecord.temporalWindow.cutoff,reviewBy,deadlineMeaning:'SFI_NEXT_REVIEW_NOT_EVIDENCE_AVAILABILITY'});
 if(required.some(x=>reserved.has(x))||['DECLARATION_INVALID','DECLARATION_MISSING','DECLARATION_CONFLICT'].includes(String(protocol.protocolStatus))){
  add('PROTOCOL','SFI',null,'Recover the exact existing source protocol or prepare a scoped declaration for review. Do not infer new required sources from private case prose.');
 }
 const targetRefs=targets.flatMap(t=>[t.sourceRef,t.authorizationRef].filter(x=>x?.id));
 const protocolRefs=objects.filter(o=>o.kind==='RECORD'&&o.payload.contract==='SFI-CASE-SOURCE-PROTOCOL-1.0'&&o.payload.caseCutoff===caseRecord.temporalWindow.cutoff).flatMap(o=>o.canonicalRef?.id?[o.canonicalRef]:[]);
 const candidateAnchors=policy==='PACKET_ONLY'?[]:objects.filter(o=>o.kind==='SOURCE'&&!!o.canonicalRef?.id&&(/^PUBLIC_/.test(String(o.payload.sourceType))||eligibleDeclaredPublicType(text(o.payload.sourceType),publicOfficialUrl(o.payload.externalRef)))).flatMap(o=>{
  const u=publicOfficialUrl(o.payload.externalRef);
  return u?[{sourceRef:o.canonicalRef,url:u.toString(),sourceType:o.payload.sourceType,authority:'RECORDED_PUBLIC_SOURCE_LINK_NOT_NEW_AUTHORIZATION'}]:[];
 }).slice(0,8);
 for(const type of missing){
  const publicType=/^(OFFICIAL_PUBLIC_|PUBLIC_|REGULATORY_PUBLIC_)/.test(type);
  const matching=targets.filter(t=>t.sourceType===type||(publicType&&t.sourceType==='UNCLASSIFIED_PUBLIC_CANDIDATE'));
  const externalOnly=protocol.protocolStatus==='DECLARED'&&objects.some(o=>o.kind==='RECORD'&&o.canonicalRef?.id===protocol.sourceProtocolRef&&o.payload.contract==='SFI-CASE-SOURCE-PROTOCOL-1.0'&&o.payload.caseCutoff===caseRecord.temporalWindow.cutoff&&Array.isArray(o.payload.externalCustodyRequirements)&&o.payload.externalCustodyRequirements.some(v=>{const r=row(v);return r.sourceType===type&&r.custody==='EXTERNAL_CUSTODIAN_ONLY'&&r.internalRecovery==='EXHAUSTED';}));
  if(externalOnly){
   add('CUSTODY','CASE_OWNER_OR_CUSTODIAN',type,'Supply the exact missing original or authorized retained copy through case intake, with observation/publication time and provenance. Existing protocol records that internal recovery was exhausted.',protocolRefs);
  }else if(policy==='PACKET_ONLY'){
   add('CUSTODY','SFI',type,'Recover the missing source from the authorized packet and existing internal custody first. Identify the original custodian only if recovery is exhausted; no external search.',protocolRefs);
  }else if(matching.length){
   add('RETRIEVAL','SFI',type,'Retrieve only the exact authorized URL; classify returned bytes against this requirement, retain separately if authorized and verify identity/time before admission.',[...protocolRefs,...targetRefs],matching.map(t=>t.url));
  }else if(publicType){
   add('DISCOVERY','SFI',type,'Identify the official publisher and exact dated archive, report, dataset or query for this missing source type from the existing case protocol. Obtain a bounded public link or approved non-sensitive query before external retrieval.',protocolRefs);
  }else{
   add('CUSTODY','SFI',type,'Check existing authorized SFI records and source custody for this missing type. Escalate to the case owner or original custodian only after internal recovery is ruled out; no external query.',protocolRefs);
  }
 }
 if(!tasks.some(t=>t.stage==='RETRIEVAL')&&targets.length)add('RETRIEVAL','SFI',null,'Retrieve exact authorized sources; identity and time must be independently verified before any admission.',targetRefs,targets.map(t=>t.url));
 if(!missing.length&&!tasks.length&&!targets.length)add('PROTOCOL','SFI',null,'Determine the unmet recorded source or evidence requirement from the authorized packet; no external case-prose search.');
 if(discovery)add('DISCOVERY','SFI',null,'Run only the exact authorized non-sensitive public query and review candidate URLs separately; discovery is not retrieval.',protocolRefs);
 if(targets.length)add('ADMISSION_REVIEW','SFI',null,'After successful retrieval, separately register the SOURCE, verify retained bytes, actual publication and availability time, proposition fit and independent adjudication. No automatic evidence admission or closure.',targetRefs);
 return {contract:'SFI-CASE-ACQUISITION-PROPOSAL-1.0',tasks,candidateAnchors,ownerEvidenceRequired:tasks.some(t=>t.responsibility==='CASE_OWNER_OR_CUSTODIAN'),externalQueryDerivedFromCaseProse:false,closureAuthorized:false};
}

/** Drafts are reconstructed from recorded questions and protocol, not a new
 * historical freeze, numeric coverage or invented required outputs. */
export function proposeCaseEvidenceRequirements(input:{caseRecord:CaseRow;objects:readonly ObjectRow[];readiness?:unknown;asOf:string}){
 const {caseRecord,objects,asOf}=input,requirements:Row[]=[];
 const add=(kind:string,value:unknown,ref:unknown)=>{const statement=text(value);if(!statement||requirements.some(r=>r.kind===kind&&r.statement===statement)||requirements.length>=30)return;requirements.push({id:caseReviewId([caseRecord.id,kind,statement,ref]),kind,statement,recordRef:ref??null,status:'PROPOSED_REVIEW_REQUIRED',mandatory:null,authorityHost:null,sourceType:kind==='REQUIRED_SOURCE_TYPE'?statement:null,windowStart:caseRecord.temporalWindow.start??null,windowEnd:caseRecord.temporalWindow.end??null});};
 for(const object of objects){const p=object.payload;
  if(object.kind==='UNRESOLVED_QUESTION')add('UNRESOLVED_QUESTION',p.question??p.description??p.text,object.canonicalRef);
  if(object.kind==='RECORD'&&p.contract==='SFI-CASE-SOURCE-PROTOCOL-1.0'&&p.caseCutoff===caseRecord.temporalWindow.cutoff){add('PROTOCOL_QUESTION',p.question,object.canonicalRef);if(Array.isArray(p.requiredSourceTypes))for(const type of p.requiredSourceTypes)add('REQUIRED_SOURCE_TYPE',type,object.canonicalRef);}
  if(object.kind==='RECORD'&&Array.isArray(p.expectedOutputs))for(const output of p.expectedOutputs)add('RECORDED_EXPECTED_OUTPUT',typeof output==='string'?output:row(output).expectedOutput,object.canonicalRef);
 }
 for(const type of (Array.isArray(row(input.readiness).requiredSources)?row(input.readiness).requiredSources as unknown[]:[]))if(typeof type==='string'&&!['DECLARED_BY_PROTOCOL','SOURCE_PROTOCOL_INVALID','SOURCE_PROTOCOL_UNAVAILABLE'].includes(type))add('REQUIRED_SOURCE_TYPE',type,'existing-case-source-readiness');
 if(!requirements.length)add('RECORDED_CASE_SCOPE',caseRecord.scope,caseRecord.id);
 return {state:'PROPOSED_NOT_FROZEN',proposedAt:asOf,caseCutoff:caseRecord.temporalWindow.cutoff,requirements,coverage:null,requiresAuthorizedFreeze:true,prospectiveBackdatingForbidden:true};
}
export type VerifiedCaseSourceCustody={sourceRef:Ref;retainedSourceRef:Ref;observedHash:string;verifiedAt:string;byteCount:number;state:'PRIVATE_STORAGE_BYTES_MATCHED'};
export function projectRequirementCoverage(input:{caseRecord:CaseRow;objects:readonly ObjectRow[];chain:unknown;searchReceipts:readonly Row[];verification:readonly Row[];assessmentActors?:readonly Row[];verifiedCustody?:readonly VerifiedCaseSourceCustody[];readiness?:unknown;asOf:string}){
 const {caseRecord,objects,asOf}=input;
 const declarations=objects.filter(o=>o.kind==='RECORD'&&o.payload.contract===CASE_EVIDENCE_REQUIREMENTS);
 const unavailable={coverage:null as number|null,coveredCount:0,requirementCount:null as number|null,threshold:REQUIREMENT_COVERAGE_MINIMUM,mandatorySatisfied:false,readyForReview:false,closureAuthorized:false,states:[] as Row[],draft:proposeCaseEvidenceRequirements({caseRecord,objects,readiness:input.readiness,asOf})};
 if(declarations.length!==1)return {...unavailable,status:declarations.length?'FROZEN_REQUIREMENTS_CONFLICT':'FROZEN_EXPECTED_OUTPUTS_NOT_DECLARED',next:'Define expected output, exact proposition, time window, authority scope and mandatory criteria before scoring.'};
 const declaration=declarations[0],p=declaration.payload;
 const requirements=Array.isArray(p.expectedOutputs)?p.expectedOutputs.map(row):[];
 const cutoff=caseRecord.temporalWindow.cutoff;
 const prospective=['PROJECTIVE','PROSPECTIVE'].includes(caseRecord.temporalWindow.mode);
 const observationLimit=prospective?caseRecord.temporalWindow.end??cutoff:cutoff;
 if(p.caseId!==caseRecord.id||p.subject!==caseRecord.subject||p.scope!==caseRecord.scope||p.caseCutoff!==cutoff||!beforeOrAt(declaration.createdAt,asOf)||(prospective&&!beforeOrAt(declaration.createdAt,cutoff))||
 requirements.length<1||requirements.length>40||new Set(requirements.map(r=>r.id)).size!==requirements.length||!requirements.some(r=>r.mandatory===true)||
 requirements.some(r=>!text(r.id)||!text(r.proposition)||typeof r.mandatory!=='boolean'||!text(r.expectedOutput)||!text(r.authorityHost)||!publicOfficialUrl('https://'+r.authorityHost+'/')||!text(r.sourceType)||!text(r.uncertaintyPolicy)||!beforeOrAt(r.windowStart,r.windowEnd)||!beforeOrAt(r.windowEnd,observationLimit)))
 return {...unavailable,status:'INVALID_OR_UNFROZEN_EXPECTED_OUTPUTS',next:'Repair the frozen requirements and explicit time/authority bounds; do not score retroactively.'};
 const adj=row(row(input.chain).provenance).adjudications;
 const adjudications=Array.isArray(adj)?adj.map(row):[];
 const states=requirements.map(requirement=>{
  const assessments=objects.filter(o=>o.kind==='EPISTEMIC_ASSESSMENT'&&o.payload.requirementId===requirement.id);
  const accepted=assessments.find(a=>{
   const review=a.payload,assessor=text(review.assessedBy);
   const actors=(input.assessmentActors??[]).filter(x=>exact(x.canonicalRef,a.canonicalRef)||Boolean(a.id&&x.objectId===a.id));
   if(!assessor||actors.length!==1||actors[0].actorId!==assessor)return false;
   if(!assessor||review.decision!=='ACCEPTED'||!text(review.rationale)||review.proposition!==requirement.proposition||review.expectedOutput!==requirement.expectedOutput||review.subjectFit!=='VERIFIED'||review.scopeFit!=='VERIFIED'||review.authorityFit!=='PRIMARY_FOR_PROPOSITION'||review.temporalFit!=='VERIFIED'||!text(review.uncertainty)||review.negativeEvidenceReviewed!==true||!Array.isArray(review.negativeEvidenceRefs)||!text(review.negativeEvidenceReason)||review.negativeEvidenceRefs.some(r=>!objects.some(o=>exact(r,o.canonicalRef)))||!beforeOrAt(review.assessedAt,asOf))return false;
   const e=objects.find(o=>o.kind==='EVIDENCE'&&a.evidenceRefs?.some(r=>exact(r,o.canonicalRef))&&adjudications.some(j=>j.state==='ACCEPTED'&&exact(j.evidenceRef,o.canonicalRef)));
   if(!e||!beforeOrAt(requirement.windowStart,e.observedAt)||!beforeOrAt(e.observedAt,requirement.windowEnd))return false;
   const source=objects.find(o=>o.kind==='SOURCE'&&e.sourceRefs?.some(r=>exact(r,o.canonicalRef))&&exact(review.sourceRef,o.canonicalRef));
   if(!source||source.payload.sourceType!==requirement.sourceType||publicOfficialUrl(source.payload.externalRef)?.hostname!==requirement.authorityHost)return false;
   // Byte match from a separately recorded verifier and actual direct fetch
   // receipt are different checks; neither alone attests claim authority.
   const match=input.verification.some(v=>v.result==='MATCH'&&text(v.auditorId)!==null&&v.auditorId!==assessor&&exact(v.sourceRef,source.canonicalRef)&&beforeOrAt(v.checkedAt,asOf));
   const direct=input.searchReceipts.some(s=>Array.isArray(s.retrievals)&&s.retrievals.some(value=>{const r=row(value);return exact(r.sourceRef,source.canonicalRef)&&r.sha256===source.canonicalRef?.hash&&r.status==='FETCHED_COMPLETE'&&r.finalUrl===source.payload.externalRef&&beforeOrAt(r.retrievedAt,asOf);}));
   const sourceMetadata=row(source.payload.metadata);
   const retained=input.verifiedCustody?.some(c=>c.state==='PRIVATE_STORAGE_BYTES_MATCHED'&&exact(c.sourceRef,source.canonicalRef)&&c.retainedSourceRef.hash===source.canonicalRef?.hash&&c.observedHash===source.canonicalRef?.hash&&Number.isSafeInteger(c.byteCount)&&c.byteCount>0&&beforeOrAt(c.verifiedAt,asOf));
   return match&&direct&&retained&&sourceMetadata.sha256Basis==='EXACT_SOURCE_RESPONSE_BYTES'&&sourceMetadata.sourcePublishedAt===review.publicationAt&&sourceMetadata.sourceAvailableAt===review.availableAt&&beforeOrAt(review.publicationAt,observationLimit)&&beforeOrAt(review.availableAt,observationLimit);
  });
  return {id:requirement.id,mandatory:requirement.mandatory,state:accepted?'DOCUMENTED_REVIEWED':'MISSING_OR_UNVERIFIED',assessmentRef:accepted?.canonicalRef??null};
 });
 const coveredCount=states.filter(s=>s.state==='DOCUMENTED_REVIEWED').length,coverage=coveredCount/states.length,mandatorySatisfied=states.every(s=>!s.mandatory||s.state==='DOCUMENTED_REVIEWED');
 return {coverage,coveredCount,requirementCount:states.length,threshold:REQUIREMENT_COVERAGE_MINIMUM,mandatorySatisfied,readyForReview:mandatorySatisfied&&coverage>=REQUIREMENT_COVERAGE_MINIMUM,closureAuthorized:false,states,status:'DOCUMENTARY_REQUIREMENT_COVERAGE_ONLY',next:'Review missing criteria and separate source identity, authority, temporal relevance, uncertainty and negative evidence; no automatic closure.'};
}
