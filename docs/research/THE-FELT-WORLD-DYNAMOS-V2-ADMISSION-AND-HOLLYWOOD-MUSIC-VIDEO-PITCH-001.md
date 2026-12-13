# THE FELT WORLD — DynAMoS v2.0.1 Admission and Hollywood Music-Video Collaboration Pathway 001

**Date:** 2026-12-13  
**Repository:** `Aptymok/system-friction`  
**Branch:** `main`  
**Related record:** `docs/research/THE-FELT-WORLD-EVIDENCE-APPLICATION-001.md`  
**Status:** `DATASET_ACCESS_VERIFIED / LOCAL_BYTES_NOT_AVAILABLE / ANALYSIS_NOT_EXECUTED / OUTREACH_PATH_IDENTIFIED`

## 1. What changed

The earlier evidence audit stated that DynAMoS raw data were not present in the repository and that dataset feasibility remained open. A follow-up verification found that the dataset team announced open access to DynAMoS v2.0 on 2026-12-11. The concept DOI resolves to the latest version, v2.0.1.

This changes the status from “access pathway unknown” to “public download pathway verified”. It does **not** change the status to “data imported” or “analysis executed”: the browser workflow initiated a direct download, but did not expose the ZIP bytes to the working session. No local file, checksum recomputation, CSV inspection, or participant-level analysis is claimed.

## 2. DynAMoS exact release and integrity metadata

| Field | Verified value |
|---|---|
| Dataset | DynAMoS: The Dynamic Affective Movie Clip Database for Subjectivity Analysis |
| Latest version | v2.0.1 |
| Publication date | 2026-12-11 |
| Latest record | https://zenodo.org/records/25099276 |
| DOI | https://doi.org/10.5281/zenodo.25099276 |
| Concept DOI | https://doi.org/10.5281/zenodo.24508893 |
| Access | Open |
| Intended use | Research and educational use, non-commercial |
| Dataset sample description | 108 adults; 22 clips; 2,213 rated viewings |
| Main data file | `DynAMoS_v2.0_data.zip` |
| ZIP size | 4,609,618 bytes |
| MD5 as displayed by Zenodo | `da3bda01329f7d8450cffccfb64f51c8` |
| Documentation | `DynAMoS_v2.0_documentation.pdf`, 115,143 bytes |
| License file | `LICENSE.txt`, 2,518 bytes |

**Direct data URL:** https://zenodo.org/records/25099276/files/DynAMoS_v2.0_data.zip?download=1

**Direct documentation URL:** https://zenodo.org/records/25099276/files/DynAMoS_v2.0_documentation.pdf?download=1

**Direct license URL:** https://zenodo.org/records/25099276/files/LICENSE.txt?download=1

### License boundaries

The record and website describe a custom DynAMoS Data License. The dataset is available for research and educational use, with these conditions:
- no attempt to identify participants;
- no commercial use;
- no redistribution of the data files;
- cite DynAMoS in work using the dataset.

The record page presented no login, form, or click-through acceptance step during verification. This is not a legal interpretation of the license; the complete `LICENSE.txt` must be reviewed locally before analysis or publication. Do not put the data ZIP into the public SFI repository, a public artifact, or a public report.

### ZIP contents previewed on the record

The record preview showed:
- `Demographics/demographics.csv`
- `Ratings/holistic_by_item.csv`
- `Ratings/holistic_by_scale.csv`
- `Ratings/valence_by_second.csv`
- `Valence_Summary/Stimuli_Descriptors.docx`
- `Valence_Summary/Valence_by_Sex.docx`
- additional derived feature files (full list not captured in the browser preview).

The ZIP itself was not made available as a local file in this execution. Therefore, these are record-page metadata and preview observations, not an independently verified local inventory.

## 3. Dataset decision for THE FELT WORLD

**Decision: DynAMoS v2.0.1 is the first dataset to admit for a non-commercial, audiovisual-response feasibility analysis**, subject to the admission gate below.

Why it is the strongest first candidate:
- its stimuli are moving-image film clips rather than static images or general daily-life prompts;
- it includes continuous, second-by-second valence reports and post-clip PANAS-SF ratings;
- it preserves participant-level response distributions;
- it includes clip descriptors and derived measures of intensity, complexity, synchrony, and inter-rater reliability.

This makes it useful for testing the proposed measurement architecture for audiovisual response. It does **not** establish that a music video will produce the same response profile as the film clips, and it does not validate SFI's proposed response instrument.

### First analysis questions after local admission

