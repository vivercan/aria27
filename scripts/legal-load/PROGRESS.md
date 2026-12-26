# AURORA RH · checkpoints de carga legal

## Seguimiento estatal e índices · 2026-12-25T20:48:05.425236-06:00

| Fase | Checkpoint comprobado |
|---|---|
| 1 | Lineamientos CFCRL de 17/02/2021 archivados íntegros; OCR no revisado. |
| 2 | NOM, salarios y horas extra conservados; seis registros de reglas cotejados contra fuente por URL/hash y citas. |
| 3 | Dos compilaciones de Campeche, ley de Colima 2026 e índices de Campeche/Jalisco cargados. Iniciativa CDMX archivada sólo como antecedente. Cuatro URLs 503 registradas. |
| 4 | 64 machotes y siete originales oficiales conservados: 135 archivos actuales, 191 versiones. |
| 5 | Ocho casos de terminación conservados; sin cambio de motor. |
| 6 | 350 hashes, 184 cuerpos, 638 citas, cuatro búsquedas y 51 pruebas API aprobadas; reanudación sin duplicados. |

- 165 documentos (140 PDF, 25 HTML), 14,533 fragmentos, 201 fuentes; 526 autoridades en 32 entidades, 44 códigos NOM.
- Reindexados 30 documentos con originales y textos completos conservados. Cero discrepancias literales.
- Cero fuentes vacías o hashes inválidos en 15,766 registros. Cero revisados por abogado; diez documentos con OCR pendiente de revisión humana.
- 696 pruebas de aplicación y 59 del cargador aprobadas; typecheck/lint pasan, 534 advertencias. CI y 128 exportaciones aprobados.
- Abierto: original reciente BCS, verificación de vigencia estatal, texto burocrático local CDMX, blanco federal CFCRL y revisión jurídica/OCR.
- `technical_checks_passed=true`; `all_acceptance_criteria_met=false`.

