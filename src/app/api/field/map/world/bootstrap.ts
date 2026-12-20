import 'server-only';

import { runWorldObservationCycle } from '@/world/observatory/worldCycle';
import { runWorldCalibrationCycle } from '@/world/observatory/hypothesisCalibration';
import { runWorldHypothesisCycle } from '@/world/observatory/hypothesisCycle';

let inFlight: Promise<{
  observation: Awaited<ReturnType<typeof runWorldObservationCycle>>;
  hypotheses: Awaited<ReturnType<typeof runWorldHypothesisCycle>>;
  calibration: Awaited<ReturnType<typeof runWorldCalibrationCycle>>;
}> | null = null;

export function bootstrapWorldObservatory() {
  if (!inFlight) {
    inFlight = (async () => {
      const observation = await runWorldObservationCycle();
      const hypotheses = await runWorldHypothesisCycle();
      const calibration = await runWorldCalibrationCycle();
      return { observation, hypotheses, calibration };
    })().finally(() => {
      inFlight = null;
    });
  }

  return inFlight;
}
