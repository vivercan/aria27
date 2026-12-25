# AURORA RH · continuación del archivo legal · 25 de diciembre de 2026

Corte de producción: **2026-12-25T02:45:30.343363-06:00**, hora de México. Se incorporaron siete originales y un formato oficial al catálogo. **Todos los registros siguen `no_revisado`; cero revisados por abogado.** Este informe actualiza el [corte del 24/12](AURORA_LEGAL_PUBLICATION_20261224.md), sin borrar su historial.

## Antes y después

| Contenido | 24/12 | 25/12 comprobado |
|---|---:|---:|
| Fuentes archivadas | 188 | 195 |
| Documentos íntegros, incluidas versiones históricas | 152 | 159: 136 PDF y 23 HTML |
| Fragmentos de artículos, transitorios e historial | 12,924 | 13,613 |
| Códigos NOM con estado respaldado / versiones | 44 / 136 | 44 / 136 |
| Autoridades / entidades con centro y tribunal | 526 / 32 | 526 / 32 |
| Machotes de redacción propia | 64 | 64 |
| Formatos oficiales originales | 6 | 7, incluido un original histórico identificado |
| Archivos actuales del catálogo / versiones totales | 134 / 190 | 135 / 191 |
| Claves distintas del catálogo | 70 | 71 |
| Salarios / años de horas extra / casos de terminación | 2 / 4 / 8 | 2 / 4 / 8 |
| Objetos descargados de producción y hash cotejado | 336/336 | 343/343 |
| Cuerpos PDF/Word comprobados, incluido historial | 184/184 | 184/184 |
| Citas literales cotejadas | 637/637 | 638/638 |
| Filas sin `source_url` / hash inválido / revisadas por abogado | 0 / 0 / 0 | 0 / 0 / 0 en 14,834 registros |

La descarga íntegra y su hash acreditan la conservación de la fuente, no su vigencia o aplicabilidad jurídica. Los fragmentos no son leyes distintas. Hay **9 documentos con alguna extracción OCR**, pendiente de revisión humana.

Evidencia: [lectura completa de producción](evidence/legal-load/20261225-closure/production-verification.json), [resumen computado](evidence/legal-load/20261225-closure/summary.json).

## Incorporaciones y procedencia

