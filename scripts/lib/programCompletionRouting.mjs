const STOP_WORDS = new Set([
  'that','this','with','from','when','where','only','must','should','required',
  'through','into','without','while','after','before','under','have','remain',
  'real','current','existing','every','same','their','them','then','than',
  'para','como','debe','deben','desde','entre','cuando','donde','cada','todo',
]);

export function significantTokens(value) {
  const text = String(value ?? '').toLowerCase();
  return [...new Set((text.match(/[a-z0-9_:-]{4,}/g) || []).filter(token => !STOP_WORDS.has(token)))].slice(0, 10);
}

function declaredOwner(issue) {
  const body = String(issue?.body ?? '');
  const match = body.match(/^\s*Owner:\s*(SFI-0[0-8])\b/im);
  return match?.[1]?.toUpperCase() ?? null;
}

/**
 * Match a completion requirement only to an open trajectory owned by the
 * requirement's declared SFI workstream. Lexical similarity is a tie-breaker
 * within that owner boundary, never a substitute for institutional ownership.
 */
export function matchRequirementIssue(requirement, openIssues) {
  const owner = String(requirement?.owner ?? '').trim().toUpperCase();
  const ownerCandidates = owner
    ? openIssues.filter(issue => declaredOwner(issue) === owner)
    : openIssues;

  // SFI-00 has one active Control Room queue; use institutional ownership, not keyword overlap.
  if (owner === 'SFI-00' && ownerCandidates.length === 1) return ownerCandidates[0];

  // If the declared owner has no active trajectory, return no match so the
  // completion controller routes the gap to ROOT instead of another owner.
  if (owner && ownerCandidates.length === 0) return null;

  const sourceWs = String(requirement?.source ?? '').match(/WS-(0[1-8])/i)?.[1];
  const tokens = significantTokens(requirement?.requirement).slice(0, 6);
  let best = null;
  let bestScore = 0;

  for (const issue of ownerCandidates) {
    if (issue.number === 389 || issue.number === 405) continue;
    const hay = `${issue.title || ''} ${issue.body || ''}`.toLowerCase();
    let score = 0;
    if (sourceWs && hay.includes(`ws-${sourceWs}`)) score += 5;
    for (const token of tokens) if (hay.includes(token)) score += 1;
    if (score > bestScore) {
      bestScore = score;
      best = issue;
    }
  }

  return bestScore >= (sourceWs ? 5 : 3) ? best : null;
}

/**
 * SFI-00 coordinates cross-workstream integration. An active Control Room
 * trajectory does not convert an evidence-backed PARTIAL requirement into
 * implementation IN_PROGRESS; it only supplies a durable coordination route.
 */
export function activeTrajectoryDisposition(requirement, repositoryEvidenceCount = 0) {
  const owner = String(requirement?.owner ?? '').trim().toUpperCase();
  return owner === 'SFI-00' && repositoryEvidenceCount > 0 ? 'PARTIAL' : 'IN_PROGRESS';
}
