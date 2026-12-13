> **Follow-up status (2026-12-13):** DynAMoS v2.0.1 public access and license metadata were subsequently verified; the dataset was selected as the first audiovisual-response candidate. The browser could not expose local file bytes, so the raw data are still not imported and no participant-level reanalysis has been executed. See [THE FELT WORLD — DynAMoS v2.0.1 Admission and Hollywood Music-Video Collaboration Pathway 001](THE-FELT-WORLD-DYNAMOS-V2-ADMISSION-AND-HOLLYWOOD-MUSIC-VIDEO-PITCH-001.md) for the follow-up evidence and institutional pathway.

# THE FELT WORLD — Evidence Application and Instrument Compatibility Audit 001

**Date:** 2026-12-13  
**Repository baseline:** `Aptymok/system-friction`  
**Branch:** `main`  
**Baseline commit:** `5236938861a126ac1da842086bc6af1393fc9e56`  
**Status:** `EVIDENCE_REVIEWED / RAW_EXTERNAL_DATA_NOT_PRESENT / EMPIRICAL_APPLICATION_BLOCKED`  
**Purpose:** apply independently published human-experience evidence to the proposed THE FELT WORLD research instrument without changing canonical SFI methods or representing external studies as SFI observations.

## 1. Executive determination

The repository already contains substantial instrument infrastructure for World Vector, MIHM, Method Lab, and acoustic analysis. It does **not** currently contain the raw human-experience datasets identified in the preceding literature review (openESM, DynAMoS, I DARE, Emo-FilM, DAPPER), nor a verified import/analysis run of those datasets. The current repository data inventory includes SFI/MIHM evidence and static SFI datasets, but no raw CSV/TSV/Parquet or equivalent files for those external human-affect datasets.

Therefore:
- Published sample sizes and study statistics below are **external literature evidence**, not observations collected by SFI.
- They can support construct selection, feasibility, comparator design, and measurement planning.
- They cannot be used to calculate SFI participant-level metrics, validate THE FELT WORLD, or establish causal/predictive performance.
- No raw-data statistical reanalysis is claimed in this record.

## 2. Repository inspection and reuse findings

The repository was inspected on `main` at baseline commit `5236938861a126ac1da842086bc6af1393fc9e56`.

### Existing components relevant to this research

| Existing component | Observed role in repository | Permitted use in THE FELT WORLD | Boundary |
|---|---|---|---|
| World Vector | External context domains, sources, temporal range, confidence, direction, intensity and relationships. | Record contextual conditions surrounding a stimulus/session (cultural, social, technological, institutional, environmental). | Context is not causality and does not measure a participant's felt experience. |
| MIHM | Meta-methodological framework for bounded system state and system dynamics; typed instrument contracts and method-scoped Phi family. | Describe the bounded experimental system and its measured interactions/constraints when the study design warrants it. | MIHM's canonical Phi values are not interchangeable and are not emotion scores. |
| FAD structural contrast | `FAD:structural_contrast_v1` computes normalized changes between sequential RMS energy segments. | Candidate low-level acoustic descriptor for temporal energy contrast in audio. | The implementation explicitly disclaims global FAD, audience affinity, and cultural outcome; formula is not empirically calibrated. |
| MIHM acoustic runtime | Extracts a bounded acoustic feature vector from audio and can persist a derived evidence trace when source identity and service conditions pass. | Signal-side characterization of an audio stimulus. | It does not observe a listener's emotion, perception, memory, or consciousness. |
| Method Lab | Existing experiment contracts, preregistration export, research objects and evidence-resolution/persistence paths. | Preferred governed path for future protocol registration and authorized study execution. | Repository documents do not prove a study has been run or admitted to the canonical Research Hub. |

### Canonical rules that constrain integration

