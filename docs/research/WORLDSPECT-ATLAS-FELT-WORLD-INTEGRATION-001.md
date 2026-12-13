# WorldSpect + Atlas + THE FELT WORLD — Integration Contract 001

**Date:** 2026-12-13  
**Repository:** `Aptymok/system-friction`  
**Target branch:** `main`  
**Status:** `INTEGRATION_DESIGN / EXISTING_RUNTIME_REUSED / EMPIRICAL_CALIBRATION_CONTINUES`  
**Scope:** unify the existing external-world instrument, the proposed 17-indicator Atlas, and the human-experience research instrument without creating parallel world-vector products or collapsing distinct measurement objects.

## 1. Decision

SFI will retain **WorldSpect / World Spectrum Vector** as the canonical external-world context instrument. The Atlas 17 are admitted as a **candidate indicator catalogue and source-expansion layer**, not as a second competing set of 17 top-level domains. The existing ten WorldSpect domains remain the aggregation domains until a separately evidenced revision is approved.

**THE FELT WORLD** remains the human-experience measurement layer. It receives contextual exposure from WorldSpect/Atlas, but it does not inherit their values as psychological measurements. A participant's experience must be measured from participant-level responses and/or consented behavioral or physiological observations.

This is a staged integration, not a claim that the full chain is already empirically validated.

## 2. Unified object model

1. **World reality / external context:** events, conditions, institutions, infrastructures, markets, environments and public information.
2. **Atlas indicators (V01–V17):** source-specific observations of selected external conditions. Each observation retains its native unit, direction, geography, time interval, source/version and missingness.
3. **WorldSpect:** aggregates eligible Atlas and existing source observations into the existing ten context domains, with source coverage, freshness, provenance, uncertainty and temporal change.
4. **Exposure bridge:** records whether, when and how a particular person/session was exposed to a relevant stimulus or context. Geographic or national co-occurrence alone is not individual exposure.
5. **THE FELT WORLD:** measures subjective experience (perception, cognition, affect, temporality, bodily experience, memory and meaning) through a versioned study instrument.
6. **PRM:** the participant/session response record and time-aligned response map. It is a required instrument definition to implement; it is not represented as an already operational canonical runtime.
7. **Analysis / return:** compares context-only predictions with context-plus-exposure-plus-response predictions on held-out participants, stimuli, periods and contexts.

The chain is:

`REAL WORLD → SOURCE OBSERVATION → ATLAS INDICATOR → WORLDSPECT CONTEXT → INDIVIDUAL EXPOSURE → FELT WORLD / PRM → ANALYSIS → RETURN`

Every arrow is a separately testable relationship. None is presumed causal.

## 3. Atlas-to-WorldSpect mapping

The mapping below is a proposed admission map. An indicator may have cross-domain relationships, but it receives one primary aggregation domain to prevent duplicate counting. Cross-domain relationships are retained as typed edges, not copied as additional independent observations.

| Atlas | Primary WorldSpect domain | Layer / relationship | Admission rule |
|---|---|---|---|
| V01 precipitation / drought | CLIMATE | PHYSICAL | Preserve SPI/SPEI/precipitation units and reference window; transform only with a documented baseline. |
| V02 river / reservoir levels | CLIMATE | PHYSICAL | Preserve basin/reservoir identity, capacity denominator and timestamp. |
| V03 physical hazards | CLIMATE | PHYSICAL | Keep hazard classes distinct; do not average earthquakes, fires, cyclones and heatwaves as if interchangeable. |
| V04 crop condition / yield | BIO | BIO_HEALTH / PHYSICAL relationship | Primary domain BIO for food-system condition; retain climate and economy links. Keep crop/region/season. |
| V05 outbreaks / health alerts | BIO | BIO_HEALTH | Preserve disease, geography, case definition, reporting lag and alert level. |
| V06 food / fertilizer prices | ECONOMY | MARKET | Separate food and input commodities; retain currency, unit and market. |
| V07 energy prices | ECONOMY | MARKET | Separate benchmark, delivery point, currency and frequency. |
| V08 bilateral product trade | ECONOMY | MACRO | Preserve reporter/partner/product/flow; trade edges are directed relationships, not just scalar pressure. |
| V09 reserves / FX / financial buffers | ECONOMY | MACRO | Preserve currency, valuation, denominator and reporting date. |
| V10 maritime chokepoint transit | GEO_DIGITAL | PHYSICAL / infrastructure relationship | Treat observed vessel/transit counts as infrastructure flow; retain chokepoint, direction, vessel class and coverage. |
| V11 port congestion / dwell / freight | GEO_DIGITAL | PHYSICAL / infrastructure relationship | Keep port, route, dwell-time definition, index and observation window. |
| V12 inventories / stocks-to-use | ECONOMY | MARKET | Preserve commodity, geography, stock definition and forecast vs observed distinction. |
| V13 conflict / protest events | GEOPOLITICAL | GOVERNANCE | Preserve event taxonomy, source coverage and geocoding uncertainty. |
| V14 restrictions / sanctions / export controls | INSTITUTIONAL | GOVERNANCE | Preserve issuing authority, legal status, scope, product and effective dates; link to geopolitical/trade edges. |
| V15 diplomatic interactions | GEOPOLITICAL | GOVERNANCE | Preserve dyad, event code, actor roles and source coding; do not infer intent from event count alone. |
| V16 attention / narrative tone | MEMETIC | ATTENTION | Treat as discourse/attention proxy, not population belief, comprehension, affect or individual exposure. |
| V17 displacement / migration | BIO | PHYSICAL / population-movement relationship | Preserve flow vs stock, origin/destination, population denominator and protection category; link to institutional and geopolitical domains. |

