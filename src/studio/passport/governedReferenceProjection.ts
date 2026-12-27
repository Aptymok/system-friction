/** Explicit cross-surface references for an owned Studio object.
 * No inference from title similarity, user prompt or genre. No authority expansion.
 */
type Row = Record<string, unknown>;
const rec=(value:unknown):Row =>
  value!==null && typeof value==='object' && !Array.isArray(value) ? value as Row:{};
const str=(value:unknown):string|null =>
  typeof value==='string' && value.trim().length ? value.trim() : null;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AGENT_ID=/^[a-zA-Z0-9][a-zA-Z0-9:_./-]{0,119}$/;
export type StudioGovernedReferences = {
  caseIds:string[];
  agentIds:string[];
  rootReceiptRefs:string[];
  declarationSource:'STUDIO_OBJECT_METADATA_ONLY';
  matchedBy:'EXPLICIT_IDENTIFIER_ONLY';
};
function refs(value:unknown):unknown[]{
  if(Array.isArray(value))return value.slice(0,24);
  return value===undefined || value===null ? []:[value];
}
export function extractStudioGovernedReferences(metadata:unknown):StudioGovernedReferences {
  const meta=rec(metadata);
  const passport=rec(meta.passport);
  const links=rec(meta.governedRefs);
  const caseIds=[...new Set([
    meta.caseId,meta.case_id,passport.caseId,
    ...refs(links.caseIds),...refs(links.caseId),
  ].flatMap(value=>{
    const candidate=str(value);
    return candidate && UUID.test(candidate)?[candidate]:[];
  }))].slice(0,6);
  const agentIds=[...new Set([
    meta.agentId,passport.agentId,
    ...refs(links.agentIds),
  ].flatMap(value=>{
    const candidate=str(value);
    return candidate&&AGENT_ID.test(candidate)?[candidate]:[];
  }))].slice(0,12);
  const rootReceiptRefs=[...new Set([
    ...refs(links.rootReceiptRefs),
  ].flatMap(value=>{
    const candidate=str(value);
    return candidate&&candidate.length<=180&&AGENT_ID.test(candidate)?[candidate]:[];
  }))].slice(0,12);
  return {
    caseIds,agentIds,rootReceiptRefs,
    declarationSource:'STUDIO_OBJECT_METADATA_ONLY',
    matchedBy:'EXPLICIT_IDENTIFIER_ONLY',
  };
}

export type ActivityProject='PERSONAL'|'SFI'|'KXTXR';
/** An owner can declare a classification, not grant evidence transfer or
 * convert a cross-project reference into an institutional observation.
 * Older/ambiguous records are deliberately left unclassified. */
export function projectStudioDeclaredProject(metadata:unknown):{
  project:ActivityProject|null;
  status:'UNCLASSIFIED'|'DECLARED_UNVERIFIED'|'CONFLICT'|'INVALID';
  source:'STUDIO_METADATA_DECLARATION_ONLY';
  evidenceTransferAuthorized:false;
}{
  const meta=rec(metadata),passport=rec(meta.passport);
  const values=[meta.activityProject,passport.project].filter(v=>v!==undefined&&v!==null);
  const boundary={source:'STUDIO_METADATA_DECLARATION_ONLY' as const,evidenceTransferAuthorized:false as const};
  if(!values.length)return {...boundary,project:null,status:'UNCLASSIFIED'};
  const normalized=values.map(v=>typeof v==='string'?v.trim().toUpperCase():null);
  const valid=(v:unknown):v is ActivityProject=>v==='PERSONAL'||v==='SFI'||v==='KXTXR';
  if(!normalized.every(valid))return {...boundary,project:null,status:'INVALID'};
  if(new Set(normalized).size!==1)return {...boundary,project:null,status:'CONFLICT'};
  return {...boundary,project:normalized[0],status:'DECLARED_UNVERIFIED'};
}