1. MIHM is the meta-methodological framework; it does not replace the specific instrument.
2. `Φ_H`, `Φ_S`, `Φ_F`, `Φ_W`, and `Φ_SFI` have distinct observed objects and method-specific meanings. They must not be averaged, substituted, or interpreted as a common emotion scale.
3. `Φ_W` is currently a typed alias of WSI for world context, not a human response metric.
4. Missing inputs must remain missing; they must not be silently converted into observed zero.
5. FAD structural contrast is a narrow acoustic feature and must not be renamed or presented as affective response.
6. A document or repository commit is not a Method Lab execution, persisted research object, scientific validation, or empirical RETURN.

## 3. External evidence register

The following values were checked against the published source pages on 2026-12-13. Counts refer to the study/database as described by each source; they are not pooled into one sample.

| Source | Published evidence | Research value for THE FELT WORLD | Important limitation |
|---|---|---|---|
| openESM (2026) | 60 experience-sampling datasets; 16,354 individuals and >740,000 observations in the abstract. The article's dataset overview separately reports 16,259 participants. A within-person positive/negative affect correlation across 39 datasets is (r=-0.49), 95% CI ([-0.54,-0.42]). | Large-scale longitudinal evidence; supports repeated within-person measurement and heterogeneity-aware analysis rather than treating each person as one static score. | The article itself reports two participant totals (16,354 vs 16,259) in different sections. Preserve this discrepancy. The pooled correlation is a within-person association, not a causal effect and not a universal emotional law. |
| DynAMoS publication (2024) | 83 participants; 22 affective movie clips; mean 76.7 raters per video; individual continuous valence ratings and holistic positive/negative affect. | Directly relevant to dynamic audiovisual response, temporal variation, ambiguity, and preserving individual rating distributions rather than only a mean label. | The current database website reports 108 adults and 2,213 rated viewings. This likely reflects a later/current database state; do not merge it with the paper's 83-participant publication sample without version-level documentation. |
| I DARE (2024) | 63 participants; 32 static images; five modalities (EEG, skin conductance, PPG, EMG, eye tracking); 10,080 participant × stimulus × modality dimensions/cells as reported by the authors; sensitivity analysis reports minimum detectable effect (f=0.095) under its stated design assumptions. | Demonstrates a multimodal design for static visual stimuli and provides a concrete precedent for linking self-report/behavioral measures with physiological signals. | 10,080 is not 10,080 independent participants or independent observations. The minimum detectable effect is design-specific and cannot be copied as a THE FELT WORLD power claim. |
| Emo-FilM (2025) | 14 short films; 44 annotators; 30 independent fMRI participants; 50 annotation items; mean inter-rater agreement reported as (r=0.38) in the abstract and (r=0.39) in the final dataset results. | Strong precedent for connecting film annotations, discrete emotions, appraisal, motivation, motor expression, physiology, feeling, and neuroimaging. | Preserve the abstract/results agreement discrepancy. Its authors state the dataset is designed primarily for general emotion processes, not individual-difference research. |
| DAPPER (2021) | 142 participants with ambulatory psychological recordings; 88 with physiological recordings; five days; heart rate, galvanic skin response, and three-axis acceleration; ESM and day reconstruction. | Supports ecological/real-world experience measurement and combining momentary self-report with physiology and reconstructed daily episodes. | Physiological data cover a subset (88/142). Five-day protocol and sample composition limit generalization. |

### Primary source links

- openESM: https://doi.org/10.3758/s13428-026-03112-y
- DynAMoS paper: https://pmc.ncbi.nlm.nih.gov/articles/PMC10812085/
- DynAMoS current database page: https://dynamos.mgb.org/dynamos/index.html
- I DARE: https://doi.org/10.3389/fnhum.2024.1347327
- Emo-FilM: https://doi.org/10.1038/s41597-025-04803-5
- DAPPER: https://doi.org/10.1038/s41597-021-00945-4

## 4. Metric application: what is supported now

### 4.1 Experience sampling and affect dynamics

