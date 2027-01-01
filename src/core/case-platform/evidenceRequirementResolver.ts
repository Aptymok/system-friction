import {createHash} from 'node:crypto';
import {publicOfficialUrl,isSecFiling} from './caseEvidenceReview';
import { lookup } from 'node:dns/promises';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import { appendEpistemicEvent } from '@/memory/events/eventStore';

export const SFI_EVIDENCE_REQUIREMENT_RESOLVER_CONTRACT = 'SFI-EVIDENCE-REQUIREMENT-RESOLVER-1.2' as const;
export type SfiWebEvidencePolicy = 'WEB_REQUIRED' | 'WEB_OPTIONAL' | 'WEB_NOT_REQUIRED' | 'WEB_FORBIDDEN' | 'WEB_ALREADY_SUFFICIENT';
export type SfiClaimScope = 'REGULATORY' | 'SELF_REPORTED' | 'STATISTICAL' | 'TECHNICAL' | 'JOURNALISTIC' | 'SOCIAL_SIGNAL' | 'UNKNOWN';

const MAX_DIRECT_SOURCE_BYTES = 120_000;
const MIN_VERIFIED_QUERY_COVERAGE = 0.05;
const DIRECT_SOURCE_TOTAL_DEADLINE_MS = 8_000;
const DIRECT_SOURCE_INACTIVITY_TIMEOUT_MS = 8_000;

type Row = Record<string, unknown>;
export type UniversalWebSource = {
  id: string;
  url: string;
  title: string;
  publisher: string | null;
  snippet: string;
  publishedAt: string | null;
  retrievedAt: string;
  sourceType: 'official' | 'regulator' | 'news' | 'professional' | 'other';
  reliability: number;
  authority?: {
    sourceClass: 'PRIMARY_AUTHORITY' | 'PRIMARY_PARTY' | 'SECONDARY' | 'SOCIAL_OR_COMMUNITY' | 'UNKNOWN';
    claimScope: SfiClaimScope;
    admission: 'SOURCE_ONLY' | 'CANDIDATE_EVIDENCE' | 'CORROBORATION_REQUIRED';
    reason: string;
  };
  temporalValidity?: {
    publishedAt: string | null;
    retrievedAt: string;
    validFrom: string | null;
    validTo: string | null;
    status: 'CURRENT_UNKNOWN' | 'DATED_SOURCE' | 'VALIDITY_DECLARED';
  };
  verification?: {
    directFetch: boolean;
    httpStatus: number | null;
    contentType: string | null;
    excerpt: string | null;
    queryCoverage: number;
    verifiedAt: string | null;
    warning: string | null;
  };
};

function row(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
}

function text(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function strings(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map((item) => item.trim())
    : [];
}

function explicitPolicy(value: unknown): SfiWebEvidencePolicy | null {
  const candidate = text(value)?.toUpperCase();
  return candidate === 'WEB_REQUIRED' || candidate === 'WEB_OPTIONAL' || candidate === 'WEB_NOT_REQUIRED' || candidate === 'WEB_FORBIDDEN' || candidate === 'WEB_ALREADY_SUFFICIENT'
    ? candidate
    : null;
}

// Transport identity preserves the exact DNS hostname from the URL. Classification
// may normalize a leading www, but DNS resolution and TLS SNI must never do so.
function transportHostname(value: string) {
  return value.trim().toLowerCase().replace(/^\[/, '').replace(/\]$/, '');
}

function normalizeHostname(value: string) {
  return transportHostname(value).replace(/^www\./, '');
}

function host(url: string) {
  try { return normalizeHostname(new URL(url).hostname); } catch { return ''; }
}

function ipv4FromMappedIpv6(value: string) {
  const h = value.toLowerCase();
  if (!h.startsWith('::ffff:')) return null;
  const mapped = h.slice('::ffff:'.length);
  if (isIP(mapped) === 4) return mapped;
  const parts = mapped.split(':');
  if (parts.length !== 2 || parts.some((part) => !/^[0-9a-f]{1,4}$/.test(part))) return null;
  const high = Number.parseInt(parts[0], 16);
  const low = Number.parseInt(parts[1], 16);
  if (!Number.isFinite(high) || !Number.isFinite(low) || high > 0xffff || low > 0xffff) return null;
  const value32 = high * 65_536 + low;
  return [
    Math.floor(value32 / 16_777_216) % 256,
    Math.floor(value32 / 65_536) % 256,
    Math.floor(value32 / 256) % 256,
    value32 % 256,
  ].join('.');
}

export function isNonPublicNetworkAddress(value: string) {
  const address = transportHostname(value).split('%')[0];
  const version = isIP(address);
  if (version === 4) {
    const parts = address.split('.').map(Number);
    if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 192 && b === 0) return true;
    if (a === 192 && b === 2) return true;
    if (a === 198 && (b === 18 || b === 19 || b === 51)) return true;
    if (a === 203 && b === 0) return true;
    return false;
  }
  if (version === 6) {
    const h = address.toLowerCase();
    if (h === '::' || h === '::1') return true;
    if (/^f[cd]/.test(h)) return true;
    if (/^fe[89ab]/.test(h)) return true;
    if (/^ff/.test(h)) return true;
    if (/^2001:db8(?::|$)/.test(h)) return true;
    const mappedIpv4 = ipv4FromMappedIpv6(h);
    if (mappedIpv4) return isNonPublicNetworkAddress(mappedIpv4);
    return false;
  }
  return true;
}

function safePublicUrl(value: string) {
  try {
    const parsed = new URL(value);
    const hostname = transportHostname(parsed.hostname);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) return false;
    if (!hostname || hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')) return false;
    return isIP(hostname) ? !isNonPublicNetworkAddress(hostname) : true;
  } catch {
    return false;
  }
}

