# Project history

This log tracks maintenance, verification and release status. It contains no credentials or private reading content.

## 2026-12-31 (Singapore time) — Authentication service recovery

- Goal: restore the existing GitHub OAuth sign-in to the literature workbench.
- Entry point: https://qliugithub.github.io/plant-epigenomics-weekly-digest/?lang=zh&view=import
- Diagnosis: the existing cloud authentication/database service was inactive. Its management status was `INACTIVE`.
- Action: resumed the same project using its managed restore operation, then waited for `COMING_UP` to change to `ACTIVE_HEALTHY`. No schema migration, credential rotation, role/policy change, or subscription upgrade was performed.
- Verification: read-only database health checks passed; the existing access-control policies remained enabled. Real Windows Chrome OAuth sign-in returned to the application, showed the sign-out control, and restored the authorized reading navigation. No user data was modified as part of the repair.
- Release: service restored in place, no application code change or new deployment required.
- Follow-up: monitor service availability and report any repeat pause. The free service may pause again if inactive; see https://supabase.com/docs/guides/platform/free-project-pausing.

## 2026-12-31 — Daily gene evidence maintenance, initial backfill

- Added 22 source-backed bilingual evidence rows to two existing papers: [CaDML2](https://doi.org/10.1111/pce.71044) (+7) and [SlHDA6](https://doi.org/10.1016/j.plaphy.2026.111974) (+15), verified against publisher and PubMed abstracts. Locus IDs are intentionally blank where the sources did not establish exact identifiers. Measured transcript changes are distinct from intervention phenotypes.
- Inputs/outputs: `data/papers.json`, `data/revisions.json`; immutable prior snapshots and issue references retained. Both papers receive revision 2, total 97 findings across 15 of 74 papers (73 directory keys). All 94 revision hashes independently checked against the existing sorted JSON SHA-256 method.
- Daily maintenance: prioritize source-backed gaps and new evidence; no synthetic data or paid API calls. The repository's existing publish workflow will build and regression-test before deployment. Deployment verification pending.

- Deployment verified: [run 52892797459](https://github.com/qliugithub/plant-epigenomics-weekly-digest/actions/runs/52892797459) completed successfully, including build (74 bilingual papers, 20 pinned issues), all regression checks (private gene directory, ID and expression search), and Pages deploy. Source commit `605fea2beb2cbd5b4030e9e1723e3260a527e19c`.

## 2026-12-31 — Cross-species literature integration

- Extended daily curation to verify the source species and gene ID, then use public pepper reference-mapping records to identify Zunla-1 v3.0 candidates. Keep current full-isoform and historical comparison cohorts distinct, preserve tied/ranked candidate alternatives, and label reciprocal and syntenic evidence separately. Link to original atlas gene pages rather than treating sequence similarity as proof of functional conservation.
- Initial verification: queried six exact tomato gene IDs in the public [Pepper Gene ID Converter](https://qliugithub.github.io/pepper-id-conversion/) and checked the separate current and historical comparison evidence. Atlas expression was assessed read-only; unpublished values are not included in this repository. No website source, authentication, or scientific data changes were made. Future directory additions use public mapping and published evidence only unless private-data storage is explicitly authorized.

## 2026-12-31 — Owner-only atlas mapping columns

- Added two bilingual columns to the authenticated gene directory: PepperENCODE homolog candidates and original atlas multi-omics links. Candidate records distinguish current full-isoform and historical v126 evidence, preserve multiple/tied candidates, show identity and reciprocal query/target coverage, rank and synteny where retained. Exact species and original query IDs are checked; ambiguous sources are marked rather than guessed. Original paper gene IDs, literature evidence, existing views and pinned archive revisions are unchanged.
- The mapping overlay is stored under a separate `digest_sections` record on the existing owner-only database, and is read using the existing authorized private query. No schema, permission, credentials or raw scientific measurements are changed; no unpublished omics values are in the repo or overlay. Initial batch: 10 source entries (7 mapped, 3 unresolved assembly ambiguities) with 12 distinct ZLC candidates, using the verified public source https://qliugithub.github.io/pepper-id-conversion/ . Existing direct ZLC IDs link to the atlas without a homology claim.
- Files: `dist/app.js`, `tests/test_ui.cjs`, this history. Added regression assertions for both languages, exact species and ID, linked candidate search, signed-out isolation and direct atlas links. CI build and deployment pending.

- First deployment [52895727548](https://github.com/qliugithub/plant-epigenomics-weekly-digest/actions/runs/52895727548) passed all checks and deployed. Live Windows Chrome verified logged-in RIN candidate search (five historical candidates, linked source and distinct target links). Follow-up: use the atlas's existing English-only link format regardless of digest language, without changing any atlas setting.

- Final English-link adjustment `23a6c9652266ec4623736a793b86e5eea6246de3` deployed in [run 52895931936](https://github.com/qliugithub/plant-epigenomics-weekly-digest/actions/runs/52895931936); regression and deploy success. Daily maintenance now appends real verified public mappings to the owner-only overlay, with no extra paid resources or unpublished measurements copied.

## 2027-01-01 — Daily gene evidence backfill

- Added 9 bilingual evidence rows to two existing papers: [RIN–SlJMJ6](https://doi.org/10.1111/nph.71672) (5 rows, all 5 exact tomato locus accessions verified against the publisher data-availability statement) and [CaCCS enhancer](https://doi.org/10.1093/plcell/koag364) (4 rows, pepper source accessions not established from accessible abstract; left blank). Abstract-based functional evidence only; no figure or full-text validation claimed. No new weekly issue or paper added.
- Inputs/outputs: `data/papers.json`, `data/revisions.json`, this log. Kept all previous revisions and issue references unchanged; 96 revision hashes verified using canonical sorted JSON SHA-256, 106 findings across 17 of 74 papers. No unpublished atlas measurements, private notes, credentials, or workflow/config changes. Publish validation pending.

- Deployment verified: [run 53112811728](https://github.com/qliugithub/plant-epigenomics-weekly-digest/actions/runs/53112811728), source commit `daca164fa1d09a3e66523dca1634b1700b987645`, archive build, regression suite and Pages deploy passed.
- Owner-only atlas mapping: added four verified tomato source IDs (SlJMJ6, DXS1, PSY1, ZISO) using exact publicly indexed SL4.0/ITAG4.1 records, current full-isoform and historical top-five ranks separately. Verified source IDs and shard CRC/length, conditional JSONB update and exact read-back; total 14 source entries, all original entries retained. No schema or access policy change; no unpublished values transferred. RIN mapping reused without duplication. Existing project management status ACTIVE_HEALTHY.


## 2027-01-02 — Full-text gene evidence backfill

- Added 17 bilingual evidence rows to two existing papers: [VSF-1 and TBG6 fruit firmness](https://doi.org/10.1093/hr/uhag181) (7 rows) and [SlGLK2 plastid and nutrient traits](https://doi.org/10.1007/s00299-026-04024-z) (10 rows). Checked the full article results, figure captions, explicit locus accession table and PlantTFDB annotation for VSF-1. LOB1 locus not independently confirmed in the original paper or authoritative gene-index entry during this pass, so left blank. Separated direct genetic phenotypes from expression changes in other genetic backgrounds; retained VSF-1 overexpression water-loss tradeoff and PMEU1 reporter null result. For SlGLK2, the source uses ITAG4.0; the cross-species index is ITAG4.1, with exact matching base gene IDs and no implied isoform or functional equivalence.
- Inputs/outputs: `data/papers.json`, `data/revisions.json`, this history. Two new revision-2 snapshots, all 108 canonical SHA-256 digests verified against sorted JSON encoding; 136 evidence rows across 23 of 78 papers. Earlier snapshots, existing issues, dates, and other papers unchanged. No private data or code/config changes; existing Pages workflow to validate and publish.

- Deployment verified: [run 53275379603](https://github.com/qliugithub/plant-epigenomics-weekly-digest/actions/runs/53275379603), source commit `df4a713b7b6908a4924ead092c1e0ca34b23bb1b`; archive build and regression suite, artifact upload, and Pages deployment all succeeded.
- Owner-only atlas mapping: 11 new exact tomato gene IDs matched against the current full-isoform and historical v126 records in the public converter; retained all historical ranks 1–5 including ties, original query and target coverage, reciprocal/directional status and recorded synteny. The current index does not assess tomato synteny. Source lookup and gzip CRC/length validated for 33 shards, and conditional JSONB update/read-back verified 25 entries with all original 14 unchanged. No unpublished omics values, private annotation, permission, schema, or authentication changes. Supabase project ACTIVE_HEALTHY.
