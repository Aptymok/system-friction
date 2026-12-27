import {Fragment} from 'react';

/**
 * Contract guide only. No signed execution read projection is wired to these
 * surfaces yet. Never derive signed state from a legacy terminal/role receipt,
 * caller-supplied payload, fixture, or deployment assumption.
 */
const stages=[
 {name:'REQUESTED',description:'A scoped task request: agent, project, case/revision, objective, exact action and parameters, source and authority. A request is not permission to execute.'},
 {name:'T0',description:'Before work: dated signed requester/executor declarations and a distinct approver; exact authorized input/configuration digest, source and evidence cutoff, completeness and gaps, execution hypothesis, result hypothesis, expected and minimum RETURN, time windows and resource limits.'},
 {name:'ATTEMPT',description:'An exclusive persisted attempt linked to T0, actual destination/source and time. Requested provider/model/version are distinct from provider-attested actual identity; deterministic work explicitly declares no model. Unconfirmed egress is not retried.'},
 {name:'T1',description:'A signed executor attestation of actual work, observed or unknown outcome, evidence references, concise decision rationale, contrast with expected outcome, and possible next alternative. This is not self-acceptance.'},
 {name:'RETURN',description:'The independently observed consequence, contrasted against the predeclared minimum and expected criterion with evidence, units, uncertainty and deadline. A missed deadline is not proof of irrecoverability.'},
 {name:'INDEPENDENT REVIEW',description:'A distinct reviewer signs PASS, FAIL or ABSTAIN for the exact linked record and criterion. An external hash commitment is separate from independent review or evidence truth.'},
] as const;

export function SignedExecutionLifecycleReading({legacyReceipt=false}:{legacyReceipt?:boolean}){
 return <details data-sfi-signed-lifecycle="VERIFIED_READ_UNAVAILABLE" className="sfiSignedLifecycleReading">
  <summary>Signed execution lifecycle · verified read unavailable</summary>
  <p>The contract is described here, but an authorized, verified signed lifecycle read is not connected to this panel. No signed lifecycle counts or completion are inferred.</p>
  {legacyReceipt&&<p>Existing terminal history is legacy for this reading. It is not a verified signed T0, T1, RETURN or independent-review record.</p>}
  <dl>{stages.map(stage=><Fragment key={stage.name}><dt>{stage.name} · NOT ESTABLISHED IN THIS READ</dt><dd>{stage.description}</dd></Fragment>)}</dl>
  <p>Required before a signed record can be shown: authenticated project and case scope, enrolled signer identities, verified immutable ledger readback, and linked attempt, terminal and independent-review evidence where applicable.</p>
  <small>Reality Chain · Reality Passport · Reconstruction Horizon: inspect authorized case records separately. This guide does not establish retrieval loss, an external seal, or new execution authority.</small>
 </details>;
}