async function resolvePublicAddressesDetailed(value:string,deadlineAt?:number):Promise<{addresses:string[];reason:string|null}>{
 if(!safePublicUrl(value))return {addresses:[],reason:'UNSAFE_PUBLIC_URL'};
 const parsed=new URL(value),hostname=transportHostname(parsed.hostname);
 if(isIP(hostname))return isNonPublicNetworkAddress(hostname)?{addresses:[],reason:'NONPUBLIC_NETWORK_ADDRESS'}:{addresses:[hostname],reason:null};
 try{
  if(deadlineAt!==undefined&&deadlineAt-Date.now()<=0)return {addresses:[],reason:'DNS_RESOLUTION_TOTAL_DEADLINE'};
  const lookupPromise=lookup(hostname,{all:true,verbatim:true});
  let timer:ReturnType<typeof setTimeout>|undefined;
  const addresses=await (deadlineAt===undefined?lookupPromise:Promise.race([lookupPromise,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('DNS_RESOLUTION_TOTAL_DEADLINE')),Math.max(1,deadlineAt-Date.now()));})])).finally(()=>{if(timer)clearTimeout(timer);});
  if(!addresses.length)return {addresses:[],reason:'DNS_NO_ADDRESS_RETURNED'};
  if(addresses.some(e=>isNonPublicNetworkAddress(e.address)))return {addresses:[],reason:'DNS_RETURNED_NONPUBLIC_ADDRESS'};
  return {addresses:[...new Set(addresses.map(e=>transportHostname(e.address)))],reason:null};
 }catch(error){
  const code=row(error).code;
  return {addresses:[],reason:error instanceof Error&&error.message==='DNS_RESOLUTION_TOTAL_DEADLINE'?'DNS_RESOLUTION_TOTAL_DEADLINE':typeof code==='string'&&/^[A-Z_]{1,30}$/.test(code)?'DNS_RESOLUTION_FAILED_'+code:'DNS_RESOLUTION_FAILED_UNDETERMINED'};
 }
}
async function resolvePublicAddresses(value:string,deadlineAt?:number){return (await resolvePublicAddressesDetailed(value,deadlineAt)).addresses;}

function isRegulatorHostname(hostname: string) {
  const h = normalizeHostname(hostname);
  return /(^|\.)gob\.mx$/.test(h)
    || /(^|\.)gov$/.test(h)
    || /(^|\.)gov\.[a-z]{2,}$/.test(h)
    || /(^|\.)gov\.[a-z]{2,}\.[a-z]{2,}$/.test(h)
    || /(^|\.)go\.[a-z]{2,}$/.test(h)
    || h === 'europa.eu'
    || h.endsWith('.europa.eu');
}

function classifySource(url: string, _title: string): UniversalWebSource['sourceType'] {
  const hostname = host(url);
  if (isRegulatorHostname(hostname)) return 'regulator';
  if (/(^|\.)(linkedin\.com|crunchbase\.com)$/.test(hostname)) return 'professional';
  if (/(^|\.)(reuters\.com|bloomberg\.com|forbes\.com|expansion\.mx|eleconomista\.com\.mx|elfinanciero\.com\.mx|elceo\.com|elpais\.com|milenio\.com|cnn\.com|bbc\.com|bbc\.co\.uk)$/.test(hostname)) return 'news';
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    if (/\/(newsroom|news-room|investors?|press|about|blog)(\/|$)/.test(pathname)) return 'official';
  } catch {
    // Keep unknown source provenance as other.
  }
  return 'other';
}

function sourceAuthorityFor(source: Pick<UniversalWebSource, 'url' | 'sourceType' | 'publishedAt' | 'retrievedAt'>): NonNullable<UniversalWebSource['authority']> {
  const hostname = host(source.url);
  const social = /(^|\.)(facebook\.com|instagram\.com|threads\.net|threads\.com|x\.com|twitter\.com|tiktok\.com|reddit\.com)$/.test(hostname);
  if (social) return { sourceClass: 'SOCIAL_OR_COMMUNITY', claimScope: 'SOCIAL_SIGNAL', admission: 'SOURCE_ONLY', reason: 'Social publication can evidence that a statement was published; it does not establish the external claim as true.' };
  if (source.sourceType === 'regulator') return { sourceClass: 'PRIMARY_AUTHORITY', claimScope: 'REGULATORY', admission: 'CANDIDATE_EVIDENCE', reason: 'Government/regulator source is primary only for claims within its institutional authority; claim-level fit still requires verification.' };
  if (source.sourceType === 'official') return { sourceClass: 'PRIMARY_PARTY', claimScope: 'SELF_REPORTED', admission: 'CORROBORATION_REQUIRED', reason: 'Official first-party material is primary for what the party declares, not automatically for independent truth of the declaration.' };
  if (source.sourceType === 'news') return { sourceClass: 'SECONDARY', claimScope: 'JOURNALISTIC', admission: 'CORROBORATION_REQUIRED', reason: 'Secondary reporting may corroborate or discover claims but does not replace an available primary source.' };
  return { sourceClass: 'UNKNOWN', claimScope: 'UNKNOWN', admission: 'CORROBORATION_REQUIRED', reason: 'Source authority and claim scope are not established.' };
}

function temporalValidityFor(source: Pick<UniversalWebSource, 'publishedAt' | 'retrievedAt'>): NonNullable<UniversalWebSource['temporalValidity']> {
  return {
    publishedAt: source.publishedAt,
    retrievedAt: source.retrievedAt,
    validFrom: null,
    validTo: null,
    status: source.publishedAt ? 'DATED_SOURCE' : 'CURRENT_UNKNOWN',
  };
}

function withSourceEpistemics(source: UniversalWebSource): UniversalWebSource {
  return { ...source, authority: sourceAuthorityFor(source), temporalValidity: temporalValidityFor(source) };
}

function reliabilityFor(type: UniversalWebSource['sourceType'], url: string) {
  if (type === 'regulator') return 0.94;
  if (type === 'official') return 0.86;
  if (type === 'news') return 0.76;
  if (type === 'professional') return 0.62;
  return host(url) ? 0.55 : 0.35;
}