**Supported design choice:** collect repeated momentary reports and preserve within-person trajectories. openESM's 39-dataset analysis demonstrates that positive and negative affect can covary within a person over time ((r=-0.49), 95% CI ([-0.54,-0.42])); the database's scale also demonstrates that a single study often cannot represent the full variability of lived experience.

**Do not do:** use (-0.49) as a calibration constant, target, threshold, or expected result for THE FELT WORLD. It is a published pooled association from a particular set of datasets.

### 4.2 Dynamic audiovisual response

**Supported design choice:** capture time-aligned continuous response traces during a stimulus, plus post-stimulus holistic reports. Retain participant-level traces and their distributions. DynAMoS is the closest precedent among the reviewed sources for second-by-second valence response to film clips.

**Do not do:** collapse all viewers into one ground-truth emotional label. The dispersion between participants is itself a research object.

### 4.3 Multimodal response

**Supported design choice:** combine subjective report with selected behavioral/physiological channels when the research question requires them. I DARE and Emo-FilM demonstrate multimodal acquisition; DAPPER demonstrates ambulatory self-report and physiology outside the laboratory.

**Do not do:** infer a specific emotion, conscious state, or subjective feeling directly from a physiological signal. Heart rate, skin conductance, EEG, eye movement, and facial EMG are indicators with context-dependent interpretation, not transparent readouts of inner experience.

### 4.4 Inter-rater agreement

Emo-FilM's reported agreement ((r=0.38) in abstract; (r=0.39) in final results) is a warning against assuming consensus is high or uniform. THE FELT WORLD should report agreement and disagreement by item, stimulus, time segment, and participant group. It should retain individual ratings and missingness.

### 4.5 Effect size and sample planning

I DARE's (f=0.095) is specific to its sensitivity analysis and cannot set the sample size for this study. openESM is a database, not a universal sample-size prescription. The required sample size must be calculated after the primary estimand, design, repeated-measures structure, clustering, expected missingness, and practically meaningful effect are specified.

## 5. Proposed measurement map for THE FELT WORLD

This map applies existing SFI capabilities without changing their canonical definitions.

| Measurement layer | Variables / measures | Existing SFI relationship | Evidence class in a future study |
|---|---|---|---|
| Stimulus signal | Duration, sampling rate, channels, loudness, RMS envelope, spectral/temporal descriptors, visual scene and edit timestamps. | Studio audio extraction; FAD structural contrast; media metadata. | OBSERVED from the stimulus file and extraction receipt. |
| World/context | Cultural and linguistic context, setting, prior familiarity, release context, environmental conditions, accessibility conditions. | World Vector external context and provenance. | OBSERVED / DECLARED with source and time bounds. |
| Participant/session | Participant pseudonymous ID, session ID, consent, device, presentation order, exposure, exclusions. | Method Lab experiment contract and governed research objects. | OBSERVED / DECLARED. |
| Subjective response | Continuous valence; arousal/self-activation if justified; discrete emotion selections; intensity; ambiguity/ambivalence; comprehension; narrative interpretation; recall; free-text description. | Requires a study-specific response instrument; not currently established by FAD or MIHM. | OBSERVED self-report, with instrument/version and response time. |
| Behavioral response | Attention/eye tracking, response latency, task performance, choice, recall task. | Method Lab can govern collection; modality-specific acquisition must be supplied. | OBSERVED from device/task, with calibration metadata. |
| Physiological response | Heart rate, EDA/GSR, respiration, EEG, EMG, PPG only where justified. | No claim that the current MIHM acoustic extractor measures these. | OBSERVED sensor data; derived features separately labeled DERIVED. |
| AI interpretation | Model-generated emotion/scene/narrative predictions, confidence and abstention, model/version/prompt. | Existing AI/instrument governance and evidence lineage. | DERIVED or INFERRED, never human OBSERVED feeling. |
| Analysis | Within-person trajectories, between-person variation, agreement, temporal alignment, uncertainty, missingness, subgroup/transport checks. | Existing Method Lab and research assurance pathways. | DERIVED from identified source observations and a versioned analysis. |

