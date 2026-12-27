import { createHash } from 'node:crypto';

const FIELD = 'https://www.systemfriction.org/field';
const CANONICAL = 'https://www.systemfriction.org/observatory';
const BODY_LIMIT = 256 * 1024;
const REDIRECTS = new Set([301, 302, 307, 308]);

// Public HTTP observations cannot certify the authenticated field projection,
// domain inputs, deployed source commit, or production readiness.
export async function observePublicFieldTransport(fetcher = globalThis.fetch) {
  const result = {
    contract: 'SFI-FIELD-PUBLIC-TRANSPORT-1.0',
    observationScope: 'PUBLIC_HTTP_TRANSPORT_ONLY',
    observedAt: new Date().toISOString(),
    aliasUrl: FIELD,
    canonicalUrl: CANONICAL,
    aliasStatus: null,
    aliasExactCanonicalLocation: null,
    canonicalStatus: null,
    canonicalContentType: null,
    canonicalBodyBytes: null,
    canonicalBodySha256: null,
    institutionalTitleObserved: null,
    transportVerdict: 'ABSTAIN',
    reason: 'TRANSPORT_NOT_OBSERVED',
    authenticatedRendering: 'NOT_OBSERVED',
    deployedSourceIdentity: 'NOT_OBSERVED',
    fullFieldAssurance: 'NOT_OBSERVED',
  };
  const finish = (transportVerdict, reason) => ({
    ...result, transportVerdict, reason, completedAt: new Date().toISOString(),
  });
  const get = (url) => fetcher(url, {
    method: 'GET', redirect: 'manual', credentials: 'omit',
    headers: { accept: 'text/html' }, signal: AbortSignal.timeout(10_000),
  });
  let alias;
  try { alias = await get(FIELD); }
  catch { return finish('ABSTAIN', 'ALIAS_TRANSPORT_UNAVAILABLE'); }
  result.aliasStatus = alias.status;

  let destination;
  try {
    const location = alias.headers.get('location');
    destination = location ? new URL(location, FIELD).href : null;
  } catch { destination = null; }
  result.aliasExactCanonicalLocation = destination === CANONICAL;
  // No arbitrary Location is followed; the only next request is the known
  // canonical same-origin destination. Do not carry or persist the raw header.
  await alias.body?.cancel().catch(() => {});
  if (!REDIRECTS.has(alias.status) || !result.aliasExactCanonicalLocation) {
    return finish('FAIL', 'ALIAS_STATUS_OR_LOCATION_MISMATCH');
  }

  let canonical;
  try { canonical = await get(CANONICAL); }
  catch { return finish('ABSTAIN', 'CANONICAL_TRANSPORT_UNAVAILABLE'); }
  result.canonicalStatus = canonical.status;
  result.canonicalContentType = canonical.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? null;
  if (canonical.status !== 200 || result.canonicalContentType !== 'text/html' || !canonical.body) {
    await canonical.body?.cancel().catch(() => {});
    return finish('FAIL', 'CANONICAL_STATUS_OR_MEDIA_TYPE_MISMATCH');
  }

  const reader = canonical.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > BODY_LIMIT) {
        await reader.cancel().catch(() => {});
        return finish('ABSTAIN', 'CANONICAL_BODY_LIMIT_EXCEEDED');
      }
      chunks.push(Buffer.from(value));
    }
  } catch {
    return finish('ABSTAIN', 'CANONICAL_BODY_READ_FAILED');
  } finally { reader.releaseLock(); }
  const body = Buffer.concat(chunks, length);
  result.canonicalBodyBytes = body.byteLength;
  result.canonicalBodySha256 = createHash('sha256').update(body).digest('hex');
  // Identity marker is a narrow transport check, not proof that scripts
  // executed or that the field data were visible, current or calibrated.
  result.institutionalTitleObserved = /<title\b[^>]*>\s*System Friction Institute\s*<\/title>/i.test(body.toString('utf8'));
  if (!result.institutionalTitleObserved) return finish('FAIL', 'CANONICAL_IDENTITY_MARKER_MISSING');
  return finish('PASS', 'EXPECTED_ALIAS_AND_INSTITUTIONAL_HTML_OBSERVED');
}