function requiredClaimScopeFor(blob: string): SfiClaimScope {
  if (/post|publicacion|published|facebook|instagram|threads|twitter|\bx\b|tiktok|reddit|social/.test(blob)) return 'SOCIAL_SIGNAL';
  if (/law|legal|regulat|regulacion|regulatorio|regulatory|norma|standard|gobierno|government|autoridad/.test(blob)) return 'REGULATORY';
  if (/technical|tecnico|specification|especificacion|manual|documentation|documentacion|release|version/.test(blob)) return 'TECHNICAL';
  if (/statistic|estadistic|dataset|indicator|indicador|measurement|medicion|census|censo/.test(blob)) return 'STATISTICAL';
  if (/company says|organization says|declara|afirma|anuncia|announces|self.report|first.party|official statement|comunicado/.test(blob)) return 'SELF_REPORTED';
  return 'UNKNOWN';
}

function authorityFitFor(source: UniversalWebSource, requiredScope: SfiClaimScope) {
  const authority = source.authority;
  if (!authority) return { fit: 'UNKNOWN' as const, reason: 'Source authority was not classified.' };
  if (requiredScope === 'UNKNOWN') return { fit: 'REVIEW_REQUIRED' as const, reason: 'Claim scope is not sufficiently bounded to admit a source by authority.' };
  if (requiredScope === 'SOCIAL_SIGNAL') {
    return authority.claimScope === 'SOCIAL_SIGNAL'
      ? { fit: 'FIT' as const, reason: 'The claim concerns the publication/social signal itself.' }
      : { fit: 'REVIEW_REQUIRED' as const, reason: 'A non-social source may corroborate context but does not establish the social publication event.' };
  }
  if (requiredScope === 'REGULATORY') {
    return authority.sourceClass === 'PRIMARY_AUTHORITY' && authority.claimScope === 'REGULATORY'
      ? { fit: 'FIT' as const, reason: 'Primary authority is aligned to the regulatory claim scope.' }
      : { fit: 'NO_FIT' as const, reason: 'Regulatory claims require claim-scoped primary authority; first-party, news, and social discovery are insufficient.' };
  }
  if (requiredScope === 'SELF_REPORTED') {
    return authority.sourceClass === 'PRIMARY_PARTY'
      ? { fit: 'FIT' as const, reason: 'First-party material can establish what the party itself declared.' }
      : { fit: 'REVIEW_REQUIRED' as const, reason: 'Secondary material may corroborate but is not the primary record of the party declaration.' };
  }
  return { fit: 'REVIEW_REQUIRED' as const, reason: 'This source class is not enough by itself to establish the requested claim scope.' };
}

function claimStrings(context: Row) {
  return [
    ...strings(context.claimsToVerify),
    ...strings(context.declaredClaims),
    ...strings(context.externalClaims),
    ...strings(context.missingEvidence),
  ].slice(0, 8);
}

function buildQueries(input: Row) {
  const signal = row(input.signal);
  const context = row(input.context);
  const claims = claimStrings(context);
  const base = [text(input.question), text(input.objective), text(signal.name), text(input.declaredFunction), text(input.systemType)]
    .filter((value): value is string => Boolean(value));
  const explicit = strings(context.webQueries);
  const queries = [...explicit, ...claims, base.join(' ')].filter(Boolean);
  if (base.length >= 2) queries.push(`${base[0]} ${base.at(-1)}`);
  return [...new Set(queries.map((value) => value.replace(/\s+/g, ' ').trim()).filter(Boolean))].slice(0, 3);
}

