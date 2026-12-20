import type { AmvEvidenceRecord } from '@/memory/amv/core/evidenceTypes';
import { evaluateAmvEvidence } from '@/memory/amv/agents/evidenceAgent';
import { buildAmvGraph } from '@/memory/amv/core/amvGraphBuilder';

import {
  wrapEvidenceReading,
  wrapGraphReading,
} from '@/agents/runtime/amvReading';

import {
  relayPhenomenonReading,
} from '@/agents/runtime/PhenomenonRelay';

import {
  appendEpistemicEvent,
} from '@/memory/events/eventStore';


const RUNTIME_SCHEMA =
  '2026-07-26.sfi-amv-runtime-publisher.v1';


export async function publishAmvEvidenceIntoRuntime(
  evidence: AmvEvidenceRecord,
  logbookId: string,
)
{

  const result = evaluateAmvEvidence(evidence);

  const reading = wrapEvidenceReading(
    evidence.sourceId,
    result
  );


  const cognitiveEvent =
    relayPhenomenonReading(
      reading,
      logbookId
    );


  const appended =
    await appendEpistemicEvent({
      ...cognitiveEvent,
      schemaVersion: RUNTIME_SCHEMA,
    });


  console.log(
    '[AMV_RUNTIME_APPEND]',
    JSON.stringify(appended, null, 2)
  );


  return appended;
}



export async function publishAmvGraphIntoRuntime(
  scope: string,
  subject: string,
  logbookId: string,
) {

  const graph =
    buildAmvGraph(
      scope,
      subject
    );


  const reading =
    wrapGraphReading(
      scope,
      graph
    );


  const cognitiveEvent =
    relayPhenomenonReading(
      reading,
      logbookId
    );


  const appended =
    await appendEpistemicEvent({
      ...cognitiveEvent,
      schemaVersion: RUNTIME_SCHEMA,
    });


  console.log(
    '[AMV_GRAPH_APPEND]',
    JSON.stringify(appended, null, 2)
  );


  return appended;
}