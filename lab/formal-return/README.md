# Method Lab — Formal RETURN constraint check

This repository-native validation lane exercises the existing empirical RETURN owner, not an alternative authority, simulator or data store. It uses Lean 4.35.0's maintained `lake comparator` and `lake check`. It does not prove that SFI evidence is true, that its entire TypeScript implementation is formally verified, or that a real RETURN occurred.

## Source mapping
- [Quantum Topology](https://github.com/formal-math-library/quantum-topology/tree/4934c65b02a1a91fbdcd7ddc4a69bfd1e335ccbf): Apache-2.0 Lean code, CC-BY-4.0 non-code. Its separation of declarations, proofs, evidence and known faults informs this independent work; no mathematics, code or data imported. Quantum topology itself is not asserted to model institutional decisions.
- [Lean Comparator](https://github.com/leanprover/comparator/tree/865edc14486c3388e9225daa971da8e157488c3e): archived upstream recommends core comparator/check. [Lean 4.35.0 CLI](https://github.com/leanprover/lean4/blob/v4.35.0/src/lake/Lake/CLI/Help.lean): actual sandboxed checker usage. No old Comparator code imported.
- Runtime source: `src/core/cycle/universalReturnContrastIdempotency.ts`, `empiricalContrastPrerequisite` and `wasRecordedBeforeReturn`. This bounded abstraction represents eight prerequisite booleans, and positive safe integer sequences. It does not model absolute UTC event windows, JS type coercion, provenance validation, or semantic truth.

`Challenge.lean` specifies obligations separately from `Solution.lean`, which imports only the contract module. Both modules declare genuine theorems, as required by the core comparator's constant-kind check. The independently compiled challenge uses reverse case elimination; the solution uses forward case elimination. Neither relies on placeholder axioms; comparator restricts the solution to standard axioms. Runtime parity exhaustively checks the 256 boolean combinations plus a 49-case sequence boundary sample against the existing TypeScript entry point. These tests are not observations of production.

Run locally in this directory with the pinned toolchain, bubblewrap and Node >=22:
```
lake update
lake comparator --config comparator.json
lake check
node --experimental-strip-types check-runtime.mjs
```
The CI workflow retains actual checker output and source hashes. A failed or unavailable checker is not a PASS. Do not read a formal check as empirical authorization or independent evidence. Preserve the CI artifact and its originating commit when submitting findings to the existing Method Lab evidence review.

## Toolchain provenance and reproducibility boundary

Verified against the upstream action tags using Git ref resolution, and against the action SHAs in successful CI run 51788443858:
- [actions/checkout v4.4.0](https://github.com/actions/checkout/tree/11d5960a326750d5838078e36cf38b85af677262)
- [actions/setup-node v4.4.0](https://github.com/actions/setup-node/tree/49933ea5288caeca8642d1e84afbd3f7d6820020)
- [actions/upload-artifact v4.6.2](https://github.com/actions/upload-artifact/tree/ea165f8d65b6e75b540449e92b4886f43607fa02)
- Node v22.24.0: [official distribution index](https://nodejs.org/dist/index.json), release date 2026-12-07; exact version is checked at runtime.
- Lean v4.35.0 Linux x64: [official GitHub release metadata](https://api.github.com/repos/leanprover/lean4/releases/tags/v4.35.0), asset ID 634574462, published digest `sha256:7289597a44543246c9227b8cae501767e095ce17f6d448b95fc4a8dc97268f6d`. The workflow checks the downloaded bytes before extraction; an absent or mismatching digest blocks proof execution.

The OS family is pinned to Ubuntu 26.04 (the previous successful runner reported Ubuntu 26.04.1) but GitHub's hosted image, kernel, runner agent, and Ubuntu apt security updates are not immutable. We record the actual environment and package versions, not claim a bit-for-bit reproducible machine. These dependencies and GitHub's artifact-attestation boundary remain trusted infrastructure; the official asset digest is not independent proof of the publisher's correctness. No sandbox bypass is used.

## S21 / archive provenance — bounded candidate protocol

Separate three targets: (1) document-content discrimination, (2) independently attested generation/custody, and (3) whether the document's claims correspond to the event. Neither byte equality nor a cryptographic timestamp verifies the described event.

Use the existing Method Lab historical archive calibration runner for a real, read-only **content-equivalence control**. Obtain the source-hosted workflow excerpt independently, preserve exact bytes and the originating job reference, and pass only the timestamp-prefixed JSON capture lines:
```sh
node --import tsx scripts/research/mihm-foundation-calibration-t0.ts --s21-log path/to/independently-retrieved-source-excerpt.txt
```
The runner checks the frozen archive digest, documentary metrology, matching query identity and date support, then compares the actual values and source metadata. It never authenticates a supplied excerpt by its formatting, declares original sensor bytes present, runs judges, or promotes an archive to canon. A divergent result remains in the receipt.

For the exposed paired corpus, with one record per class for each (date, dimension), the content-only classifier sees (date, dimension, value). Of N pairs, D have distinct values and N−D are identical. At most 2D+(N−D) of 2N records can be distinguished: the best possible empirical accuracy is (N+D)/(2N). When D=0, the ceiling is 1/2 under equal priors. This is a deterministic finite-corpus bound, tested in the runtime; it neither establishes population indistinguishability from an observed accuracy of 1/2 nor measures an actual judge. It has distinct scoped Lean obligations for the identical-pair count, zero-change numerator and bounded numerator. The formal checker also proves interval support bounds and cumulative-review exclusion for circular or incomplete claims, with runtime parity cases against the actual Method Lab arithmetic. This is not a proof of the full classifier, metrology, or scientific validity.

A confirmatory S21/H9-H10 study is a separate preregistered, blinded protocol:
- Condition A: content only, no provenance metadata. Condition B: normalized content/presentation with matched negative controls. Condition C: verify independent timestamp, authorized signature, role and custody chain, including missing/falsified records. Condition D: independent adversarial reconstruction.
- Separate participants and models, document families and time periods used for training versus evaluation; preserve paired structure. Report balanced accuracy, sensitivity/specificity, false-original acceptance, abstention/coverage, and uncertainty; freeze K4's proposed threshold and all operational criteria before observing confirmation outcomes. Do not treat style, length, a confidence score or a valid hash as proof of origin. No source may be labeled independently authenticated solely by the classifier.
- Do not substitute this control for H11 (integration without historical rewriting), H12 (non-adjacent relations) or H13 (narrative framing). Those are distinct experiments, requiring their own controls and ethics where humans participate.
- Reuse the immutable Method Lab preregistration and RETURN dossiers with Reality Grounding; candidate or refuting evidence does not self-certify. No public preregistration, empirical mechanism claim, independent reviewer or human-subject execution is inferred by writing this protocol.

The single formal-return CI also runs on relevant main changes, without deployment or production effects. A local sandbox failure is retained as such; a successful Lean compilation alone is not Comparator certification.

### Instrument identifiability admission

Every empirical Method Lab claim now requires the separately preregistered identification strategy, estimand, observation mapping, assumptions, rival explanations and discriminating criterion. A held-out, reference-linked diagnostic records (without certifying) structural distinction, common support where relevant and an uncertainty interval for the discriminating test. Direct observation is descriptive only; model-based claims require the distinct structural and support receipts. Missing/unknown is not zero; non-identification and negative discrimination remain visible.

The previous five-level Grounding readiness predicate remains the scoped `levelContrastStatus`. Final readiness for **independent review only** is its conjunction with identification diagnostic readiness. The two new Lean obligations prove this conjunction cannot pass if either input is false; runtime QA tests all four Boolean combinations in addition to the previous 6,297 cases. These are logical checks, not proofs of a model's structural identifiability, data independence or empirical calibration. Legacy results remain untouched and exploratory until a future prospectively identifiable study; no retrospective validation.

### Retrospective episode, holiday and archive-learning contrasts

The existing runner also takes a source-hosted original excerpt, the exact later normalized response receipt, a source-context document and its selected literal extract, plus actual capture clocks. A calendar input must carry the regular and floating observed-date maps and official source URLs; optional source hashes and known episode anchors are retained. The original eight-weekday median is not overwritten. Exclusion of exact holidays, proximity windows, replenished references and known episode anchors are reported separately. Leave-one-out/design-vintage ranges are deterministic sensitivity, not statistical confidence intervals or metrological calibration.

```sh
node --import tsx scripts/research/mihm-foundation-calibration-t0.ts \
  --s21-log path/to/hosted-excerpt.txt --episode YYYY-MM-DD \
  --later-capture path/to/later-normalized-receipt.json --later-captured-at ISO-UTC-INSTANT \
  --context-document path/to/source-document --context-source https://public-source.example/path \
  --context-captured-at ISO-UTC-INSTANT --context-text 'exact observed extract' \
  --holiday-calendar path/to/verified-calendar-receipt.json \
  --s21-history replay --history-start YYYY-MM-DD --history-end YYYY-MM-DD \
  --history-corridor 0.20 --history-placebos 999 --history-seed 20261225
```

The calendar receipt fields are `nyc_calendar_regular_dates` and `nyc_calendar_floating` (maps from ISO day to source label), `calendar_sources` (source URLs), optional `calendar_download_hashes`, and optional `knownEpisodeAnchors`. The caller must independently establish provenance; the program does not authenticate supplied calendar metadata.

H11 replays a fixed illustrative reference corridor on the originally captured and later revised values, holding the policy constant. Its placebo shuffles whole revision vectors within month and weekday (preserving nested MTA relationships); impossible negative or inconsistent nested counts are rejected. The primary contrast is paired decision change and empirical distribution total variation against the descriptive placebo 95th percentile, with the preserved original digest. No shift, equal or weaker effect is a negative result for this particular replay; absence of change neither confirms nor disproves the general H11 claim. This is not an observed human or institutional decision, causal intervention or validated crisis threshold.

H12 uses the same eight-value evidence budget per arm: adjacent prior days versus nonadjacent same-weekday observations. Scores are per-source MAE against stored archive counts, not independently measured system function. Different elapsed lookbacks and calendar structure must be controlled by stronger comparators before confirmation. Preserve worsening per root, not only pooled improvement.

H13 deliberately stays NOT EXECUTED. A prospective, independently timestamped study requires neutral structured facts, factual-equivalent narrative, and matched-length neutral prose; fixed event information, blinded/randomized conditions, separated observers and independent blinded scoring; predefined valid/unsupported alternatives and uncertainty, inter-rater reliability and coverage, and a frozen minimum effect. Test whether narrative merely shifts beliefs or causes unsupported explanations. Consent/ethics review for humans, held-out events and distinct reviewer authority are mandatory. Do not substitute deterministic parsing for cognitive observation. All three studies are noncanonical until separately adjudicated under the existing Method Lab governance contract.