## 6. Required primary metrics (proposal; not yet executed)

The following are candidates for a preregistered protocol, not current SFI measurements.

1. **Within-person affect dynamics:** person-centered valence/arousal trajectories; within-person variance; lagged association only when cadence and missingness support it.
2. **Between-person heterogeneity:** variance components / intraclass correlation for response measures; report distributions, not only grand means.
3. **Temporal response:** onset latency, peak response, duration, recovery/return to baseline, and alignment to annotated stimulus events. Define baseline and event windows before inspecting outcomes.
4. **Agreement:** item-level and segment-level inter-rater reliability, with the statistic chosen for the data type and design; preserve disagreement.
5. **Prediction quality:** held-out MAE/RMSE for continuous ratings; proper scoring rules for probabilistic outcomes; calibration and abstention; split by participant and stimulus to avoid leakage.
6. **Generalization:** held-out participants, stimuli, and (where feasible) cultural/language contexts; report failures and subgroup differences.
7. **Data quality:** completeness, duplicate/session checks, timestamp alignment, sensor validity, artifact rate, missingness patterns, and source/version integrity.

No composite “experience score” is authorized by this audit. No emotion or consciousness score should be derived by averaging WVS, MIHM, FAD, physiological channels, and AI outputs.

## 7. Minimum dataset admission gate

Before importing any external dataset into SFI's governed research path, record:

- source URL, DOI, license, access date, data version and checksum;
- permitted purpose, reuse conditions, consent/ethics information and any access restrictions;
- file inventory, schema, units, participant/stimulus/session grain;
- participant and observation counts from the actual downloaded files;
- missingness, duplicates, timestamp validity, exclusions and transformations;
- linkage keys and whether participant-level data are de-identified;
- analysis plan, primary estimand, train/test split, leakage controls and uncertainty method.

The published paper's sample size is metadata, not a substitute for counting records in the exact downloaded release.

## 8. Unresolved discrepancies and blockers

1. **Raw data not present in repository:** no verified openESM, DynAMoS, I DARE, Emo-FilM or DAPPER raw data files were found in the inspected repository tree.
2. **openESM participant count:** abstract reports 16,354; dataset overview reports 16,259. Resolve against the exact release metadata before quoting one as the definitive current count.
3. **DynAMoS sample count:** paper reports 83; current website reports 108 adults and 2,213 rated viewings. Version provenance is required.
4. **Emo-FilM agreement:** abstract reports 0.38; final results report 0.39. Preserve section-level provenance.
5. **FAD scope:** current SFI implementation is a deterministic RMS temporal-contrast submetric; its own receipt labels it formula-only and not empirically calibrated. It is not a full measure of felt affect.
6. **PRM / participant response instrument:** the prior THE FELT WORLD proposal named a Perceptual Response Map, but this audit did not find an existing canonical PRM instrument contract in the inspected paths. It must be specified and reviewed before data collection; it must not be silently treated as an existing SFI capability.
7. **Research authorization and privacy:** participant-level data admission, consent, rights, retention, and access must be approved before persistence or publication.

## 9. Decision and next gate

**Decision:** use the literature to justify the measurement architecture and protocol design; do not claim empirical application to participant data yet.

**Next gate (G2 — dataset feasibility):** select one dataset based on the primary research question, retrieve its exact public release under its license, verify the downloaded files and metadata, and produce a reproducible data-quality and variable-mapping report. A film-response study would make DynAMoS or Emo-FilM plausible candidates; a daily-life/longitudinal study would make openESM or DAPPER more relevant. This is a research-design distinction, not a dataset choice already authorized or executed.

**No canonical MIHM, WVS, or FAD definition changed. No production runtime changed. No participant data were imported. No experiment was executed. No empirical RETURN was generated.**