The mapping is deliberately conservative. The 17 indicators do not become 17 equally weighted components. The source record retains its own identity and semantics; WorldSpect receives only a versioned, documented normalized derivative.

## 4. Required observation contract for every Atlas indicator

Each admitted observation must carry:

- indicator ID and version;
- provider/source ID, dataset/release version, license/access basis and retrieval timestamp;
- observed time or interval, publication time and ingestion time as separate fields;
- geography and spatial resolution;
- native value, native unit, denominator where applicable;
- direction/polarity (what higher and lower mean);
- transformation name/version, reference population/baseline and normalized value if available;
- status: observed, stale, missing, degraded, estimated, forecast or simulated;
- quality/coverage metadata and source-specific uncertainty;
- raw evidence reference and immutable provenance/hash where supported.

A missing or unusable observation remains missing. It must not be converted to zero. Forecasts, estimates, proxy signals and direct observations remain different evidence classes.

## 5. Concrete implementation defects to correct in the existing WorldSpect path

Repository inspection on `main` identified these specific integration defects or design risks in the current implementation:

1. **No Atlas 17 admission/mapping registry is present in the inspected WorldSpect source registry.** Existing source adapters are concentrated in GDELT, FRED/BLS, NOAA/NASA, OpenAQ, YouTube/Reddit/GitHub and manual evidence. Atlas providers such as PortWatch, UN Comtrade, FAO, IMF, UNHCR/IOM and ACLED are not yet wired as their own verified Atlas adapters in the inspected registry.
2. **Domain aggregation chooses the first available priority layer.** `chooseDomainValue` selects one layer (for example MACRO before MARKET before ATTENTION) instead of preserving a transparent multi-layer domain profile. The chosen value can hide available evidence in other layers. Keep layer values visible and make the domain summary rule explicit/versioned.
3. **Normalization semantics are not enforced by the SourceObservation type.** The adapter contract accepts a numeric value but does not encode a required normalization transform, native unit, denominator, polarity or reference baseline. Atlas native indicators cannot safely be averaged until these are supplied.
4. **Missing/non-finite values can collapse to zero in the aggregation helper.** `clamp01` returns zero for non-finite values. Missingness must be handled before arithmetic and remain missing, not become a measured low signal.
5. **The WSI weighted-average denominator is the number of active vectors, not the sum of their effective weights.** This is not a conventional weighted mean and can attenuate the result when trust/degradation are below one. Any correction must be versioned and tested against historical snapshots; do not silently rewrite historical values.
6. **Affect and attention proxies are currently present in WorldSpect.** They describe public discourse/source signals, not a participant's subjective affect or actual exposure. They must not be reused as THE FELT WORLD response variables.
7. **The separate World Vector derivation merges source-derived domain values with reconstructed values.** The precedence and provenance of each winning value should be explicit so a source snapshot and a reconstructed aggregate cannot be mistaken for two independent observations.
8. **The World Vector persistence path stores daily observations and reports, but persistence readiness is a runtime condition.** A successful code path or repository definition does not establish that the tables are installed or that the latest observation was persisted. Read-back evidence is required for each operational claim.