export function resolveUniversalEvidenceRequirements(inputValue: unknown) {
  const input = row(inputValue);
  const signal = row(input.signal);
  const context = row(input.context);
  const kind = (text(signal.kind) ?? 'unknown').toLowerCase();
  const blob = [input.question, input.objective, input.declaredFunction, input.systemType, JSON.stringify(context)]
    .filter(Boolean)
    .join(' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const hasSlaToken = /\bsla\b/.test(blob);
  const explicit = explicitPolicy(context.webPolicy) ?? explicitPolicy(context.externalEvidencePolicy);
  // First-party, bounded operational audits can declare their source boundary.
  // Never infer this exemption from wording: explicit external verification still wins.
  const firstPartyInternalAudit = context.sourceBoundary === 'SFI_INTERNAL_FIRST_PARTY'
    && context.requiresExternalVerification !== true
    && context.requiresCorroboration !== true
    && context.webForbidden !== false
    && ['json', 'dataset', 'csv', 'code', 'api_response', 'document', 'text'].includes(kind);
  const privacyBlocksWeb = context.webForbidden === true || /confidential only|private only|sin internet|no internet|no web|offline only/.test(blob);
  const internalObjectContext = ['dataset', 'csv', 'json', 'document', 'code', 'api_response'].includes(kind)
    && /internal|interno|dataset|archivo|file|registros|tickets|mesa de ayuda|repository|repo|workbook|xlsx|csv/.test(blob);
  const explicitExternalIntent = /latest|current|hoy|mercad|market|law|legal|regulat|regulacion|regulatorio|precio|price|compet|benchmark|trend|tendenc|public|social|release|lanzamiento|geopolit|world|mundo|extern|industry|sector|norma|standard|internet|web\b/.test(blob);
  const dynamicExternal = explicitExternalIntent || (hasSlaToken && !internalObjectContext);
  const verificationRequested = context.requiresExternalVerification === true
    || context.requiresCorroboration === true
    || /corrobor|cotej|contrastar.*fuente|fuente.*extern|verificar.*fuente|verify.*source|confirm.*source|internet|web\b/.test(blob);
  const internalValidationRequested = /validar|validation|validate|verify|verification|confirm|calidad de datos|data quality|semantica|timestamp|integridad|consistencia/.test(blob)
    && internalObjectContext
    && !verificationRequested
    && !dynamicExternal;
  const requiredClaimScope = requiredClaimScopeFor(blob);
  const authoritySensitive = ['REGULATORY', 'SELF_REPORTED', 'SOCIAL_SIGNAL'].includes(requiredClaimScope) || /official|oficial/.test(blob) || (hasSlaToken && !internalObjectContext);
  const strictlyInternal = internalObjectContext
    && !dynamicExternal
    && !verificationRequested;

  let webPolicy: SfiWebEvidencePolicy;
  if (explicit) webPolicy = explicit;
  else if (privacyBlocksWeb) webPolicy = 'WEB_FORBIDDEN';
  else if (firstPartyInternalAudit) webPolicy = 'WEB_NOT_REQUIRED';
  else if (verificationRequested || dynamicExternal) webPolicy = 'WEB_REQUIRED';
  else if (internalValidationRequested) webPolicy = 'WEB_NOT_REQUIRED';
  else if (kind === 'web_page' || kind === 'url') webPolicy = 'WEB_ALREADY_SUFFICIENT';
  else if (strictlyInternal) webPolicy = 'WEB_NOT_REQUIRED';
  else webPolicy = 'WEB_OPTIONAL';

  const requiredSourceCount = webPolicy === 'WEB_REQUIRED' ? 2 : 0;
  const requiredVerifiedSourceCount = webPolicy === 'WEB_REQUIRED'
    ? (context.requiresCorroboration === true || /corrobor|cotej|dos fuentes|multiple sources/.test(blob) ? 2 : 1)
    : 0;
  const lookbackDays = /today|hoy|current|actual|latest|ultim|recent/.test(blob) ? 30 : 180;
  return {
    contract: SFI_EVIDENCE_REQUIREMENT_RESOLVER_CONTRACT,
    webPolicy,
    requiredSourceCount,
    requiredVerifiedSourceCount,
    authoritySensitive,
    requiredClaimScope,
    queries: buildQueries(input),
    lookbackDays,
    blockingIfUnavailable: webPolicy === 'WEB_REQUIRED',
    lanes: {
      INTERNAL: true,
      USER: true,
      FILE: Boolean(text(signal.assetRef) || ['dataset', 'csv', 'json', 'document', 'image', 'audio', 'video'].includes(kind)),
      WEB: webPolicy !== 'WEB_FORBIDDEN' && webPolicy !== 'WEB_NOT_REQUIRED',
      WORLD: dynamicExternal,
    },
    runtimeBoundary: 'Bounded discovery plus bounded direct-source fetch. No LLM is required for retrieval; interpretation happens after sources are acquired.',
    epistemicBoundary: 'External retrieval produces imported SOURCE_CLAIMS. Direct fetch confirms source material was retrieved, not that a claim is true or accepted evidence.',
  };
}

function gdeltQueryText(query: string) {
  return query
    .replace(/site:([^\s]+)/gi, 'domain:$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 420);
}

async function gdeltQuery(query: string, lookbackDays: number): Promise<UniversalWebSource[]> {
  const url = new URL('https://api.gdeltproject.org/api/v2/doc/doc');
  url.searchParams.set('query', gdeltQueryText(query));
  url.searchParams.set('mode', 'ArtList');
  url.searchParams.set('format', 'json');
  url.searchParams.set('maxrecords', '12');
  url.searchParams.set('sort', 'HybridRel');
  url.searchParams.set('timespan', `${Math.max(1, Math.min(365, Math.round(lookbackDays)))}d`);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'SystemFrictionInstitute/1.1 universal-evidence' },
      signal: controller.signal,
      cache: 'no-store',
    });
    const json = await response.json().catch(() => null);
    if (!response.ok || !json || typeof json !== 'object') throw new Error(`gdelt_doc_http_${response.status}`);
    const articles = Array.isArray(row(json).articles) ? row(json).articles as unknown[] : [];
    const retrievedAt = new Date().toISOString();
    return articles.flatMap((articleValue, index) => {
      const article = row(articleValue);
      const articleUrl = text(article.url);
      if (!articleUrl || !safePublicUrl(articleUrl)) return [];
      const title = text(article.title) ?? host(articleUrl);
      const sourceType = classifySource(articleUrl, title);
      const publisher = text(article.domain) ?? (host(articleUrl) || null);
      return [{
        id: `WEB-${index + 1}-${host(articleUrl).replace(/[^a-z0-9]+/gi, '-').slice(0, 28) || 'source'}`,
        url: articleUrl,
        title,
        publisher,
        snippet: [title, publisher ? `Indexed publisher: ${publisher}` : ''].filter(Boolean).join('\n').slice(0, 1200),
        publishedAt: text(article.seendate),
        retrievedAt,
        sourceType,
        reliability: reliabilityFor(sourceType, articleUrl),
      }];
    });
  } finally {
    clearTimeout(timeout);
  }
}

const HTML_ENTITY_TEXT: Readonly<Record<string, string>> = {
  nbsp: ' ',
  amp: '&',
  quot: '"',
  '#39': "'",
  apos: "'",
};

function decodeKnownHtmlEntitiesOnce(value: string) {
  return value.replace(/&(nbsp|amp|quot|#39|apos);/gi, (entity) => {
    const key = entity.slice(1, -1).toLowerCase();
    return HTML_ENTITY_TEXT[key] ?? entity;
  });
}

