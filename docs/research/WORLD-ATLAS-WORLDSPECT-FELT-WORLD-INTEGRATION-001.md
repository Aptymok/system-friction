# World Atlas × WorldSpect × THE FELT WORLD — Integration and Falsification Record 001

**Date:** 2026-12-13  
**Repository:** `Aptymok/system-friction`  
**Branch:** `main`  
**Baseline commit inspected:** `1d1d5273d87d5273a8b909e13a9c8b5de23768a0`  
**Status:** `REPOSITORY_REVIEWED / INTEGRATION_PROPOSED / EMPIRICAL_VALIDATION_PENDING`  
**Authority:** research addendum only. This record does not ratify a methodology, alter runtime contracts, change canonical formulas, authorize participant-data collection, or claim an empirical RETURN.

## 1. Decision

**Adopt the 17-vector Atlas as a candidate source/indicator catalogue for WorldSpect, not as a replacement World Vector and not as the human mind vector.**

**Keep WorldSpect as the existing world-context instrument. Keep THE FELT WORLD as the human-experience research construct.** Connect them only through an explicitly observed exposure/stimulus/session record. Do not collapse the three into one score.

The correct integration is therefore:

`REAL WORLD → source observations / Atlas catalogue → WorldSpect world-context snapshot → bounded exposure or stimulus → THE FELT WORLD participant response → analysis and contrast`

The arrows are proposed data relationships, not causal claims. A WorldSpect signal does not establish that a participant encountered, noticed, understood, remembered, or felt it.

## 2. What the repository already establishes

The following are observed in the inspected `main` tree:

1. `src/lib/sfi/worldspect.ts` declares ten WorldSpect keys: `CULTURAL`, `ECONOMY`, `GEO_DIGITAL`, `GEOPOLITICAL`, `BIO`, `CLIMATE`, `INSTITUTIONAL`, `MEMETIC`, `TECH`, and `AFFECTIVE`.
2. `src/lib/worldspect/source-adapter-contract.ts` defines typed source observations, domains, layers, provenance/access metadata, timestamps, status, trust, degradation, and signal fields.
3. `src/lib/worldspect/vector-aggregator.ts` aggregates source observations into ten domain cells and a world snapshot, retaining source counts, selected layers, trust, degradation, coverage, and degraded-source identifiers.
4. `src/lib/mihm/methodologyRegistry.ts` registers World Vector as a world-context instrument with `PHI_W`, distinct from MOP-H, ScoreFriction, PPOI, and SFI institutional state.
5. `docs/SFI_METHODOLOGY_OBSERVATION_CANON.md` explicitly prohibits treating world context as diagnosis or causal attribution for a person or organization, and prohibits averaging method-specific Phi values.
6. `docs/research/THE-FELT-WORLD-EVIDENCE-APPLICATION-001.md` states that the participant-response instrument (PRM) does not yet have a canonical executable contract; no raw human-experience dataset had been imported or analyzed at the time of that audit.
7. `docs/research/THE-FELT-WORLD-DYNAMOS-V2-ADMISSION-AND-HOLLYWOOD-MUSIC-VIDEO-PITCH-001.md` records DynAMoS v2.0.1 as the selected first audiovisual-response feasibility dataset, while explicitly stating that local raw bytes and participant-level analysis were not yet available/executed.

These facts establish existing architecture and research decisions. They do not establish that the instruments have been empirically validated.

## 3. What the Atlas contributes

The 17 entries supplied for this review are best treated as **candidate observable families and source routes**. They are not yet 17 calibrated dimensions. Their thresholds, cadence, access, source comparability, and tension interpretations remain proposed or unverified unless a separate source receipt establishes otherwise.