These are repair targets, not reasons to suspend observation. The existing instrument may continue to be used with its current version and declared limitations while the next version is tested in parallel.

## 6. Operational use before calibration

SFI may use the current WorldSpect output as a provisional operational reading, provided each use exposes:

- instrument and formula version;
- actual observation timestamp and freshness;
- active domains and source coverage;
- direct vs proxy vs derived evidence;
- missing/degraded domains;
- uncertainty/confidence meaning;
- a statement that the reading is contextual, not causal or psychological.

Calibration is an improvement cycle, not a prerequisite to collecting and using clearly labeled provisional observations. No historical output is silently recalculated or overwritten.

## 7. THE FELT WORLD and PRM measurement boundary

WorldSpect/Atlas may describe the context surrounding a stimulus or participant session. To relate that context to human experience, the study must separately record:

- participant/session pseudonymous key and consent/eligibility;
- stimulus identity/version and exposure start/end;
- exposure evidence (presented, viewed/listened, interrupted, completed), without inferring attention from delivery alone;
- continuous or event-aligned response when the design supports it;
- post-stimulus self-report for perception, interpretation, affect, memory/recall and meaning;
- optional behavioral/physiological channels only when justified and consented;
- missingness, response latency, device quality and exclusions;
- AI predictions as model-derived outputs, never as observed human responses.

PRM should preserve time-aligned within-person response traces and between-person disagreement. It should not reduce experience to one scalar or infer emotion/consciousness directly from physiological proxies.

## 8. Minimum validation sequence

**Stage A — Contract and mapping:** register the 17 indicators, native semantics, primary-domain mapping, cross-domain edges and admission rules. No new top-level domain set.

**Stage B — Source feasibility:** verify provider access, license, schema, cadence, historical depth and retrieval for each indicator. A source named in the catalogue is not yet an active adapter.

**Stage C — Shadow ingestion:** ingest available Atlas observations alongside current WorldSpect without replacing the current production reading. Preserve raw values and derive normalized values through versioned transforms.

**Stage D — Aggregation repair:** expose all layer profiles; implement missing-preserving arithmetic; correct weighted aggregation in a new formula version; test edge cases, partial coverage, duplicate sources, contradictory sources and stale data.

**Stage E — Read-back and longitudinal check:** verify persistence by reading back exact observation IDs, timestamps, source references and formula version. Compare new and prior outputs without rewriting history.

**Stage F — Human-experience bridge:** define and review PRM; use a licensed, admitted dataset (DynAMoS is a candidate for audiovisual response) or an approved participant study. Do not claim participant-level validation until raw data are imported and analyzed.

**Stage G — Incremental predictive test:** compare:
- Model A: stimulus/person/session baseline without Atlas context;
- Model B: Model A plus WorldSpect context;
- Model C: Model B plus verified individual exposure.

Evaluate on held-out participants and stimuli, with leakage controls. The Atlas/WorldSpect addition earns retention only if it improves out-of-sample prediction or explanatory discrimination without worsening calibration, subgroup performance or missingness bias.

## 9. Falsification and repair criteria

The integration must be revised or narrowed if:

- native-unit and polarity transforms cannot be reproduced;
- source coverage is too sparse or temporally incompatible for the intended inference;
- results are driven by a single proxy layer or duplicated source;
- Model B does not outperform Model A on held-out data;
- Model C does not add value beyond contextual co-occurrence;
- human response predictions do not replicate across participants/stimuli;
- a supposed relationship disappears under source, geography, time-window or missingness controls.

Failure of one indicator does not invalidate all 17; remove or narrow that indicator and retain the rest if their evidence survives.

## 10. What changes and what does not

**Changes:** Atlas becomes a structured source/indicator layer feeding the existing WorldSpect domains; the exposure bridge and PRM become explicit integration requirements; aggregation and normalization defects are assigned concrete repairs.

**Does not change:** no new competing World Vector; no replacement of WorldSpect; no change to canonical MIHM or any `Φ` definition; no claim that geopolitical, economic or narrative signals measure an individual's mind; no automatic promotion of proposed Atlas thresholds to calibrated thresholds; no historical rewrite.

**Current evidence boundary:** this document is an integration design based on repository inspection and the supplied Atlas catalogue. It does not assert that Atlas adapters have been implemented, external raw datasets downloaded, PRM operationalized, new formulas executed, or empirical validation completed.
