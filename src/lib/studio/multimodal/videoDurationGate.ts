// This is an editorial delivery check, not a scientific RETURN or identity check.
export function observedVideoDuration(streamDuration: unknown, containerDuration: unknown): number | null {
  for (const value of [streamDuration, containerDuration]) {
    if (value === null || value === undefined || value === '') continue;
    const seconds = Number(value);
    if (Number.isFinite(seconds) && seconds > 0) return seconds;
  }
  return null;
}
export function durationMatchesTarget(observed: number | null, expected: number | null): boolean {
  return observed !== null && expected !== null && Number.isFinite(observed) && Number.isFinite(expected) &&
    observed > 0 && expected > 0 && Math.abs(observed - expected) <= 0.050000001;
}
