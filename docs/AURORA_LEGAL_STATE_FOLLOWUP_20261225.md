# AURORA RH · seguimiento de fuentes e índices · 25 de diciembre de 2026

Corte comprobado en producción: **2026-12-25T20:48:05.425236-06:00**, hora de México. Todos los contenidos permanecen **`no_revisado`**. Este corte continúa el [reporte anterior](AURORA_LEGAL_CLOSURE_20261225.md); las versiones históricas se conservan.

## Antes y después

| Contenido | Corte anterior | Comprobado ahora |
|---|---:|---:|
| Fuentes | 195 | 201 |
| Documentos íntegros del catálogo, incluido historial | 159 | 165: 140 PDF y 25 HTML |
| Fragmentos de artículos, transitorios e historial | 13,613 | 14,533 |
| Antecedentes excluidos del catálogo legal | 0 | 1 iniciativa; original privado, sin registro como ley |
| Códigos NOM con estado respaldado / versiones | 44 / 136 | 44 / 136 |
| Autoridades / entidades con centro y tribunal | 526 / 32 | 526 / 32 |
| Machotes propios / originales oficiales | 64 / 7 | 64 / 7 |
| Archivos actuales de formatos / versiones históricas totales | 135 / 191 | 135 / 191 |
| Salarios / años de horas extra / casos de terminación | 2 / 4 / 8 | 2 / 4 / 8 |
| Objetos recuperados y SHA-256 cotejado | 343/343 | 350/350 |
| Cuerpos PDF/Word / citas literales comprobados | 184 / 638 | 184 / 638 |
| Filas sin fuente / hash inválido / revisadas por abogado | 0 / 0 / 0 | 0 / 0 / 0 en 15,766 registros |

Los fragmentos no son leyes distintas. El hash acredita conservación del original; no certifica vigencia ni aplicación jurídica. Hay 10 documentos con alguna extracción OCR pendiente de revisión humana.

Evidencia: [lectura íntegra de producción](evidence/legal-load/20261225-state-followup/production-verification.json), [resumen computado](evidence/legal-load/20261225-state-followup/summary.json), [51 comprobaciones de API pública](evidence/legal-load/20261225-state-followup/published-api.json).

## Seis originales incorporados