| Incorporación | Fuente oficial | Alcance exacto |
|---|---|---|
| LFTSE, 248 fragmentos | [Cámara de Diputados](https://www.diputados.gob.mx/LeyesBiblio/pdf/LFTSE.pdf) | La portada declara última reforma 15/01/2026. Federal; no se reclasifica como ley local de CDMX. |
| Ley burocrática de Guanajuato, 197 fragmentos | [Archivo del Congreso](https://congreso-gto.s3.amazonaws.com/uploads/reforma/pdf/3724/7b862a96-5d27-45bc-8c10-bde6a3b6efdd.pdf) | Consolidación con reforma declarada 29/06/2026. Se conserva la copia histórica anterior. |
| Decreto 197, Periódico Oficial de Guanajuato | [Publicación original, 9 páginas](https://congreso-gto.s3.amazonaws.com/uploads/reforma/periodico_pdf/3724/c28bbe57-467b-4362-a9ed-0fea650d4fd6.pdf) | Seis páginas requirieron OCR. El texto completo permanece separado de la consolidación; no se inventaron artículos. |
| Ficha de procedencia de Guanajuato | [Portal institucional de Celaya](https://celayasidec.gob.mx/normativa/oficiales/N030-ltspasem.html) | Copia institucional que enlaza el archivo del Congreso. Se permite ese host S3 concreto, no otros buckets. |
| Constitución de la Ciudad de México, 244 fragmentos | [IECM, corte 08/10/2026](https://www.iecm.mx/www/marconormativo/docs/CPCDMX-08-10-2026.pdf) | Artículo 10 y transitorio Vigésimo Quinto localizables. No sustituye la identificación de una eventual ley burocrática local posterior. |
| Solicitud electrónica pública CFCRL | [Servicio oficial](https://conciliacion.centrolaboral.gob.mx/solicitudes/create-public?solicitud=1) | Captura íntegra HTML. No es un PDF en blanco ni una solicitud presentada. No se enviaron datos ni se inició trámite. |
| Solicitud de conciliación CCL Querétaro | [PDF oficial en blanco](https://cclqueretaro.gob.mx/Transparenciaarchivos/Conciliaci%C3%B3n/FORMATO%20SOLICITUD%20CONCILIACION.pdf) | PDF local de Querétaro, intacto, disponible en el catálogo. No es el formulario federal CFCRL. Artículo 684-C como referencia contextual. |

Cada incorporación conserva URL, SHA-256, fecha de descarga, jurisdicción y estado de revisión. `effective_date` permanece nulo cuando no fue confirmado. Las fechas de reforma proceden de la fuente; no son una declaración de vigencia emitida por Aurora.

[Manifiesto fase 1](../scripts/legal-load/manifests/supplemental-phase1-20261225.json) · [Fase 2](../scripts/legal-load/manifests/supplemental-phase2-20261225.json) · [Fase 3](../scripts/legal-load/manifests/supplemental-phase3-20261225.json).

## Índice y reanudación

| Comprobación | Resultado |
|---|---|
| Encabezados de transitorios | Se reconocen `ARTÍCULOS TRANSITORIOS` y `TRANSITORIOS DEL DECRETO…`. |
| Ordinales compuestos | `Vigésimo Quinto` tiene una entrada propia; no queda unido al artículo anterior. |
| Reindexación limitada | LFTSE: 244→248; Guanajuato: 161→197; CDMX: 71→244. Solo esos tres documentos. |
| Fidelidad del texto | Cero discrepancias entre los intervalos de artículos y el texto íntegro archivado. Originales y textos completos conservados. |
| Reanudación fases 1–3 | Antes y después: 195 fuentes, 159 documentos, 13,613 fragmentos y 191 versiones de formatos. Cero duplicados por reejecutar. |
| Portada CFCRL ya existente | Mismos bytes y texto equivalente salvo espacios. Se conservó la extracción anterior; no se añadió un documento duplicado. |

Evidencia: [reindexación](evidence/legal-load/20261225-closure/reindex.json), [reanudación](evidence/legal-load/20261225-closure/resume-idempotence.json), [original CFCRL conservado](evidence/legal-load/20261225-closure/existing-source-preserved.json).

## Pruebas y límites

| Capa | Resultado | Evidencia |
|---|---|---|
| Aplicación, entorno de trabajo | 696/696 en 64 archivos | [Comandos y extractos de logs](evidence/legal-load/20261225-closure/local-tests.json) |
| Cargador | 50/50; tres pruebas nuevas de transitorios y reconstrucción | [Pruebas](../scripts/legal-load/test_loader.py) |
| Typecheck y lint | Pasan; 0 errores, 534 advertencias existentes | [Logs](evidence/legal-load/20261225-closure/local-tests.json) |
| GitHub Actions sobre el código de la carga | CI general y contenido legal aprobados; incluye compilación y exportador | [Evidencia CI](evidence/legal-load/20261225-closure/ci.json) |
| Ensayo del cargador | Fases 1–6; cero mutaciones y cero solicitudes de red | [Comprobación local](evidence/legal-load/20261225-closure/local-tests.json) |
| API del dominio público, sesión normal | 31/31: consultas, filtros, descarga, exportación y rechazos previstos | [Prueba API general](evidence/legal-load/20261225-closure/published-api.json) |
| Incorporaciones publicadas | 9/9: siete originales, transitorio separado y formato Querétaro | [Prueba de contenido nuevo](evidence/legal-load/20261225-closure/new-content-production.json) |
| Almacenamiento privado | 343/343 objetos releídos con SHA-256 coincidente | [Lectura íntegra](evidence/legal-load/20261225-closure/production-verification.json) |
| Búsquedas de aceptación | 4/4: horas extra 2027, NOM-035, prima de antigüedad y conciliación CDMX | [Resultados](evidence/legal-load/20261225-closure/production-verification.json) |
| Dispositivo físico / caso laboral de principio a fin | NO VERIFICADO en esta entrega | Las pruebas de contenido y API no equivalen a esas pruebas. |
| Revisión de abogado | 0 | Todos siguen `no_revisado`. |

No se modificó código de diseño, multitenencia, asistente, autenticación ni calculadora. Las tablas y reglas se consultan como datos; esta entrega no acredita un motor de cálculo jurídico. El catálogo publicado ya consume estos registros sin requerir una nueva pantalla.

## Fallos y pendientes reales

| Pendiente o incidencia | Estado | Qué falta |
|---|---|---|
| Índice del Congreso de Guanajuato: 503 | Recuperado por procedencia institucional y PDF oficial | La descarga reciente ya no está bloqueada. |
| Consejería CDMX y copia del Tribunal: 503 | Recuperado el original desde IECM | No se anuncia como identificada una ley burocrática local específica. |
| OCR español de Guanajuato | Recuperado al instalar el modelo español abierto de Tesseract | Revisión humana de la transcripción. |
| Tres rutas del Congreso de Tlaxcala: 503 | Bloqueadas tras reintentos; se conserva la copia de junio de 2026 | Una fuente oficial accesible que permita contrastar reformas posteriores. La iniciativa de diciembre no se cargó como ley promulgada. |
| Solicitud federal CFCRL en blanco | Archivo descargable no localizado | Original oficial, si la autoridad lo publica. Servicio electrónico y lineamientos sí están archivados. |
| Vigencia integral de consolidaciones estatales | NO VERIFICADA | Revisión del historial normativo de cada entidad. Cobertura de autoridades 32/32 no significa 32 leyes consolidadas vigentes. |
| Revisión jurídica de machotes, reglas y OCR | Pendiente | Una persona abogada debe revisar antes de asignar `revisado_abogado`. |

La exploración de este corte registra siete incidencias de descarga/extracción: cuatro recuperadas y tres rutas de Tlaxcala todavía inaccesibles. Además hubo un rechazo de reextracción del HTML CFCRL existente; se resolvió conservando el original. No se borraron fallos: hay **67 eventos históricos con error en 48 URLs**. No equivalen al número de pendientes actuales.

[Incidencias de este corte](evidence/legal-load/20261225-closure/fetch-events.json) · [Historial completo](evidence/legal-load/20261225-closure/fetch-failures-history.json).

**`technical_checks_passed=true`; `all_acceptance_criteria_met=false`.** No se calcula un porcentaje global de producto a partir de conteos de contenido.

## Entrega y reproducción

[PR 173](https://github.com/vivercan/aria27/pull/173) · [Instrucciones y PowerShell 7](../scripts/legal-load/README.md) · [Cargador](../scripts/legal-load/load.py) · [Prueba pública reproducible](../scripts/legal-load/smoke_published.py).

Se reutiliza el esquema y bucket privado `legal-raw` existentes; esta entrega no necesita otra migración SQL. Los originales PDF/HTML permanecen privados. Git contiene código, manifiestos y pruebas sin claves, cookies ni contraseñas.
