# Explicit documentary families — improvements 8 and 9

## Initial state and read-only evidence

At base `fae9079cda1c9d9cf94c219b3bbb074fe01049c2`, the shared archive had 203 documents, 203 distinct source URLs and 203 distinct content hashes. Counting families by exact URL found no multi-version family. The workbench also rejected comparison across different URLs.

A read-only review of all document identity metadata and selected archived headers found two complete PDFs of the same Hidalgo instrument. Both archived headers identify the Instituto de Estudios Legislativos, Decreto No. 45 and initial publication on 31 December 1987. Their catalog titles and jurisdiction MX-HID agree. The archived headers declare different update dates; this is documentary evidence, not a finding of legal validity or legal reform.

| Attribute | Earlier archived text | Later archived text |
|---|---|---|
| Document ID at inspection | e264fd52-5559-5506-9520-7dd5b47f06ef | 4a97e432-f897-5f86-890c-3221e418888a |
| Declared update | 2022-04-12 | 2026-07-08 |
| Pages | 33 | 37 |
| Extracted characters | 98,241 | 110,895 |
| Review status | no_revisado | no_revisado |
| Original storage object found | yes | yes |
| Flagged pages | none | none |

Shared title: Ley de los Trabajadores al Servicio de los Gobiernos Estatal y Municipales, así como de los Organismos Descentralizados del Estado de Hidalgo.

Earlier URL: https://transparenciadocs.hidalgo.gob.mx/dependencias/salud/articulo69/fracc1/2do-t-22-fraccion01/15-LTSGEMOD.pdf

Earlier content and source-content hash: `2f2ba9e37df1eebac0dceda4f782342fb01a45df615baa29b556285e99a081b0`

Earlier storage path: `legal-raw/originals/2f/2f2ba9e37df1eebac0dceda4f782342fb01a45df615baa29b556285e99a081b0.pdf`

Later URL: https://www.aseh.gob.mx/consulta/leyes/33

Later content and source-content hash: `ee8ec59c112b942ebf1673ef4847529b29c629cc78e021d7785de888a864ad2e`

Later storage path: `legal-raw/originals/ee/ee8ec59c112b942ebf1673ef4847529b29c629cc78e021d7785de888a864ad2e.pdf`

The storage check verified matching entries in the existing private bucket. It did not download new sources or re-hash the PDFs during this investigation.

Counterexample: the two catalog records titled “Decreto de reforma LFT · | DOF 01-05-2026 | Word |”, at `LFT_ref52_01may26.pdf` and `LFT_ref53_01may26.pdf`, have distinct instrument headings. Equal titles must not produce an automatic family.

## Prepared change

- Add private-to-backend registries `legal_document_families` and `legal_document_family_sources`, with RLS enabled and no anon/authenticated access. The application service role can read the registry but cannot mutate it.
- Stable Hidalgo key: `mx-hid-trabajadores-servicio-decreto-45-1987`. Membership is an explicit URL association with retained anchor document/hash evidence.
- Resolve existing document IDs by exact official URL, title, jurisdiction, original publication, expected byte hash, PDF/path metadata and archived issuer/decree/publication text. No deployment-specific UUID is embedded in the migration.
- If either known URL is present but the two exact identity anchors cannot be validated, roll back the whole migration. An empty development archive receives the schema without a fabricated family.
- Future originals from an associated URL inherit the documentary family. They retain their own hashes, dates, originals and review status.
- One catalog `family_key` controls the family count, version list and comparison eligibility. Unassociated documents use the existing exact-URL fallback.
- The reader displays grouping basis, official source for each original and declared update dates. The comparison remains literal and retains its limitations notice.
- The current backup inventory includes all `legal_*` tables. The new isolated contract runs the unchanged `aurora_backup_begin` under `service_role` with the actual family tables and verifies both tables' rows, anchor hashes and schema in its snapshot, with zero coverage errors. No cron or restoration code is changed.

No archive documents/sources, original URLs, hashes, full text, storage objects or review statuses are updated or deleted. No external download is part of the migration.

## Migration provenance

The filename was generated, not invented, by Supabase CLI **2.89.1** after `npm ci`, version/help checks and:

```text
npx --no-install supabase migration new aurora_explicit_document_families
Created new migration at supabase/migrations/20261229034012_aurora_explicit_document_families.sql
```

[Actions run 52442690834](https://github.com/vivercan/aria27/actions/runs/52442690834), job `162229406973`. The temporary filename-generation workflow is removed from the final change. It had read-only repository permissions and no database credentials.

## Verification and status

Prepared verification:
- `node scripts/aurora/test-legal-families-database.mjs`: execute actual additive migration in isolated PGlite; test evidence guards/rollback, explicit different-URL families, future originals, equal-title different instruments, URL fallback, immutable source/document metadata and review, private registry permissions, RLS and invoker view. Identity fixtures are clearly marked as metadata fixtures, not PDFs.
- `tests/aurora-legal-private-api.test.ts`: authenticated listing/comparison use the same key, literal diff reconstruction, different-instrument rejection, viewer read access and unauthenticated denial, with existing tenant-private review/favorite tests retained.
- `smoke-legal-50.py` now prioritizes the explicit Hidalgo family, independently of the bounded general catalog sample. It re-hashes both existing originals before/after comparison, checks unchanged identity/review metadata and literal block hashes, checks anonymous denial, and reports bounded hashes/counts of changed fragments without storing document text or interpreting legal consequences. Local mocked contracts cover selection, missing versions, distinct instruments, mutation detection and anonymous denial.
- `tests/e2e/aurora-legal-family.spec.ts` adds the real QA browser journey under the existing desktop/mobile/tablet simulated projects. It opens the published Hidalgo catalog family, verifies both official source links, compares the rendered added/removed text against the real API response, navigates a second block, verifies unchanged document metadata, attaches summarized hashes/counts and screenshots, and runs the common browser/API-error checks. It is explicitly skipped in fixture mode because that dataset has no real pair; no official material is fabricated.
- Existing lint, typecheck, unit tests, database contracts, build and desktop/mobile/tablet fixture journeys run in PR CI.

Status: code prepared. The initial implementation passed [CI 52443265477](https://github.com/vivercan/aria27/actions/runs/52443265477), including the family database contract and desktop/mobile/tablet journeys. The expanded acceptance-runner and explicit backup coverage checks passed their CI steps in run 52444283380. The first combined run 52445131071 also passed after the QA-only browser spec was added. A follow-up run 52445392431 passed lint, TypeScript, all unit/database/runner contracts, but its build failed in the unchanged Next Google Fonts resolver for Plus Jakarta Sans; UI did not run in that attempt. The final integrated run includes main 66a2c246a3168f708f23865507994525cb24df3f, preserves PR190/191/OCR files, and tests coexistence of the family and OCR schemas without activating the OCR worker. Database migration not applied by this task. Code not published by this task. Real authenticated production comparison and physical-device verification remain pending.

## Exact continuation after CI and review

1. Apply only the new additive migration through the approved deployment process.
2. Confirm the two real document IDs resolve to the same `family_key`, each `family_count=2`, and the original source/document metadata snapshot is unchanged.
3. Publish the reviewed application commit.
4. In an authorized Aurora session, open either Hidalgo document, inspect both source links and use **Versiones → Comparar con esta versión**. Check changed literal fragments, page/fragment navigation, hashes and access denial when unauthenticated.
5. Capture production evidence and update the master control. Do not label improvements 8/9 complete merely because PR CI passed.
