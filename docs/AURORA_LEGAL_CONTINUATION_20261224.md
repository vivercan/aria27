# AURORA RH · continuación legal comprobada · 24 de diciembre de 2026

Corte de lectura de producción: **2026-12-24T10:51:43.820817-06:00**, America/Mexico_City. Las comprobaciones técnicas de esta carga pasan; la aceptación integral sigue incompleta. Todos los contenidos permanecen `no_revisado`.

[PR 172](https://github.com/vivercan/aria27/pull/172) · [Evidencia de producción](evidence/legal-load/20261224/production-verification.json) · [PowerShell 7 y reanudación](../scripts/legal-load/README.md) · [Corte anterior](AURORA_LEGAL_SUPPLEMENT_20261222.md).

## Antes y después

| Contenido / comprobación | Corte anterior | Corte actual |
|---|---:|---:|
| Fuentes registradas | 177 | 185 |
| Documentos íntegros | 141 | 149: 128 PDF y 21 HTML |
| Fragmentos de artículos | 12,138 | 12,596 |
| Fragmentos que difieren del texto íntegro | 1 | 0 |
| Artículo LFT 353-Ñ con índice propio | No | Sí |
| PDFs estatales | 53 | 55 |
| Entidades con PDF estatal, incluidas copias históricas | 29/32 | 31/32 |
| Códigos NOM / versiones conservadas | 44 / 130 | 44 / 136 |
| NOM con vigencia respaldada por fuente / pendientes | 38 / 6 | 44 / 0 |
| Autoridades / entidades con centro y tribunal | 526 / 32 | 526 / 32 |
| Catálogo documental: IDs / archivos | 70 / 134 | 70 / 134 |
| Salarios / años de horas extra / casos de terminación | 2 / 4 / 8 | 2 / 4 / 8 |
| Objetos recuperados y cotejados con SHA-256 | 269/269 | 277/277 |
| Filas de contenido sin source_url | 0 de 13,260 | 0 de 13,740 |
| Revisados por abogado | 0 | 0 |

Se incorporaron ocho originales: seis fichas oficiales NOM y dos leyes estatales. El aumento de 458 fragmentos corresponde a 368 de las dos leyes y 90 adicionales del índice de la LFT. Los fragmentos incluyen sufijos, transitorios e historial; no son leyes distintas. Se conservan ocho documentos con alguna página obtenida mediante OCR, sin revisión humana de esa transcripción.

No se modificaron pantallas, multitenencia, asistente ni motor de cálculo. Los datos están en Supabase y en el bucket privado `legal-raw`; esto no acredita que los catálogos nuevos sean visibles en la interfaz. El código se conserva en la rama de PR 172, separadamente de su aplicación en la base.

## Índices corregidos y migración aplicada

| Documento | Antes → después | Evidencia |
|---|---|---|
| LFT | 1,321 → 1,411 fragmentos; 1,266 en sección principal; enteros 1–1010 y 353-Ñ presentes | `reindex-checks.json`, `production-verification.json` |
| Ley de vivienda de trabajadores de la educación de Coahuila | 94 → 94; corregido desfase del fragmento 94 | `reindex-checks.json` |
| Originales de ambos documentos | Mismos textos íntegros y hashes, comprobados después de escribir | Lectura posterior en reindexado y comprobación de objetos |
| Reanudación | 1,411 → 1,411 y 94 → 94; sin cambiar IDs ni duplicar filas | `reindex-checks.json` → resume |
| Solicitudes inválidas al RPC | Seis rechazadas; filas intactas | Hash erróneo, arreglo vacío, revisión nula, fuente nula, offset erróneo y texto alterado |

La migración aplicada es [20261224163619_aurora_legal_linear_verification.sql](../supabase/migrations/20261224163619_aurora_legal_linear_verification.sql). Comprueba reconstrucción exacta y procedencia antes de sustituir atómicamente el índice. Protege documentos y artículos revisados por personas. Límites: bloqueo 3 segundos y sentencia 30 segundos. Se retiró el helper temporal.

`aurora_legal_reindex` y `aurora_legal_audit` conservan `security invoker`. La lectura de permisos confirmó ejecución para `service_role`, no para `anon` ni `authenticated`: [function-rights.json](evidence/legal-load/20261224/function-rights.json). Esto no es una prueba del aislamiento entre tenants del resto de Aurora.

## Seis NOM confirmadas en PLATIICA

El usuario autorizó expresamente `platiica.economia.gob.mx` el 24/12/2026. Se archivó cada ficha completa; se comprobaron identidad, estado literal y fecha DOF frente al registro existente. Las seis declaran **Vigente**. Los PDF originales y ámbitos no se alteraron; las versiones anteriores siguen en el historial.

| NOM | Fecha DOF de la ficha y del registro original | Fuente oficial archivada |
|---|---|---|
| NOM-100-STPS-1994 | 08/01/1996 | [PLATIICA](https://platiica.economia.gob.mx/normalizacion/nom-100-stps-1994/) |
| NOM-101-STPS-1994 | 08/01/1996 | [PLATIICA](https://platiica.economia.gob.mx/normalizacion/nom-101-stps-1994/) |
| NOM-102-STPS-1994 | 10/01/1996 | [PLATIICA](https://platiica.economia.gob.mx/normalizacion/nom-102-stps-1994/) |
| NOM-103-STPS-1994 | 10/01/1996 | [PLATIICA](https://platiica.economia.gob.mx/normalizacion/nom-103-stps-1994/) |
| NOM-104-STPS-2001 | 17/04/2002 | [PLATIICA](https://platiica.economia.gob.mx/normalizacion/NOM-104-STPS-2001/) |
| NOM-106-STPS-1994 | 11/01/1996 | [PLATIICA](https://platiica.economia.gob.mx/normalizacion/nom-106-stps-1994/) |

Evidencia con hashes, citas y lecturas posteriores: [nom-status-checks.json](evidence/legal-load/20261224/nom-status-checks.json), manifiesto `nom_catalog.json` y fichas en `legal_documents`. Repetir la operación produjo cero versiones nuevas y cero errores.

El [índice STPS](https://asinom.stps.gob.mx/centro/CentroMarcoNormativo.aspx) se descargó nuevamente y conserva el mismo hash archivado. Enumera 35 códigos y anuncia 41 en su introducción; no desglosa ahí las nueve normas de producto documentadas por separado. El catálogo de Aurora conserva 44 códigos respaldados; no se presenta la cifra introductoria 41 como conteo comprobado. El índice abrevia NOM-036, mientras el original y Aurora conservan NOM-036-1. No se corrigió el texto de la fuente. Evidencia: [stps-catalog-recheck.json](evidence/legal-load/20261224/stps-catalog-recheck.json).

## Leyes estatales incorporadas

| Entidad | Fuente oficial | Corte declarado | Fragmentos | Límite |
|---|---|---|---:|---|
| Tlaxcala | [Tribunal Superior de Justicia](https://www.tsjtlaxcala.gob.mx/transparencia/Fracciones_a63/I/leyes/2t26-Tx-Ley_laboral_de_servPub-050626.pdf) | 05/06/2026 | 184 | No acredita consolidación de actividad legislativa posterior |
| Hidalgo | [Transparencia estatal](https://transparenciadocs.hidalgo.gob.mx/dependencias/salud/articulo69/fracc1/2do-t-22-fraccion01/15-LTSGEMOD.pdf) | 12/04/2022 | 184 | **Copia histórica**, no se declara vigente a 2026 |

Ambos PDF tienen hash, texto íntegro, fechas con cita, original privado y lectura posterior de la base. La reanudación conservó IDs y conteos. [intake-checks.json](evidence/legal-load/20261224/intake-checks.json).

La cobertura de 31 entidades no significa 31 consolidaciones actuales. CDMX conserva su portal y la nota de texto laboral burocrático local no identificado; no se afirma inexistencia de ley. La Constitución CDMX localizada, con corte 2024, no se importó como sustituto de esa ley. Los errores de los portales quedaron en `fetch_log`.

## Pruebas y búsquedas

| Comprobación | Resultado | Evidencia de este corte |
|---|---:|---|
| Bytes descargados de producción y SHA-256 | 277/277 | `production-verification.json` → storage |
| Artículos contra texto íntegro y procedencia | 12,596/12,596 | `article_substring_mismatches: []` |
| Cuerpos PDF/DOCX de los borradores | 128/128 | template_bodies; `export-bodies.json` |
| Citas literales de plantillas y terminaciones | 491/491 | citations |
| Ámbitos NOM literales / referencias adicionales de estado | 44/44 y 9/9 | nom_scope_checks |
| Fuente, hash y estado no_revisado | 13,740 filas sin vacíos de fuente, hash inválido ni revisión alterada | producción y audit.json |
| Cargador, con manifiestos actualizados | 44/44 | `loader-tests.log` |
| Aplicación completa | 684/684, incluidos 108 de Aurora | `application-tests.log` |
| Typecheck / lint locales | Pasan; 0 errores y 534 advertencias de lint | `typecheck.log`, `lint.log` |
| Dry-run de las seis fases | 0 peticiones y 0 mutaciones | `dry-run.json` |
| Compilación de este commit | Resultado a consultar en CI de PR 172; no se atribuye el build de otro commit | [Checks](https://github.com/vivercan/aria27/pull/172/checks) |

| Consulta RPC en producción | Resultados | Resultado esperado presente |
|---|---:|---|
| horas extra 2027 | 5 | Sí |
| NOM-035 | 7 | Sí |
| prima de antigüedad | 100, límite solicitado | Sí: artículo 162 LFT |
| conciliación CDMX | 50 | Sí: autoridad de Ciudad de México |

Son pruebas de datos, objetos, exportaciones y búsqueda. No prueban operación jurídica completa, firma, dispositivo biométrico ni eficacia de un documento ante una autoridad. Los dos salarios, cuatro reglas de horas extra y ocho reglas de terminación no se modificaron; sus fuentes y pruebas literales permanecen en [rule-source-checks.json](evidence/legal-load/rule-source-checks.json).

## Cobertura por entidad

| Entidad | Centros | Tribunales | Juntas legado | Inspección | PDF estatal, incluye históricos |
|---|---:|---:|---:|---:|---:|
| Aguascalientes | 2 | 2 | 1 | 1 | 2 |
| Baja California | 9 | 6 | 5 | 3 | 4 |
| Baja California Sur | 7 | 7 | 4 | 1 | 1 |
| Campeche | 4 | 4 | 2 | 1 | 1 |
| Chiapas | 5 | 4 | 3 | 2 | 2 |
| Chihuahua | 8 | 5 | 6 | 3 | 1 |
| Ciudad de México | 3 | 2 | 20 | 2 | 0 |
| Coahuila | 8 | 8 | 6 | 3 | 9 |
| Colima | 4 | 2 | 3 | 1 | 1 |
| Durango | 3 | 3 | 2 | 1 | 1 |
| Guanajuato | 5 | 5 | 3 | 2 | 1 |
| Guerrero | 6 | 5 | 5 | 2 | 1 |
| Hidalgo | 2 | 2 | 1 | 1 | 1 |
| Jalisco | 8 | 7 | 9 | 2 | 1 |
| Michoacán | 6 | 4 | 4 | 1 | 1 |
| Morelos | 4 | 4 | 5 | 1 | 1 |
| México | 7 | 11 | 10 | 2 | 1 |
| Nayarit | 3 | 3 | 2 | 1 | 5 |
| Nuevo León | 4 | 2 | 1 | 1 | 2 |
| Oaxaca | 4 | 4 | 4 | 2 | 4 |
| Puebla | 3 | 3 | 14 | 1 | 1 |
| Querétaro | 3 | 3 | 1 | 1 | 1 |
| Quintana Roo | 5 | 4 | 6 | 2 | 1 |
| San Luis Potosí | 5 | 2 | 1 | 1 | 1 |
| Sinaloa | 5 | 4 | 5 | 2 | 1 |
| Sonora | 9 | 8 | 1 | 2 | 1 |
| Tabasco | 2 | 4 | 1 | 1 | 1 |
| Tamaulipas | 10 | 9 | 12 | 3 | 1 |
| Tlaxcala | 2 | 2 | 1 | 1 | 1 |
| Veracruz | 16 | 13 | 13 | 5 | 3 |
| Yucatán | 2 | 2 | 6 | 1 | 2 |
| Zacatecas | 3 | 3 | 1 | 1 | 1 |

La tabla normaliza MX-HID a Hidalgo y MX-TLA a Tlaxcala únicamente para presentar la cobertura. Las fuentes conservan su jurisdicción registrada.

## Pendientes reales

| Pendiente | Estado / causa comprobada |
|---|---|
| 28 machotes nuevos completos | Son fichas de preparación con citas; no contienen contratos completos. Los 36 cuerpos previos se preservaron. Cero revisados por abogado |
| Solicitud CFCRL independiente en blanco | Disponible manual íntegro y trámite interactivo; no se localizó PDF/DOCX en blanco y no se recreó como oficial |
| Consolidaciones estatales recientes | Hidalgo 2022, Guanajuato 2006 y Michoacán 2008 son históricos; Tlaxcala llega al corte declarado de junio 2026; tres documentos Nayarit permanecen identificados como abrogados |
| Texto burocrático local promulgado de CDMX | No identificado en las fuentes consultadas; nota y portales disponibles. No prueba inexistencia |
| Conexión del archivo nuevo con pantallas | No realizada en este alcance de carga; los datos de backend no reemplazan automáticamente la biblioteca visible |
| Revisión jurídica, OCR y cláusulas previas | No realizada ni simulada. `review_status` permanece `no_revisado` en todos los registros |

El catálogo documental tiene 70 identificadores: 36 borradores previos, 28 fichas y seis originales oficiales. No equivale a 70 contratos listos para firma. Uno de los oficiales, DC-4, se conserva marcado histórico. El directorio mantiene 526 registros en 32 entidades; se verificó la fuente documental, no se hicieron llamadas ni visitas.

## Fallos y checkpoints

**58 eventos con error en 43 URLs**, incluidos fallos históricos recuperados por otra ruta. Se añadieron cuatro errores de consulta en esta continuación. [Lista por URL y motivo](evidence/legal-load/20261224/fetch-failures.md) · [Historial capturado](evidence/legal-load/20261224/fetch-log.json). No se borraron errores para mejorar indicadores.

Los checkpoints de importación, refinamiento, reindexación y cierre se guardaron en `fetch_log`. Su instantánea de verificación precede al último evento de cierre; los conteos de contenido son los mismos. El progreso humano está en [PROGRESS.md](../scripts/legal-load/PROGRESS.md).

`technical_checks_passed=true` para las comprobaciones expresamente enumeradas. `all_acceptance_criteria_met=false`. No se recalculó el 77% histórico del producto ni se renumeraron sus entregables: este corte mide contenido trazable, no la funcionalidad total de Aurora.