function htmlToEvidenceText(value: string) {
  const lower = value.toLowerCase();
  let output = '';
  let cursor = 0;
  while (cursor < value.length) {
    const tagStart = value.indexOf('<', cursor);
    if (tagStart < 0) {
      output += value.slice(cursor);
      break;
    }
    output += value.slice(cursor, tagStart);
    if (value.startsWith('<!--', tagStart)) {
      const commentEnd = value.indexOf('-->', tagStart + 4);
      cursor = commentEnd >= 0 ? commentEnd + 3 : value.length;
      output += ' ';
      continue;
    }
    const tagEnd = value.indexOf('>', tagStart + 1);
    if (tagEnd < 0) {
      output += value.slice(tagStart);
      break;
    }
    const tagBody = value.slice(tagStart + 1, tagEnd).trimStart();
    const closing = tagBody.startsWith('/');
    const normalizedTagBody = closing ? tagBody.slice(1).trimStart() : tagBody;
    const tagName = normalizedTagBody.match(/^([a-z0-9:-]+)/i)?.[1]?.toLowerCase() ?? '';
    if (!closing && (tagName === 'script' || tagName === 'style')) {
      const closeStart = lower.indexOf(`</${tagName}`, tagEnd + 1);
      if (closeStart < 0) {
        cursor = value.length;
        output += ' ';
        continue;
      }
      const closeEnd = value.indexOf('>', closeStart + tagName.length + 2);
      cursor = closeEnd >= 0 ? closeEnd + 1 : value.length;
      output += ' ';
      continue;
    }
    output += ' ';
    cursor = tagEnd + 1;
  }
  return decodeKnownHtmlEntitiesOnce(output).replace(/\s+/g, ' ').trim();
}

function queryTerms(queries: string[]) {
  const stop = new Set(['para','como','what','with','from','this','that','sobre','entre','desde','hacia','the','and','del','las','los','una','uno','que','por','con']);
  return [...new Set(queries.join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/)
    .filter((term) => term.length >= 4 && !stop.has(term)))].slice(0, 40);
}

function coverageFor(content: string, terms: string[]) {
  if (!terms.length || !content) return 0;
  const normalized = content.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const matched = terms.filter((term) => normalized.includes(term)).length;
  return matched / terms.length;
}

// Public, already-authorized primary PDF and SEC EDGAR filing documents
// can exceed the ordinary text-response bound. Stream their exact digest
// without retaining chunks. The same bounded 16 MiB ceiling applies.
export function caseSourceResponseLimit(urlValue:string,contentType:string|null,caseReview:boolean){
  if(!caseReview)return MAX_DIRECT_SOURCE_BYTES;
  const url=publicOfficialUrl(urlValue);
  return url&&(/\.pdf$/i.test(url.pathname)&&/^application\/pdf(?:;|$)/i.test(contentType??'')
    ||isSecFiling(url)&&/^(text\/html|application\/xhtml\+xml)(?:;|$)/i.test(contentType??''))
    ?16*1024*1024:2_000_000;
}

export function readIncomingMessageBounded(response: IncomingMessage,maxBytes=MAX_DIRECT_SOURCE_BYTES,retainText=true) {
  return new Promise<{ text: string; bytesRead: number; truncated: boolean;sha256:string|null }>((resolve, reject) => {
    const declaredLength = Number(response.headers['content-length'] ?? Number.NaN);
    let truncated = Number.isFinite(declaredLength) && declaredLength > maxBytes;
    let bytesRead = 0;
    const chunks: Buffer[] = [];
    const hash=createHash('sha256');
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      const incomplete=truncated||!response.complete||(Number.isFinite(declaredLength)&&declaredLength!==bytesRead);
      resolve({ text: retainText?Buffer.concat(chunks).toString('utf8'):'', bytesRead, truncated:incomplete,sha256:!incomplete&&bytesRead>0?hash.digest('hex'):null });
    };

    response.on('data', (value: Buffer | string) => {
      if (settled) return;
      const chunk = Buffer.isBuffer(value) ? value : Buffer.from(value);
      const remaining = maxBytes - bytesRead;
      if (remaining <= 0) {
        truncated = true;
        response.destroy();
        finish();
        return;
      }
      if (chunk.length > remaining) {
        if(retainText)chunks.push(chunk.subarray(0, remaining));
        hash.update(chunk.subarray(0,remaining));
        bytesRead += remaining;
        truncated = true;
        response.destroy();
        finish();
        return;
      }
      if(retainText)chunks.push(chunk);
      hash.update(chunk);
      bytesRead += chunk.length;
    });
    response.on('end', finish);
    response.on('error', (error) => {
      if (!settled) reject(error);
    });
  });
}

type PinnedResponse = {
  status: number;
  contentType: string | null;
  location: string | null;
  bodyText: string;
  truncated: boolean;
  bytesRead:number;
  sha256:string|null;
  contentEncoding:string|null;
  lastModified:string|null;
  etag:string|null;
};

function requestPinnedAddress(urlValue: string, address: string, deadlineAt: number,caseReview=false): Promise<PinnedResponse> {
  const remainingMs = deadlineAt - Date.now();
  if (remainingMs <= 0) return Promise.reject(new Error('DIRECT_FETCH_TOTAL_DEADLINE'));
  const parsed = new URL(urlValue);
  const originalHostname = transportHostname(parsed.hostname);
  const common = {
    hostname: address,
    port: parsed.port ? Number(parsed.port) : undefined,
    method: 'GET',
    path: `${parsed.pathname}${parsed.search}`,
    headers: {
      Accept: caseReview?'text/html,text/plain,application/xhtml+xml,application/json,application/geo+json,application/pdf':'text/html,text/plain,application/xhtml+xml',
      'Accept-Encoding':'identity',
      Host: parsed.host,
      'User-Agent': 'SystemFrictionInstitute/1.1 source-corroboration',
    },
  };

  return new Promise((resolve, reject) => {
    let deadline: ReturnType<typeof setTimeout> | null = null;
    const finishResolve = (value: PinnedResponse) => {
      if (deadline) clearTimeout(deadline);
      resolve(value);
    };
    const finishReject = (error: unknown) => {
      if (deadline) clearTimeout(deadline);
      reject(error);
    };
    const onResponse = async (response: IncomingMessage) => {
      try {
        const body = await readIncomingMessageBounded(response,caseSourceResponseLimit(urlValue,text(response.headers['content-type']),caseReview),!caseReview);
        finishResolve({
          status: response.statusCode ?? 0,
          contentType: text(response.headers['content-type']),
          location: text(response.headers.location),
          bodyText: body.text,
          truncated: body.truncated,
          bytesRead:body.bytesRead,sha256:body.sha256,contentEncoding:text(response.headers['content-encoding']),lastModified:text(response.headers['last-modified']),etag:text(response.headers.etag),
        });
      } catch (error) {
        finishReject(error);
      }
    };

    const request = parsed.protocol === 'https:'
      ? httpsRequest({
          ...common,
          servername: isIP(originalHostname) ? undefined : originalHostname,
          rejectUnauthorized: true,
        }, onResponse)
      : httpRequest(common, onResponse);

    deadline = setTimeout(
      () => request.destroy(new Error('DIRECT_FETCH_TOTAL_DEADLINE')),
      Math.max(1, remainingMs),
    );
    request.setTimeout(
      Math.min(DIRECT_SOURCE_INACTIVITY_TIMEOUT_MS, Math.max(1, remainingMs)),
      () => request.destroy(new Error('DIRECT_FETCH_INACTIVITY_TIMEOUT')),
    );
    request.on('error', finishReject);
    request.on('close', () => {
      if (deadline) clearTimeout(deadline);
    });
    request.end();
  });
}