1. What are the actual row counts, participant counts, clip counts, and participant-by-clip coverage in the downloaded release?
2. What is the missingness pattern at participant, clip, and second-level grain?
3. How do continuous valence trajectories vary within and between participants?
4. Where do participants converge, diverge, or show ambiguity during the same clip?
5. How do familiarity and comprehension relate to response variability, without assuming causality?
6. How do the published derived features compare with independently recomputed values from the raw release?

### Admission sequence

1. Download the ZIP, documentation, and license from the exact Zenodo version above.
2. Record retrieval date, original URL, byte size, and SHA-256 locally. Compare the computed MD5 with the Zenodo-provided MD5; do not treat the displayed checksum as independently recomputed.
3. Read the complete license and documentation.
4. Inventory every file and schema; count actual participants, viewings, rows, clips, and time points.
5. Validate participant/session/clip keys, duplicates, time alignment, missingness, ranges, and exclusions.
6. Reproduce one published descriptive table or feature from the supplied analysis materials before adding new hypotheses.
7. Produce a private, non-identifying data-quality and variable-mapping report. Persist only permitted metadata and derived outputs, not the restricted raw data, unless SFI has an explicitly authorized private storage location and retention policy.

**Gate:** Until these steps are completed, dataset analysis remains `BLOCKED_BY_LOCAL_DATA_AVAILABILITY`. No empirical RETURN is available.

## 4. Hollywood music-video proposal: institutional landscape

The phrase “University of Hollywood” does not identify a unique institution. The most directly relevant verified institutions in Hollywood/Los Angeles are:

| Institution | Verified relevant pathway | Fit for an external project proposal | Constraint |
|---|---|---|---|
| The Los Angeles Film School (Hollywood) | Its catalog lists DFM 465 Capstone 2, a music-video production course in which students develop the song's mood/theme into visual narrative, plan and shoot, then edit a synchronized music video. | **Best first contact** for a project that could serve as a real-world student capstone collaboration. | Public pages do not confirm that an external artist can submit a project directly to the class or that a student team is available. Ask Industry Outreach to route it to the Film/Digital Filmmaking program leadership. |
| USC School of Cinematic Arts — Media Arts + Practice | Spring 2027 course IML-427, “DIY Music Videos: From Critique to Creation”; Tuesdays 3:00–5:50 p.m.; open to USC students of all years and majors. | Strong academic fit for experimental, concept-led music video and audiovisual research. | Enrollment is for USC students; this is not an external submission call. Approach as a guest project/case-study or student collaboration only if faculty approve. |
| CalArts — School of Film/Video | FSFV645 “Making Music Videos” develops collaborative projects across music, dance, film/video, and experimental animation; emphasizes treatment, animatics, references, moodboards, visual music, rhythm, and editing. | Strongest interdisciplinary artistic fit for experimental music video. | The catalog says it is typically offered in fall and open to specified BFA year groups. No external project intake is confirmed. |
| AFI Conservatory | Its programs are graduate-level and emphasize narrative filmmaking and individual visual storytelling. | Less direct for a music-video production proposal; better as a later professional development/networking route if the project is reframed as a narrative visual sample. | AFI's published admissions process is not a music-video project submission channel. |

### Primary verified institutional links

- The Los Angeles Film School Industry Outreach / project partnership contact: https://www.lafilm.edu/contact/
- The Los Angeles Film School Film Production: https://www.lafilm.edu/programs/film/film-production/
- The Los Angeles Film School course catalog (DFM 465): https://catalog.lafilm.edu/008-course-descriptions/
- USC DIY Music Videos announcement: https://cinema.usc.edu/announcements/announcement.cfm?id=73601
- USC Media Arts + Practice: https://map.usc.edu/
- CalArts FSFV645 course: https://catalog.calarts.edu/courses/FSFV645
- AFI admissions requirements: https://conservatory.afi.com/admissions-requirements/

## 5. Recommended route for KXTXR — LUGAR LUNAR

**Recommendation: approach The Los Angeles Film School first through its Industry Outreach project channel**, not through general admissions and not by asking the school to “accept” a finished video.

The ask should be a narrowly defined educational production collaboration:
- invite the school to assess whether LUGAR LUNAR could be considered as a real-world brief for an eligible music-video/capstone team;
- ask for routing to the Film Production / Digital Filmmaking program director or the coordinator responsible for DFM 465;
- offer the project as a fully rights-cleared music-video brief with a defined creative lead, production scope, available assets, and deliverables;
- allow the faculty/student team to retain meaningful authorship and make production decisions;
- agree in writing on credits, ownership, permitted use of student work, music/master rights, releases, AI-generated material disclosure, festival/publication rights, and whether the school can show the finished work;
- do not imply that the school is financing, endorsing, distributing, or formally partnering until it confirms that in writing.