| Documento o índice | Fuente oficial | SHA-256 | Alcance y reservas de la fuente |
|---|---|---|---|
| CFCRL · Lineamientos para el Procedimiento de Conciliación Prejudicial Individual · publicación 17/02/2021 | [Original](https://centrolaboral.gob.mx/documentos/lineamientos_conciliacion.pdf) | `61c034e1b9f35cd0c5b4c515aed862c10ab9aea44c83b43cc48f5533ea659840` | Original íntegro de 23 páginas. Incluye reglas y transitorio; varias páginas requieren OCR. No es un formulario en blanco. Vigencia integral y lectura OCR pendientes de revisión humana. |
| Campeche · índice legislativo oficial consultado el 25/12/2026 | [Original](https://legislacion.congresocam.gob.mx/leyes-estatales/por-orden-alfabetico/) | `87354c2a27d6de02b77a19e92d7882835ce6f4aa000378a052692fdfc86bbfe4` | Índice de procedencia de las dos compilaciones laborales. La consulta del índice no constituye certificación de vigencia. |
| Ley de los Trabajadores al Servicio del Gobierno del Estado de Campeche · compilación de consulta | [Original](https://legislacion.congresocam.gob.mx/~documents/leyes/ley-de-los-trabajadores-al-servicio-del-gobierno-del-estado-de-campeche-1/?layout=file) | `724696195977c8e23031a3bd4459e5855723a08438a289baac33d579540efc49` | El Congreso identifica este original como DOCUMENTO PARA CONSULTA, SIN VALIDEZ LEGAL. Conservar esa advertencia. Reforma declarada 08/08/2025; no sustituye el Periódico Oficial ni equivale a revisión de abogado. |
| Ley de los Trabajadores al Servicio de los Poderes, Municipios e Instituciones Descentralizadas del Estado de Campeche · alcance municipal indicado por el Congreso | [Original](https://legislacion.congresocam.gob.mx/~documents/leyes/ley-de-los-trabajadores-al-servicio-de-los-poderes-municipios-e-instituciones/?layout=file) | `bd3ad5e33c680653fdaecb287faf9a9bc8748682644c058181b3796c0ef76941` | La nota original limita su vigencia a los trabajadores de gobiernos municipales y organismos descentralizados conforme al segundo transitorio de la ley de 24/04/1996. El original dice DOCUMENTO PARA CONSULTA, SIN VALIDEZ LEGAL. Numeración escrita en palabras preservada literalmente; no convertida a cifras. |
| Ley de los Trabajadores al Servicio del Gobierno, Ayuntamientos y Organismos Descentralizados del Estado de Colima · reforma 28/02/2026 | [Original](https://admiweb.col.gob.mx/archivos_prensa/banco_img/file_69dd1b2db8d43_trabajadores_serviciogobierno28febrero2026.pdf) | `cc7982a3c5c0996fa1b92a2b82cf357bbed8cd2600057ef45b7844899d7930e4` | Compilación de la Dirección de Proceso Legislativo del Congreso publicada por el Gobierno de Colima. Se conserva la copia de 2022 como versión histórica; esta copia no se marca revisada. |
| Jalisco · índice legislativo oficial y referencia a la ley de servidores públicos | [Original](https://congresoweb.congresojal.gob.mx/BibliotecaVirtual/busquedasleyes/ListadoNvo.cfm) | `91417fee20b4fee6ca7174cf824a9b16ff3b3f93d9b4c8186ad57703abca0b76` | La fila de la ley de servidores públicos identifica modificación 01/06/2023, decreto 29199, y enlaza el PDF terminado en -130623.pdf ya archivado. Es evidencia del índice consultado, no afirmación de inexistencia de reformas posteriores. |

Se conservan `fetched_at`, jurisdicción, URL, hash y fechas sustentadas por citas de la fuente. Una fecha de entrada en vigor no confirmada permanece nula. No se completaron textos legales con IA.

## Una iniciativa identificada y excluida

El [original de la iniciativa CDMX de octubre de 2026](https://ciudadana.congresocdmx.gob.mx/files/Iniciativa/archivo_consulta/IN_637_10_27_10_2026.pdf), SHA-256 `fc8f4fa003257cf6f6c6734d38ccd7bbd2224479355cadfb333b395447c7ed77`, quedó en el bucket privado como antecedente de investigación. Se registró su procedencia en `fetch_log`; no se creó una fuente, documento o artículo en el catálogo legal. Esto no demuestra que no exista una promulgación posterior.

La API normal responde 404 al intentar consultarlo como documento legal o descargarlo por ese ID. Reanudar mantiene un solo evento de exclusión por URL/hash. [Manifiesto](../scripts/legal-load/manifests/excluded-proposals-20261225.json) · [evidencia de API](evidence/legal-load/20261225-state-followup/published-api.json) · [reanudación](evidence/legal-load/20261225-state-followup/resume-idempotence.json).

## Índice, extracción y reanudación

| Comprobación | Resultado |
|---|---|
| Reindexación explícita | 30 documentos: 7,433 → 7,827 fragmentos; diferencia neta de 394. |
| Transitorios | Reconoce el prefijo `ARTÍCULO` en mayúsculas antes de ordinales. |
| Numeración escrita | Habilitada sólo para la fuente inspeccionada de Campeche; conserva las palabras originales, sin convertirlas a cifras. |
| Textos y originales | Conservados; cero discrepancias entre intervalos del índice y texto íntegro. Se comprobó reconstrucción literal y hash antes de cada reindexación. |
| LFT | Cobertura de números 1–1010 y 353-Ñ comprobada; no equivale a revisión de interpretación legal. |
| Reanudación | 201 fuentes, 165 documentos, 14,533 fragmentos y 191 versiones antes y después; cero duplicados. |

[Reindexación aplicada](evidence/legal-load/20261225-state-followup/reindex.json) · [ensayo previo](evidence/legal-load/20261225-state-followup/reindex-preview.json) · [reanudación](evidence/legal-load/20261225-state-followup/resume-idempotence.json).

## Pruebas

| Capa | Resultado comprobado | Evidencia |
|---|---|---|
| Aplicación | 696/696 pruebas, 64 archivos | [Log](evidence/legal-load/20261225-state-followup/tests.log) |
| Cargador | 59/59 pruebas | [Log](evidence/legal-load/20261225-state-followup/loader-tests.log) |
| Typecheck / lint | Pasan; lint conserva 534 advertencias y cero errores | [Typecheck](evidence/legal-load/20261225-state-followup/typecheck.log), [lint](evidence/legal-load/20261225-state-followup/lint.log) |
| CI del código de carga | CI general y contenido legal aprobados; incluye build y 128 exportaciones | [Evidencia CI](evidence/legal-load/20261225-state-followup/ci-initial.json) |
| Ensayo sin cambios | Fases 1–6, cero mutaciones y cero solicitudes de red | [Dry run](evidence/legal-load/20261225-state-followup/dry-run.json) |
| API de producción con sesión normal | 51/51; nuevos documentos, descargas, búsquedas, exportaciones y rechazos previstos | [API](evidence/legal-load/20261225-state-followup/published-api.json) |
| Búsquedas de aceptación | 4/4: horas extra 2027, NOM-035, prima de antigüedad y conciliación CDMX | [Verificación](evidence/legal-load/20261225-state-followup/production-verification.json) |
| Tablas salariales y horas extra | 6/6 registros comparados con su original por URL/hash; citas coinciden ignorando sólo espacios y saltos de línea | [Comparación de fuentes](evidence/legal-load/20261225-state-followup/rule-evidence.json) |
| Revisión de abogado / dispositivo físico / caso laboral completo | NO VERIFICADO; cero contenido revisado por abogado | No se infiere de las pruebas técnicas. |

Las tablas de salario y horas extra no se modificaron en este corte. Comparar sus citas no comprueba un motor de cálculo ni resuelve qué supuesto corresponde a un caso.

## Autoridades por entidad

El conteo es de registros archivados con fuente. No supone que se haya llamado a cada teléfono o certificado la actualidad de cada domicilio.

| Entidad | Centros | Tribunales | Total de autoridades |
|---|---:|---:|---:|
| Aguascalientes | 2 | 2 | 6 |
| Baja California | 9 | 6 | 23 |
| Baja California Sur | 7 | 7 | 19 |
| Campeche | 4 | 4 | 11 |
| Chiapas | 5 | 4 | 14 |
| Chihuahua | 8 | 5 | 22 |
| Ciudad de México | 3 | 2 | 27 |
| Coahuila | 8 | 8 | 25 |
| Colima | 4 | 2 | 10 |
| Durango | 3 | 3 | 9 |
| Guanajuato | 5 | 5 | 15 |
| Guerrero | 6 | 5 | 18 |
| Hidalgo | 2 | 2 | 6 |
| Jalisco | 8 | 7 | 26 |
| Michoacán | 6 | 4 | 15 |
| Morelos | 4 | 4 | 14 |
| México | 7 | 11 | 30 |
| Nayarit | 3 | 3 | 9 |
| Nuevo León | 4 | 2 | 8 |
| Oaxaca | 4 | 4 | 14 |
| Puebla | 3 | 3 | 21 |
| Querétaro | 3 | 3 | 8 |
| Quintana Roo | 5 | 4 | 17 |
| San Luis Potosí | 5 | 2 | 9 |
| Sinaloa | 5 | 4 | 16 |
| Sonora | 9 | 8 | 20 |
| Tabasco | 2 | 4 | 8 |
| Tamaulipas | 10 | 9 | 34 |
| Tlaxcala | 2 | 2 | 6 |
| Veracruz | 16 | 13 | 47 |
| Yucatán | 2 | 2 | 11 |
| Zacatecas | 3 | 3 | 8 |

## Fallos y pendientes

| Pendiente o incidencia | Resultado y límite |
|---|---|
| Baja California Sur | Dos rutas del Congreso y el boletín oficial 19/2026 devolvieron 503 tras reintentos. El navegador tampoco recuperó el documento. No se cargó un texto reconstruido desde resultados de búsqueda. |
| Tlaxcala | La ruta del PDF del Congreso devolvió 503; permanece el original ya archivado de procedencia institucional. |
| OCR español de los lineamientos CFCRL | Fallo inicial recuperado al instalar el modelo español; el original fue cargado. El OCR no fue revisado por una persona. |
| Vigencia integral de consolidaciones estatales | NO VERIFICADA para las 32 entidades. Tener original e índice no demuestra ausencia de reformas posteriores. |
| Texto burocrático local CDMX | No identificado con certeza como ley promulgada; la iniciativa encontrada se excluyó. Constitución CDMX y LFTSE no se reclasifican como esa ley local. |
| PDF federal CFCRL en blanco | No localizado. El manual oficial, página 77, describe el acuse CGCI-01 generado por SINACOL. No se infiere que sea imposible que exista otro formato. |
| Revisión profesional | Pendiente para todo el catálogo, incluidos los 10 documentos con OCR y los 64 machotes propios. |

Se registraron **cinco incidencias de esta búsqueda: cuatro URLs con 503 y un fallo OCR recuperado**. El historial completo conserva 72 eventos con error en 52 URLs; esos eventos incluyen incidencias antiguas y recuperadas, por lo que no equivalen a 52 bloqueos actuales. [Intentos y resultados](evidence/legal-load/20261225-state-followup/fetch-attempts.json).

Evidencia CFCRL: [manual oficial, página 77](https://cilab.centrolaboral.gob.mx/wp-content/uploads/2024/12/MOP_CGCI_2024-.pdf#page=77) · [captura del original archivado](evidence/legal-load/20261225-state-followup/cfcrl-manual-page77.png). No se enviaron datos personales ni se presentó una solicitud real.

## Código y publicación

[PR 174](https://github.com/vivercan/aria27/pull/174) contiene los scripts, manifiestos y evidencia de este corte. El contenido ya fue leído mediante la API del dominio público. El estado de integración del código y despliegue se registra en el PR y en la documentación maestra de Notion.

Se reutilizaron las migraciones de archivo y reindexación existentes; no hubo cambio de esquema en este tramo. [Migración de archivo](../supabase/migrations/20261222021556_aurora_legal_content_archive.sql) · [verificación lineal](../supabase/migrations/20261224163619_aurora_legal_linear_verification.sql) · [requirements.txt](../scripts/legal-load/requirements.txt) · [comandos PowerShell 7 y reanudación](../scripts/legal-load/README.md).

No se modificaron diseño, multitenencia, asistente ni calculadora. `technical_checks_passed=true`; **`all_acceptance_criteria_met=false`** por los pendientes documentados. No se asigna un porcentaje global del producto a partir de esta carga.
