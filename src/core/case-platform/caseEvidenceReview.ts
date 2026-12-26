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
/** Known official/registered-public host namespace is a retrieval boundary, not certification of the source claim. */
export function publicOfficialUrl(value:unknown):URL|null{
 if(typeof value!=='string'||value.length>2000)return null;
 try{const u=new URL(value),h=u.hostname.toLowerCase();
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||(!/(^|\.)(gov|gob\.mx|gov\.[a-z]{2,}|europa\.eu)$/.test(h)&&!registeredHosts.has(h)))return null;
  // No secrets or identity searches over public HTTP. Allow only non-sensitive
  // official archive query keys, not arbitrary user-provided parameters.
  for(const [k,v] of u.searchParams)if(!/^(format|eventid|starttime|endtime|minmagnitude|maxmagnitude|limit|orderby|p|year|month|page|offset)$/i.test(k)||!/^[-A-Za-z0-9_.:TZ+ ]{1,80}$/.test(v))return null;
  return u;
 }catch{return null;}
}
export function planCaseEvidenceReview(input:{caseRecord:CaseRow;objects:readonly ObjectRow[];now:string}){
 const {caseRecord,objects,now}=input;
 const policies=objects.filter(o=>o.kind==='RECORD'&&o.payload.contract===CASE_PUBLIC_SEARCH);
 const textScope=caseRecord.scope.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const packetOnly=/(packet.only|supplied packet|supplied .*casebook|do not (use|import) external|sin (fuentes|informacion|hechos) extern|solo (el )?paquete|strictly from the supplied|confidential only|private only|personal case|caso personal|vida privada|sin internet|no internet|no public search)/.test(textScope)
  ||policies.some(o=>o.payload.policy==='PACKET_ONLY'||o.payload.webForbidden===true);
 const explicit=policies.length===1&&policies[0].payload.policy==='PUBLIC_OFFICIAL_KNOWN_LINKS_ONLY'&&policies[0].payload.caseId===caseRecord.id&&policies[0].payload.caseCutoff===caseRecord.temporalWindow.cutoff&&Array.isArray(policies[0].payload.allowedUrls)&&policies[0].payload.allowedUrls.length>0&&policies[0].payload.allowedUrls.every(u=>!!publicOfficialUrl(u));
 const publicScope=explicit||/caso documental publico|public documentary|independent public source|official public source/.test(textScope);
 const policy=packetOnly?'PACKET_ONLY':publicScope&&policies.length<=1?'PUBLIC_KNOWN_LINKS_ONLY':'PUBLIC_SCOPE_NOT_DECLARED';
 const targets:{sourceRef:Ref;url:string;host:string;sourceType:string;declaredSourceVersion:unknown;declaredPublisher:unknown;priorByteHash:string|null}[]=[];
 const skipped:{sourceRef:string|null;reason:string}[]=[];
 if(policy==='PUBLIC_KNOWN_LINKS_ONLY'){
  for(const source of objects.filter(o=>o.kind==='SOURCE')){
   const p=source.payload,m=row(p.metadata),url=publicOfficialUrl(p.externalRef),type=text(p.sourceType);
   if(!type?.startsWith('OFFICIAL_PUBLIC_')&&!explicit&&!['PUBLIC_BENCHMARK_SCHEMA','PUBLIC_BENCHMARK_PORTAL','PUBLIC_PORTAL','PUBLIC_DOCUMENT','PUBLIC_BENCHMARK'].includes(type??''))continue;
   if(!url||!text(source.canonicalRef?.id)){skipped.push({sourceRef:source.canonicalRef?.id??null,reason:'PUBLIC_OFFICIAL_HOST_OR_SAFE_URL_NOT_BOUND'});continue;}
   if(!explicit&&!(text(m.sourceStatus)?.startsWith('PUBLIC_URL_VERIFIED')||m.snapshotStatus==='OBSERVED_TOOL_FETCH'||m.publicRetrievalAuthorized===true)){
    skipped.push({sourceRef:source.canonicalRef?.id??null,reason:'PUBLIC_LINK_AUTHORIZATION_NOT_RECORDED'});continue;
   }
   if(explicit&&Array.isArray(policies[0].payload.allowedUrls)&&!policies[0].payload.allowedUrls.includes(url.toString())){skipped.push({sourceRef:source.canonicalRef?.id??null,reason:'LINK_OUTSIDE_FROZEN_ALLOWLIST'});continue;}
   // A rolling feed retrieved today cannot reconstruct the contents of a
   // historical T0. The old feed metadata remains a record, never raw bytes.
   const cutoff=validClock(caseRecord.temporalWindow.cutoff),current=validClock(now);
   if(/\/summary\/[^/]*(hour|day|week|month)\.geojson$/i.test(url.pathname)&&(!cutoff||!current||current.microseconds-cutoff.microseconds>86400000000n)){
    skipped.push({sourceRef:source.canonicalRef?.id??null,reason:'HISTORICAL_ROLLING_FEED_REQUIRES_EXACT_ARCHIVE_QUERY'});continue;
   }
   if(targets.some(x=>x.url===url.toString()))continue;
   targets.push({sourceRef:source.canonicalRef!,url:url.toString(),host:url.hostname,sourceType:type??'UNDECLARED',declaredSourceVersion:m.officialApiVersion??m.sourceVersion??null,declaredPublisher:m.sourcePublisher??null,
    priorByteHash:m.sha256Basis==='EXACT_SOURCE_RESPONSE_BYTES'&&sha(source.canonicalRef?.hash)?source.canonicalRef.hash:null});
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
  next:policy==='PACKET_ONLY'?'Review supplied packet only; record unsupported links.':policy!=='PUBLIC_KNOWN_LINKS_ONLY'?'Record the specific public evidence scope and authorized official link, or supply the private source through the existing case intake.':!targets.length?'Identify an exact authorized archival or documentary source; no appropriate linked material was found in this case.':'Reconcile retrieval identity, time, provenance and proposition with an independent reviewer.',
  discoveryBoundary:discovery?'DECLARED_PUBLIC_QUERY_ONLY':query&&!withinIndexWindow?'HISTORICAL_DISCOVERY_REQUIRES_EXACT_ARCHIVE_QUERY':'NO_AUTHORIZED_BOUNDED_PUBLIC_QUERY; NO BROAD SEARCH OF CASE PROSE',
  closureAuthorized:false};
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