### Why LUGAR LUNAR can be academically legible

The project can be framed as more than “a band needs a music video.” It has a defined audiovisual problem:
- a damaged planetary environment;
- a central human character moving through ruins;
- an AI-associated female figure appearing across multiple regions of Earth as a distributed presence;
- sky-projected fragments, quotations, metadata, and traces of interaction that make the world feel connected rather than a collection of disconnected visual effects;
- a visual structure governed by the music's timing, rhythm, transitions, and emotional progression.

The academic proposition is to explore how a music video can operate as a narrative environment, with visual music, worldbuilding, moving-image language, and carefully controlled interaction cues. That language aligns with the course descriptions at USC and CalArts and with the practical music-video workflow in L.A. Film School's DFM 465.

### What the first approach should contain

A concise initial packet, not a huge production bible:
1. **One-page project brief:** title, artist, track duration, logline, director/creative lead, current stage, and exact collaboration request.
2. **60–90 second visual proof:** strongest existing footage or animatic, not a long reel.
3. **One-page visual treatment:** world, character, visual grammar, camera/live-action vs. AI-assisted material, edit rhythm, and intended emotional arc.
4. **Production readiness sheet:** what is already created, what remains to shoot/generate, crew roles sought, locations, schedule assumptions, and safety/permit considerations.
5. **Rights and AI disclosure sheet:** ownership/permission for the master recording and composition, image/likeness/location releases, source provenance, and which shots or assets use AI tools.

Do not send the entire research framework, all 21/18 image references, or every technical file in the first contact. The initial objective is to earn a faculty/program conversation. The full research dossier is supporting material only if they ask for it.

## 6. Proposed first-contact message structure

**Subject:** External music-video collaboration inquiry — KXTXR / LUGAR LUNAR

**Opening:** Identify yourself as the independent artist/project lead and state that you are seeking the correct academic contact for a possible student production collaboration.

**Project:** Describe LUGAR LUNAR in two sentences as a narrative music video with a post-collapse Earth, a human protagonist, and a distributed AI-associated figure appearing across the planet.

**Institutional fit:** Mention DFM 465 Capstone 2 only as the reason for contacting the school; do not imply the project has been accepted into the course.

**Specific request:** Ask whether Industry Outreach can route the one-page brief and short visual proof to the Film/Digital Filmmaking program director or the faculty member responsible for music-video capstone projects, and whether external artist briefs can be considered.

**Close:** Offer the compact packet and request the appropriate submission process. Do not attach large files until requested; link to a stable, rights-cleared viewing copy.

## 7. Decision

- **DynAMoS:** dataset release and license pathway verified; exact public file metadata verified; local bytes unavailable to this session; no raw-data analysis executed.
- **THE FELT WORLD:** dataset selected as first candidate for audiovisual-response feasibility, conditional on local acquisition and admission checks.
- **Hollywood proposal:** The Los Angeles Film School is the recommended first contact because DFM 465 is explicitly a music-video capstone and the institution publishes an Industry Outreach project channel. USC and CalArts are strong secondary academic fits, but their relevant classes are for enrolled students.
- **No outreach has been sent. No university has been contacted. No partnership, acceptance, student crew, funding, or production resource is confirmed.**
- **No canonical SFI instrument or production runtime was changed. No participant data were imported. No empirical RETURN was generated.**

## 8. Source register

- DynAMoS database and access notice: https://dynamos.gitlab-pages.partners.org/dynamos/index.html
- DynAMoS analysis reports and dataset version notes: https://dynamos.gitlab-pages.partners.org/dynamos/analyses/index.html
- DynAMoS v2.0.1 record: https://zenodo.org/records/25099276
- DynAMoS inter-rater reliability report: https://dynamos.gitlab-pages.partners.org/dynamos/analyses/reports/16_reliability.html
- L.A. Film School DFM 465 catalog: https://catalog.lafilm.edu/008-course-descriptions/
- L.A. Film School contact / Industry Outreach: https://www.lafilm.edu/contact/
- USC IML-427 announcement: https://cinema.usc.edu/announcements/announcement.cfm?id=73601
- CalArts FSFV645: https://catalog.calarts.edu/courses/FSFV645
- AFI admissions requirements: https://conservatory.afi.com/admissions-requirements/