| Atlas vector | Candidate WorldSpect destination | Integration rule / limitation |
|---|---|---|
| V01 precipitation and drought | CLIMATE | Preserve physical indicator, geography, period, units, and source; do not convert all drought measures to one value without calibration. |
| V02 river/reservoir levels | CLIMATE (physical/hydrological sublayer) | Keep hydrology distinct from meteorological climate. Current layer vocabulary has no explicit hydrology layer. |
| V03 cyclones, earthquakes, fires, heatwaves | CLIMATE and/or BIO, by event type | Do not force earthquakes or all fires into a climate interpretation. The current ten-domain ontology lacks a general physical-hazard class. |
| V04 crop condition/yield | ECONOMY, with climate/BIO context links | Preserve crop, region, season, forecast/observed status, and model provenance. Do not mix forecast with observed yield. |
| V05 outbreaks/health alerts | BIO | Keep case counts, alert levels, reporting delays, and official definitions source-specific. |
| V06 food/fertilizer prices | ECONOMY / MARKET | Retain commodity, currency, market, frequency, and nominal/real basis. |
| V07 energy prices/differentials | ECONOMY / MARKET | Preserve benchmark, delivery point, units, and differential; avoid treating unlike markets as interchangeable. |
| V08 bilateral product trade | ECONOMY | Preserve reporter/partner, product code, flow direction, value/quantity, and revision vintage. |
| V09 reserves/FX/financial buffers | ECONOMY / MACRO | Separate stock from flow and nominal level from adequacy ratio. |
| V10 maritime chokepoint transit/port calls | ECONOMY, with geopolitical exposure links | Transit is a physical/logistical observation; political cause requires independent evidence. Current layers lack an explicit logistics layer. |
| V11 port congestion/dwell/freight | ECONOMY, with infrastructure/logistics sublayer | Keep port, route, measure, and observation cadence; avoid substituting freight indices for measured dwell time. |
| V12 inventories/stocks-to-use | ECONOMY / MACRO or MARKET, by source | Preserve commodity, geography, reporting period, and stock definition. |
| V13 conflict/protest events | GEOPOLITICAL and/or INSTITUTIONAL | Distinguish event occurrence, event coding, actor attribution, and intensity. Event databases are not neutral ground truth. |
| V14 trade restrictions/sanctions/export controls | INSTITUTIONAL and GEOPOLITICAL | Record issuing authority, legal status, scope, effective date, and affected products/entities. |
| V15 diplomatic interactions by dyad | GEOPOLITICAL / GOVERNANCE | Coded events are indicators of reported interaction, not direct measures of intent or hostility. |
| V16 attention/narrative tone | MEMETIC / ATTENTION | Treat as information/attention/narrative signal. It does not measure an individual's affect, belief, comprehension, or memory. |
| V17 displacement/migration | SOCIAL-demographic context; provisional links to BIO, CULTURAL, and INSTITUTIONAL | The current ten-domain list has no explicit social-demographic domain. Do not disguise this gap by calling displacement an affective measure. |

### Atlas mapping decision

- Keep all 17 Atlas identifiers intact as source/indicator families.
- Map each observation to one primary WorldSpect domain and, where justified, additional contextual links. A multi-domain link must not duplicate the same observation as if it were independent evidence.
- Add missing concepts first as typed layers/source meanings where possible, not as new top-level domains by default.
- Record an explicit ontology gap where no defensible current domain exists. V02, V03, V10, V11, and V17 expose important gaps (hydrology, physical hazards, logistics, and social-demographic mobility).
- Do not import the Atlas proposed thresholds as WorldSpect thresholds. They require source-specific calibration, historical coverage checks, and false-positive/false-negative evaluation.

## 4. Critical falsification: the AFFECTIVE domain

The current `priorityLayers()` implementation selects `AFFECTIVE_PROXY`, then falls back to `ATTENTION`, then `DIGITAL_ACTIVITY` for the WorldSpect `AFFECTIVE` domain.

This is a construct-validity risk. If the fallback is used, a domain named AFFECTIVE can be populated by attention or digital activity rather than an affect measurement. Those are not equivalent constructs.

**Decision:** quarantine `AFFECTIVE` as a world-level proxy domain for interpretation until its source semantics and fallback behavior are explicitly constrained and documented. It must never be treated as THE FELT WORLD, MOP-H, or a direct measure of any person's felt affect. Any future world-level affective climate estimate must be labelled ecological/aggregate and proxy-derived, with its own validity evidence. No participant-level inference may be made from it.

This record does not change the code or canonical domain name; it records a required review gate.

## 5. THE FELT WORLD: separate human-experience object

THE FELT WORLD concerns an identified participant in an identified session, exposed to a bounded stimulus or event under declared conditions. Its candidate measurement families remain:

- **Perceptual:** sensory detection, salience, and perceived qualities.
- **Cognitive:** attention, comprehension, interpretation, uncertainty, and appraisal.
- **Affective:** self-reported valence, activation/arousal where justified, discrete labels, ambivalence, and intensity.
- **Temporal:** onset, duration, change, peak, and recovery/return across the stimulus.
- **Embodied/physiological:** optional sensor channels, interpreted only as indirect indicators and never as transparent access to subjective feeling.
- **Memory:** familiarity, immediate recall, delayed recall, and recognition.
- **Meaning/narrative:** participant-authored interpretation, associations, and perceived significance.
- **Behavioral response:** optional choices, response latency, and task performance.

These are proposed measurement families, not a validated universal taxonomy. Preserve the participant's own response and disagreement between participants. Do not reduce experience to a single emotional score.

The participant/session is the human observation object. WorldSpect is contextual metadata around that object. The stimulus itself remains a separate bounded artifact that may be analyzed with ScoreFriction/FAD. These records must be linked by explicit identifiers and timestamps, not merged into one vector.

## 6. Required bridge: exposure, not assumed causality

A valid connection between world context and human response requires an intermediate record containing, at minimum:

- participant pseudonymous identifier and session identifier;
- stimulus/artifact identifier and exact version/hash;
- exposure start/end and presentation conditions;
- participant location/context only at an ethically approved resolution;
- relevant WorldSpect snapshot identifier and observation age;
- whether exposure was directly observed, participant-reported, or merely inferred;
- prior familiarity and declared exposure where relevant;
- consent, purpose, retention, and access constraints.

Without that bridge, the correct relation is **context available**, not **participant exposed**. Even confirmed exposure does not prove attention, comprehension, memory, or affect; those require their own observations.

## 7. Research tests and falsification gates

1. **Construct separation:** show that WorldSpect indicators, stimulus features, and participant responses are empirically distinguishable. If they collapse into one latent factor only because of shared source construction or leakage, the proposed separation must be revised.
2. **Incremental validity:** compare a participant-response baseline using stimulus/session variables against a model that additionally includes WorldSpect context. World context is useful only if it improves held-out prediction or explanation under a preregistered estimand.
3. **Exposure mediation:** test whether context adds information only when actual exposure is documented. If inferred exposure performs similarly, report that the bridge is not identified rather than claiming a mechanism.
4. **Temporal precedence:** WorldSpect observations must precede or overlap the declared exposure window. Later information must not be backdated into what the participant could have experienced.
5. **Cross-person heterogeneity:** retain individual response traces and distributions; a population mean must not erase opposing or ambiguous responses.
6. **Cross-context transfer:** hold out participants, stimuli, and, where feasible, language/cultural contexts. Report subgroup failures and calibration.
7. **AFFECTIVE domain audit:** test whether the AFFECTIVE cell is supported by actual affective-proxy sources or merely by attention/digital-activity fallback. If the latter, the affective interpretation fails.
8. **Atlas source admission:** verify each source's access, license, grain, cadence, historical depth, missingness, revision behavior, and independent corroboration before operational use.

Failure of incremental validity means WorldSpect remains contextual metadata for this research question; it does not invalidate WorldSpect as a world-context instrument. Failure of exposure identification means no contextual effect claim can be made. Failure of the AFFECTIVE audit blocks affective interpretation, not the other nine domains.

## 8. Reuse and implementation boundary

Reuse the existing chain:

- Atlas / Reference Bank: preserve source families, cases, precedents, hypotheses, predictions, outcomes, and genealogy.
- WorldSpect adapters and source-observation contract: ingest external observations with source, layer, timestamp, access kind, status, trust, and degradation.
- WorldSpect aggregator and Observatory: produce a time-bounded world-context snapshot and trajectory.
- ScoreFriction/FAD: characterize the bounded audiovisual stimulus, not the participant.
- Method Lab: preregister the participant-response protocol, splits, metrics, and falsification gates.
- THE FELT WORLD / future PRM contract: capture participant/session response only after instrument specification, ethics, consent, and governance review.
- Evidence/provenance and PPOI: preserve longitudinal evidence and rival hypotheses where the research becomes a persistent phenomenon.

Do not create a second World Vector, a parallel source aggregator, or a second participant-response platform. Do not promote a research document into a canonical method or production runtime by implication.

## 9. What changes now, and what does not

**Changes in research interpretation:**
- Atlas is classified as a candidate source/indicator catalogue feeding WorldSpect.
- The 17 Atlas identifiers remain distinct from the ten WorldSpect domain axes.
- The AFFECTIVE fallback is explicitly flagged as a construct-validity risk.
- A documented exposure bridge is required before connecting world context to participant experience.
- THE FELT WORLD remains a distinct human-experience research object.

**Does not change:**
- No WorldSpect formula, domain key, threshold, source adapter, or production runtime is modified.
- No MIHM or Phi definition is changed.
- No Atlas threshold is adopted.
- No PRM executable contract is declared to exist.
- No dataset bytes are claimed as imported; no participant-level analysis, experiment, validation, or RETURN is claimed.
- No causal relationship between world conditions and human experience is asserted.

## 10. Next executable gate

1. Review the 17 Atlas source families against the existing WorldSpect adapter inventory and mark each `ACTIVE / PARTIAL / UNVERIFIED / BLOCKED` using actual access receipts.
2. Resolve the five ontology gaps above without adding top-level domains prematurely.
3. Audit AFFECTIVE layer selection and label behavior with real adapter outputs.
4. Complete the PRM study protocol and participant/exposure record under Method Lab and the required research/ethics governance.
5. Admit DynAMoS v2.0.1 locally under its license, verify files/checksums/schema, and run the preregistered data-quality analysis before any model fitting.
6. Compare stimulus-only and stimulus-plus-context models on held-out participants and stimuli. Report incremental performance, calibration, uncertainty, and failure cases.

**Current conclusion:** architectural integration is coherent as a proposal; operational source coverage and empirical contribution to human-response prediction remain unverified. The correct result today is a typed connection with explicit epistemic boundaries, not a merged mega-vector.