async function requestPinnedSource(urlValue: string, addresses: string[], deadlineAt: number,caseReview=false) {
  let lastError: unknown = null;
  for (const address of addresses.slice(0, 4)) {
    if (Date.now() >= deadlineAt) throw new Error('DIRECT_FETCH_TOTAL_DEADLINE');
    try {
      return await requestPinnedAddress(urlValue, address, deadlineAt,caseReview);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('DIRECT_FETCH_NO_VALIDATED_ADDRESS_CONNECTED');
}

async function fetchDirectSource(source: UniversalWebSource, terms: string[]): Promise<UniversalWebSource> {
  let currentUrl = source.url;
  const sourceDeadlineAt = Date.now() + DIRECT_SOURCE_TOTAL_DEADLINE_MS;
  for (let redirect = 0; redirect < 3; redirect += 1) {
    if (Date.now() >= sourceDeadlineAt) {
      return { ...source, verification: { directFetch: false, httpStatus: null, contentType: null, excerpt: null, queryCoverage: 0, verifiedAt: null, warning: 'DIRECT_FETCH_TOTAL_DEADLINE' } };
    }
    // Resolve once, reject if any address is non-public, then connect only to an
    // address from this validated set. The network connection cannot perform a
    // second unpinned DNS resolution and therefore cannot be DNS-rebound.
    const validatedAddresses = await resolvePublicAddresses(currentUrl, sourceDeadlineAt);
    if (!validatedAddresses.length) {
      return { ...source, verification: { directFetch: false, httpStatus: null, contentType: null, excerpt: null, queryCoverage: 0, verifiedAt: null, warning: 'UNSAFE_OR_UNRESOLVABLE_SOURCE_URL' } };
    }
    try {
      const response = await requestPinnedSource(currentUrl, validatedAddresses, sourceDeadlineAt);
      if (response.status >= 300 && response.status < 400) {
        if (!response.location) break;
        currentUrl = new URL(response.location, currentUrl).toString();
        continue;
      }
      if (response.status < 200 || response.status >= 300 || !response.contentType || !/text\/html|text\/plain|application\/xhtml\+xml/i.test(response.contentType)) {
        return { ...source, verification: { directFetch: false, httpStatus: response.status, contentType: response.contentType, excerpt: null, queryCoverage: 0, verifiedAt: null, warning: `DIRECT_FETCH_UNUSABLE_${response.status}` } };
      }
      const plain = htmlToEvidenceText(response.bodyText).slice(0, 8_000);
      // Relevance is qualified only by material actually retrieved from the final
      // URL. Discovery titles/snippets cannot make an irrelevant redirect target
      // satisfy WEB_REQUIRED.
      const queryCoverage = coverageFor(plain, terms);
      const directFetch = plain.length > 80;
      const relevanceQualified = queryCoverage >= MIN_VERIFIED_QUERY_COVERAGE;
      const warning = !directFetch
        ? 'DIRECT_FETCH_EMPTY_TEXT'
        : !relevanceQualified
          ? 'DIRECT_FETCH_LOW_QUERY_RELEVANCE'
          : response.truncated
            ? 'DIRECT_FETCH_BODY_TRUNCATED'
            : null;
      const finalSourceType = classifySource(currentUrl, source.title);
      const finalReliability = reliabilityFor(finalSourceType, currentUrl);
      return {
        ...source,
        url: currentUrl,
        publisher: host(currentUrl) || source.publisher,
        sourceType: finalSourceType,
        reliability: finalReliability,
        snippet: plain ? plain.slice(0, 1600) : source.snippet,
        verification: {
          directFetch,
          httpStatus: response.status,
          contentType: response.contentType,
          excerpt: plain ? plain.slice(0, 4000) : null,
          queryCoverage,
          verifiedAt: directFetch ? new Date().toISOString() : null,
          warning,
        },
      };
    } catch (error) {
      return {
        ...source,
        verification: {
          directFetch: false,
          httpStatus: null,
          contentType: null,
          excerpt: null,
          queryCoverage: 0,
          verifiedAt: null,
          warning: `DIRECT_FETCH_FAILED:${error instanceof Error ? error.message : String(error)}`,
        },
      };
    }
  }
  return { ...source, verification: { directFetch: false, httpStatus: null, contentType: null, excerpt: null, queryCoverage: 0, verifiedAt: null, warning: 'DIRECT_FETCH_REDIRECT_LIMIT' } };
}

async function boundedPublicRetrieval(queries: string[], lookbackDays: number) {
  const settled = await Promise.allSettled(queries.slice(0, 3).map((query) => gdeltQuery(query, lookbackDays)));
  const warnings = settled.flatMap((result, index) => result.status === 'rejected'
    ? [`GDELT_QUERY_${index + 1}_FAILED:${result.reason instanceof Error ? result.reason.message : String(result.reason)}`]
    : []);
  const byUrl = new Map<string, UniversalWebSource>();
  for (const result of settled) {
    if (result.status !== 'fulfilled') continue;
    for (const source of result.value) if (!byUrl.has(source.url)) byUrl.set(source.url, source);
  }
  const discovered = [...byUrl.values()].sort((a, b) => b.reliability - a.reliability).slice(0, 24);
  const terms = queryTerms(queries);
  const verificationPairs = await Promise.all(discovered.slice(0, 6).map(async (source) => ({
    discoveredUrl: source.url,
    verified: await fetchDirectSource(source, terms),
  })));
  const verifiedByDiscoveredUrl = new Map(verificationPairs.map((item) => [item.discoveredUrl, item.verified]));
  const verified = verificationPairs.map((item) => item.verified);
  const sources = discovered.map((source) => withSourceEpistemics(verifiedByDiscoveredUrl.get(source.url) ?? source));
  return {
    provider: 'gdelt_discovery_plus_pinned_direct_source_fetch',
    sources,
    warnings: [...warnings, ...verified.flatMap((source) => source.verification?.warning ? [`${source.id}:${source.verification.warning}`] : [])],
  };
}

function distinctSourcesByResolvedUrl(sources: UniversalWebSource[]) {
  const byResolvedUrl = new Map<string, UniversalWebSource>();
  for (const source of sources) {
    let key = source.url;
    try { key = new URL(source.url).toString(); } catch { /* retain exact value */ }
    if (!byResolvedUrl.has(key)) byResolvedUrl.set(key, source);
  }
  return [...byResolvedUrl.values()];
}

export type UniversalWebEvidenceAcquisition = {
  attempted: boolean;
  satisfied: boolean;
  policy: SfiWebEvidencePolicy;
  provider: string | null;
  sources: UniversalWebSource[];
  warnings: string[];
  queries: string[];
  eventId: string | null;
};

export async function acquireUniversalWebEvidence(inputValue: unknown, actorId: string, tenantId: string, cycleKey: string): Promise<UniversalWebEvidenceAcquisition> {
  const requirement = resolveUniversalEvidenceRequirements(inputValue);
  if (requirement.webPolicy === 'WEB_FORBIDDEN' || requirement.webPolicy === 'WEB_NOT_REQUIRED' || requirement.webPolicy === 'WEB_ALREADY_SUFFICIENT') {
    return { attempted: false, satisfied: true, policy: requirement.webPolicy, provider: null, sources: [], warnings: [], queries: requirement.queries, eventId: null };
  }
  if (!requirement.queries.length) {
    return { attempted: false, satisfied: requirement.webPolicy !== 'WEB_REQUIRED', policy: requirement.webPolicy, provider: null, sources: [], warnings: ['WEB_QUERY_PLAN_EMPTY'], queries: [], eventId: null };
  }

  const result = await boundedPublicRetrieval(requirement.queries, requirement.lookbackDays);
  const directFetchSources = distinctSourcesByResolvedUrl(result.sources.filter((source) => source.verification?.directFetch === true));
  const verifiedSources = directFetchSources.filter((source) => Number(source.verification?.queryCoverage ?? 0) >= MIN_VERIFIED_QUERY_COVERAGE);
  const authorityFits = verifiedSources.map((source) => ({ source, ...authorityFitFor(source, requirement.requiredClaimScope) }));
  const authoritativeVerified = authorityFits.filter((item) => item.fit === 'FIT').map((item) => item.source);
  const discoverySatisfied = result.sources.length >= requirement.requiredSourceCount;
  const directVerificationSatisfied = verifiedSources.length >= requirement.requiredVerifiedSourceCount;
  const authoritySatisfied = !requirement.authoritySensitive || authoritativeVerified.length > 0;
  const satisfied = requirement.webPolicy !== 'WEB_REQUIRED'
    ? true
    : discoverySatisfied && directVerificationSatisfied && authoritySatisfied;
  const event = await appendEpistemicEvent({
    eventName: 'SFI_UNIVERSAL_WEB_EVIDENCE_ACQUIRED',
    epistemicClass: 'imported',
    confidence: satisfied ? 0.82 : 0.4,
    payload: {
      actorId,
      tenantId,
      cycleKey,
      policy: requirement.webPolicy,
      requiredSourceCount: requirement.requiredSourceCount,
      requiredVerifiedSourceCount: requirement.requiredVerifiedSourceCount,
      minimumQueryCoverage: MIN_VERIFIED_QUERY_COVERAGE,
      authoritySensitive: requirement.authoritySensitive,
      requiredClaimScope: requirement.requiredClaimScope,
      authoritySatisfied,
      authorityFit: authorityFits.map((item) => ({ sourceId: item.source.id, fit: item.fit, reason: item.reason })),
      sourceAuthority: result.sources.map((source) => ({ sourceId: source.id, authority: source.authority, temporalValidity: source.temporalValidity })),
      provider: result.provider,
      queries: requirement.queries,
      warnings: result.warnings,
      sources: result.sources.map((source) => ({ ...source, epistemicClass: 'SOURCE_CLAIM' })),
      sourceCount: result.sources.length,
      directFetchSourceCount: directFetchSources.length,
      verifiedSourceCount: verifiedSources.length,
      authoritativeVerifiedSourceCount: authoritativeVerified.length,
      satisfied,
      executionBoundary: 'BOUNDED_DISCOVERY_PLUS_DNS_PINNED_DIRECT_SOURCE_FETCH_NO_LLM',
      epistemicBoundary: "Direct retrieval establishes that source material was fetched and records an excerpt. The exact URL hostname is preserved for DNS and TLS transport, the connection is pinned to a prevalidated public address, redirects are revalidated under one shared wall-clock deadline per source, and source provenance is recomputed from the final URL. Verification additionally requires query relevance measured only from final fetched material and distinct resolved source URLs; authority-sensitive cases require explicit fit between the claim scope and the source's authority. Neither an official domain nor a numeric source reputation is sufficient by itself. Neither retrieval nor authority fit makes the source claim accepted evidence or proves causal/factual truth.",
    },
    occurredAt: new Date().toISOString(),
    source: { sourceId: 'universal_evidence_acquisition', sourceType: 'public_research' },
    logbookId: `universal-evidence:${cycleKey}`,
    lineage: result.sources.map((source) => source.url),
  });
  return {
    attempted: true,
    satisfied,
    policy: requirement.webPolicy,
    provider: result.provider,
    sources: result.sources,
    warnings: result.warnings,
    queries: requirement.queries,
    eventId: event.ok ? String(event.data.event_id ?? '') : null,
  };
}


/** A case source review retrieves only the already authorized official URL
 * over existing DNS-pinned TLS transport. No raw body, authenticity claim,
 * authority finding, evidence promotion or temporal validity is inferred. */
export async function retrieveAuthorizedCasePublicSource(urlValue:string,authorizedHost:string){
 const retrievedAt=()=>new Date().toISOString(),redirects:string[]=[];
 let current=urlValue;
 const deadline=Date.now()+DIRECT_SOURCE_TOTAL_DEADLINE_MS;
 const blocked=(reason:string)=>({status:'BLOCKED_RETRIEVAL' as const,reason,requestedUrl:urlValue,finalUrl:redirects.at(-1)??null,redirects,retrievedAt:retrievedAt(),sha256:null});
 for(let hop=0;hop<3;hop++){
  const approved=publicOfficialUrl(current);
  if(!approved||approved.hostname!==authorizedHost)return blocked('REDIRECT_OR_URL_OUTSIDE_AUTHORIZED_OFFICIAL_HOST');
  const network=await resolvePublicAddressesDetailed(current,deadline);
  if(!network.addresses.length)return blocked(network.reason??'DNS_RESOLUTION_FAILED_UNDETERMINED');
  try{
   const response=await requestPinnedSource(current,network.addresses,deadline,true);
   if(response.status>=300&&response.status<400){
    if(!response.location)return blocked('REDIRECT_WITHOUT_LOCATION');
    current=new URL(response.location,current).toString();
    // Store only an authorized candidate redirect, never a secret-bearing URL.
    if(publicOfficialUrl(current)?.hostname!==authorizedHost)return blocked('REDIRECT_OUTSIDE_AUTHORIZED_OFFICIAL_HOST');
    redirects.push(current);continue;
   }
   const valid=response.status===200&&response.sha256&&!response.truncated&&(!response.contentEncoding||response.contentEncoding==='identity')&&
      response.contentType&&/^(text\/(html|plain)|application\/(json|geo\+json|pdf|xhtml\+xml))(;|$)/i.test(response.contentType);
   if(!valid)return {...blocked(response.truncated?'SOURCE_RESPONSE_EXCEEDS_BOUND_OR_INCOMPLETE':'HTTP_ENCODING_CONTENT_UNUSABLE'),httpStatus:response.status,byteCount:response.bytesRead,contentType:response.contentType};
   return {status:'FETCHED_COMPLETE' as const,reason:'TLS_HOST_AND_EXACT_RESPONSE_BYTES_OBSERVED_ONLY',requestedUrl:urlValue,finalUrl:current,redirects,retrievedAt:retrievedAt(),
    verifiedTransportHost:approved.hostname,httpStatus:response.status,byteCount:response.bytesRead,sha256:response.sha256,contentType:response.contentType,
    providerLastModified:response.lastModified,providerEtag:response.etag,publicationAt:null,eventAt:null,availableAt:null,
    authenticity:'TRANSPORT_HOST_VERIFIED_NOT_DOCUMENT_OR_PROPOSITION_AUTHENTICITY',epistemicClass:'SOURCE_HASH_OBSERVED_ONLY',rawBytesRetained:false,custody:'NOT_RETAINED_BY_REVIEW_WORKER'};
  }catch{return blocked('DIRECT_FETCH_UNAVAILABLE');}
 }
 return blocked('REDIRECT_LIMIT');
}

/** Only explicitly declared public/non-sensitive search plans may use this
 * existing public discovery service; it returns candidate URLs, not evidence. */
export async function discoverAuthorizedCasePublicSources(plan:{query:string;host:string;lookbackDays:number}){
 if(!publicOfficialUrl('https://'+plan.host+'/')||!/^[\p{L}\p{N} .,_-]{1,180}$/u.test(plan.query))return {status:'BLOCKED' as const,reason:'QUERY_OR_HOST_INVALID',candidates:[],retrievedAt:new Date().toISOString()};
 try{
  const queriedAt=new Date().toISOString(),lookbackFrom=new Date(Date.parse(queriedAt)-plan.lookbackDays*86400000).toISOString();
  const result=await gdeltQuery(plan.query+' domain:'+plan.host,plan.lookbackDays);
  return {queryWindow:{from:lookbackFrom,to:queriedAt,basis:'INDEX_LOOKBACK_NOT_PUBLICATION_VERIFICATION'},status:'DISCOVERY_CANDIDATES_ONLY' as const,reason:'PUBLIC_INDEX_NOT_EXHAUSTIVE_NOT_OFFICIAL_ATTESTATION',retrievedAt:new Date().toISOString(),
   candidateCount:result.length,candidates:result.filter(x=>publicOfficialUrl(x.url)?.hostname===plan.host).slice(0,6).map(x=>({url:x.url,indexedAt:x.publishedAt}))};
 }catch{return {status:'DISCOVERY_UNAVAILABLE' as const,reason:'PUBLIC_INDEX_READ_FAILED',candidates:[],retrievedAt:new Date().toISOString()};}
}