[Informe y fuentes](../../docs/AURORA_LEGAL_STATE_FOLLOWUP_20261225.md) · [Evidencia](../../docs/evidence/legal-load/20261225-state-followup/production-verification.json) · [PR 174](https://github.com/vivercan/aria27/pull/174).

## Continuación comprobada · 2026-12-25T02:45:30.343363-06:00

| Fase | Checkpoint |
|---|---|
| 1 | LFTSE incorporada: 248 fragmentos; original y texto conservados. |
| 2 | Captura pública CFCRL y PDF oficial local de Querétaro incorporados. Portada CFCRL existente conservada sin duplicación. |
| 3 | Guanajuato (ficha, consolidación y decreto) más Constitución CDMX. Tres rutas de Tlaxcala fallan con 503 y quedan registradas. |
| 4 | 64 machotes conservados, 7 originales oficiales; 135 archivos actuales y 191 versiones. |
| 5 | Ocho reglas de terminación conservadas y sus citas cotejadas; no se cambió el motor de cálculo. |
| 6 | 343 hashes, 184 cuerpos y 638 citas comprobados; 4 búsquedas correctas. 696 pruebas de app, 50 del cargador, typecheck y lint pasan. |

- 159 documentos (136 PDF, 23 HTML), 13,613 fragmentos, 195 fuentes; 526 autoridades en 32 entidades y 44 códigos NOM con estado documentado.
- Reanudar fases 1–3 conserva los conteos, sin duplicados. Cero URL vacías o hashes inválidos en 14,834 registros. Todo `no_revisado`; nueve documentos con OCR.
- Producción: 31 comprobaciones API generales y nueve de contenido nuevo aprobadas. No prueba de dispositivo físico ni revisión profesional.
- Pendientes: vigencia completa de consolidaciones estatales, texto burocrático local CDMX no identificado con certeza, blanco federal CFCRL y revisión humana.
- `technical_checks_passed=true`; `all_acceptance_criteria_met=false`. Los checkpoints anteriores se conservan como historial.

[Informe del 25/12](../../docs/AURORA_LEGAL_CLOSURE_20261225.md) · [Evidencia](../../docs/evidence/legal-load/20261225-closure/production-verification.json).

## Continuación de contenido · 2026-12-24T13:18:45-06:00

- 152 documentos (131 PDF, 21 HTML), 12,924 fragmentos y 188 fuentes; Hidalgo y Michoacán recientes más lineamientos CFCRL incorporados.
- 28 fichas sustituidas por modelos desarrollados: 56 PDF/Word nuevos; 36 modelos anteriores conservados. Catálogo actual 64 modelos y 6 originales, 190 versiones históricas totales.
- Reanudación: 56/56 retomados, cero nuevas versiones, cero fallos.
- Producción: 336/336 hashes, 184 cuerpos, 637 citas, 44 ámbitos NOM y cuatro búsquedas comprobados; 0 fuentes vacías en 14,130 filas.
- Directorio: 526 autoridades, 32/32 entidades con centro y tribunal. 57 PDF estatales en 31 entidades, incluidas copias históricas.
- Pendientes: consolidaciones estatales recientes (Guanajuato 503), texto burocrático local CDMX, blanco oficial CFCRL y revisión humana. Todos no_revisado.
- PR 172 fusionado; producción READY con commit 5c2588f2. 31/31 pruebas API públicas autenticadas y 9 comprobaciones de interfaz Chrome remota; PDF y Word descargados desde la pantalla.
- CI: 696/696 aplicación, 47/47 cargador, 128/128 exportaciones, typecheck/lint/build pasan. No se prueba dispositivo físico ni revisión jurídica.

[Informe de publicación](../../docs/AURORA_LEGAL_PUBLICATION_20261224.md) · [Evidencia](../../docs/evidence/legal-load/20261224-publication/production-verification.json).

## Continuación verificada · 2026-12-24T10:51:43.820817-06:00

- PLATIICA autorizado expresamente; seis fichas oficiales archivadas y seis estados NOM confirmados. 44 códigos con estado documentado; cero pendientes de estado en el catálogo.
- Migración 20261224163619 aplicada. LFT y Coahuila reindexados; originales conservados y 6 solicitudes inválidas rechazadas sin cambios.
- Documentos: 141 → 149; fragmentos: 12,138 → 12,596; cero discrepancias literales.
- PDFs estatales: 53 → 55; entidades: 29 → 31/32. Tlaxcala corte junio 2026; Hidalgo histórico 2022. Autoridades: 526 en 32 entidades.
- 277/277 objetos, 128 cuerpos, 491 citas, 44 ámbitos NOM y cuatro búsquedas comprobados en producción.
- Reanudación sin duplicar; 44 pruebas del cargador y 684 de aplicación (incluye 108 Aurora) aprobadas; typecheck/lint pasan con 534 advertencias.
- 0 source_url vacíos en 13,740 registros de contenido; 0 revisados por abogado.
- Pendientes: 28 fichas que no son machotes completos, blanco CFCRL, consolidaciones estatales recientes, identificación de texto burocrático local CDMX y conexión del archivo con la interfaz fuera de este alcance.
- technical_checks_passed=true; all_acceptance_criteria_met=false. 58 eventos históricos de error en 43 URLs.

[Reporte actual](../../docs/AURORA_LEGAL_CONTINUATION_20261224.md) · [Evidencia](../../docs/evidence/legal-load/20261224/production-verification.json).

Los checkpoints anteriores se conservan como historial; no describen el estado actual.

## Continuación verificada · 2026-12-22T19:55:01.367783-06:00

- Documentos: 127 → 141; fragmentos: 9,050 → 12,138.
- PDFs estatales: 39 → 53; entidades: 15 → 29/32.
- NOM: 38 con respaldo documental de vigencia y 6 pendientes; 44 ámbitos literales comprobados.
- 269/269 objetos recuperados; 128 cuerpos, 491 citas y 4 búsquedas comprobadas.
- Reanudación sin duplicar IDs; 34 pruebas de cargador y 108 de Aurora aprobadas.
- Pendientes: dos errores de índice, tres entidades sin PDF, seis vigencias NOM, versiones históricas y revisión/redacción jurídica.
- Todo no_revisado; criterios integrales incumplidos.

[Reporte actual](../../docs/AURORA_LEGAL_SUPPLEMENT_20261222.md).


Corte 22/12/2026. Todos los contenidos no_revisado. Checkpoints históricos preservados; los conteos de etapas intermedias no sustituyen el reporte final.

| Fase | Fecha UTC | Estado / detalles |
|---|---|
| 1 | 2026-12-22T02:19:39.246966+00:00 | {"phase":1,"status":"completed_with_logged_gaps","documents_added":17,"documents_total":17} |
| 2 | 2026-12-22T02:21:08.581159+00:00 | {"phase":2,"status":"completed_with_logged_gaps","documents_total":24,"nom_links_discovered":0} |
| 2 | 2026-12-22T02:26:55.821488+00:00 | {"phase":2,"status":"completed_with_logged_gaps","documents_total":58,"nom_links_discovered":35} |
| 2 | 2026-12-22T02:32:11.642839+00:00 | {"phase":2,"status":"completed_with_logged_gaps","documents_total":60,"nom_links_discovered":35} |
| 2 | 2026-12-22T02:50:30.752379+00:00 | {"phase":2,"status":"completed_with_logged_gaps","nom_main_codes":35,"documents_total":64,"nom_product_codes_pending_status":9} |
| 3 | 2026-12-22T03:09:00.734916+00:00 | {"phase":3,"status":"completed_with_logged_gaps","entities":32,"state_laws":35,"authorities":527,"entities_center_and_tribunal":32} |
| 2 | 2026-12-22T03:10:42.636355+00:00 | {"at":"2026-12-22T02:50:30.746701+00:00","phase":2,"status":"completed_with_logged_gaps","nom_main_codes":35,"documents_total":106,"historical_dc4_annotated":true,"nom_product_codes_pending_status":9} |
| 3 | 2026-12-22T03:12:33.969382+00:00 | {"at":"2026-12-22T03:09:00.729411+00:00","phase":3,"status":"completed_with_logged_gaps","entities":32,"state_laws":40,"authorities":527,"entities_with_state_law":15,"entities_center_and_tribunal":32,"invalid_pdf_responses_removed":3} |
| 2 | 2026-12-22T03:16:32.972725+00:00 | {"at":"2026-12-22T02:50:30.746701+00:00","phase":2,"status":"completed_with_logged_gaps","nom_main_codes":35,"documents_total":106,"dc3_original_registered":true,"historical_dc4_annotated":true,"nom_product_codes_pending_status":9} |
| 2 | 2026-12-22T03:19:10.095404+00:00 | {"at":"2026-12-22T02:50:30.746701+00:00","phase":2,"status":"completed_with_logged_gaps","nom_main_codes":35,"documents_total":106,"dc3_original_registered":true,"historical_dc4_annotated":true,"product_originals_recovered":9,"nom_product_codes_pending_status":9} |
| 4 | 2026-12-22T03:25:49.988719+00:00 | {"phase":4,"status":"completed","preserved":36,"new_drafts":28,"draft_files":128,"distinct_drafts":64,"export_failures":[],"official_originals":6} |
| 5 | 2026-12-22T03:25:58.993525+00:00 | {"cases":8,"phase":5,"status":"completed","source_url":"https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf","lawyer_reviewed":0} |
| 6 | 2026-12-22T05:34:33.088403+00:00 | {"status":"blocked_environment_offline","documents":127,"salary_rows":2,"overtime_rows":4,"reviewed_rows":0,"private_bucket":true,"template_files":134,"draft_templates":64,"termination_cases":8,"authorities_unique":526,"missing_source_url":0,"nom_status_pending":9,"official_templates":6,"nom_current_catalog":35,"production_searches":["horas extra 2027","NOM-035","prima de antigüedad","conciliación CDMX"],"invalid_sha256_format":0,"production_searches_passed":4,"states_center_and_tribunal":32,"articles_pending_final_reindex":9050,"scripts_and_report_git_delivery":"pending_environment_reconnection","final_tests_and_full_storage_readback":"pending"} |
| 6 | 2026-12-22T19:00:42.369107+00:00 | {"ci_run":51119792077,"status":"verified_with_open_gaps","articles":9050,"legal_pr":"https://github.com/vivercan/aria27/pull/172","documents":127,"open_gaps":["LFT 353-Ñ not separated","One Coahuila OCR article index mismatch","Nine NOM status unconfirmed","State-law PDFs in 15/32 entities","Standalone CFCRL blank form unavailable","28 new draft preparation fiches require legal drafting/review"],"ci_attempt":2,"aurora_tests":108,"loader_tests":19,"reviewed_rows":0,"content_ci_run":51119792443,"citation_checks":491,"searches_passed":4,"raw_hashes_passed":255,"missing_source_url":0,"template_body_checks":128,"template_body_passed":128,"raw_objects_read_back":255,"replacement_migration":"not_applied; interrupted request not retried","citation_checks_passed":491,"technical_checks_passed":false,"all_acceptance_criteria_met":false} |

## Cierre comprobado

- 127 documentos, 9,050 fragmentos; 255/255 objetos originales/exportados recuperados de producción y SHA coincidente.
- 526 autoridades; 32/32 entidades con centros y tribunales. 39 documentos estatales de 15 entidades.
- 35 NOM vigentes en índice consultado; 9 con vigencia pendiente. 2 salarios, 4 reglas de horas extra, 8 casos de terminación.
- 64 borradores (36 preservados + 28 fichas) y 6 originales oficiales. 128 cuerpos PDF/DOCX y 491 citas verificadas.
- 108/108 Aurora, 684/684 suite, 19/19 cargador; typecheck, lint y build pasan. Lint conserva 534 advertencias.
- Abierto: 353-Ñ sin índice propio, 1 fragmento OCR desfasado, migración lineal interrumpida/no aplicada, vigencia de 9 NOM, 17 entidades sin PDF estatal, blanco CFCRL no localizado y redacción jurídica de fichas.
- technical_checks_passed=false; all_acceptance_criteria_met=false. No hay contenido revisado por abogado.

[Reporte y lista de fallos](../../docs/AURORA_LEGAL_LOAD_20261222.md) · [PR 172](https://github.com/vivercan/aria27/pull/172).
