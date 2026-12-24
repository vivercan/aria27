# AURORA RH · archivo legal y machotes · 24 de diciembre de 2026

La carga técnica está comprobada; **no constituye validación jurídica**. Todos los registros siguen `no_revisado`. Este corte sustituye los pendientes de contenido resueltos del [corte anterior](AURORA_LEGAL_CONTINUATION_20261224.md), que se conserva como historial.

## Antes y después

| Concepto | Corte anterior, 24/12 10:51 México | Corte de datos, 24/12 13:18 México |
|---|---:|---:|
| Fuentes | 185 | 188 |
| Documentos íntegros | 149 | 152: 131 PDF y 21 HTML |
| Fragmentos de artículos | 12,596 | 12,924 |
| PDF estatales, incluidas versiones históricas | 55 | 57 |
| Entidades con algún PDF estatal | 31/32 | 31/32 |
| Autoridades / entidades con centro y tribunal | 526 / 32 | 526 / 32 |
| Códigos NOM con estado documentado / versiones | 44 / 136 | 44 / 136 |
| Machotes desarrollados | 36 y 28 fichas de preparación | 64: 36 conservados y 28 modelos con campos y secciones citadas |
| Originales oficiales en formatos | 6 | 6; uno histórico identificado |
| Archivos actuales del catálogo / versiones totales | 134 / 134 | 134 / 190 |
| Registros salariales / años de horas extra / casos de terminación | 2 / 4 / 8 | 2 / 4 / 8 |
| Objetos recuperados de producción y hash comprobado | 277/277 | 336/336 |
| Cuerpos PDF/Word comprobados, incluyendo históricos | 128/128 | 184/184 |
| Citas literales comprobadas | 491/491 | 637/637 |
| Filas sin fuente / hash inválido / revisadas por abogado | 0 / 0 / 0 | 0 / 0 / 0 en 14,130 filas de contenido |

Evidencia: [lectura completa de producción](evidence/legal-load/20261224-publication/production-verification.json). Los fragmentos incluyen transitorios, sufijos e historial; no se cuentan como leyes diferentes. Ocho documentos conservan alguna extracción OCR pendiente de revisión humana.

## Cambios de contenido

| Incorporación | Fuente y evidencia | Límite |
|---|---|---|
| Ley burocrática de Hidalgo, 201 fragmentos | [ASEH: PDF original](https://www.aseh.gob.mx/consulta/leyes/33); [lectura posterior](evidence/legal-load/20261224-publication/hidalgo-source.json) | El PDF declara reforma del 08/07/2026, Alcance Uno. Se conserva el original anterior de 2022. |
| Ley burocrática de Michoacán, 127 fragmentos | [Contraloría estatal](https://so.secoem.michoacan.gob.mx/wp-content/uploads/2026/04/Ley-de-Trabajadores-al-servicio-del-Estado-de-Michoacan-de-Ocampo-y-sus-Municipios_2026.pdf); [evidencia](evidence/legal-load/20261224-publication/current-sources.json) | Reforma declarada del 12/02/2026; no dictamen de vigencia. |
| Lineamientos de conciliación remota CFCRL, original de 20 páginas | [CFCRL](https://centrolaboral.gob.mx/documentos/lconciliacion_viaremota.pdf) | Es lineamiento/procedimiento, no formulario oficial en blanco. |
| 28 modelos de redacción propia con campos, condiciones y fundamento por sección | [modelos](../scripts/legal-load/draft_models.py); [56 archivos cotejados](evidence/legal-load/20261224-publication/template-upgrade.json) | Borradores. No se atribuye su redacción a una autoridad ni se reemplaza la revisión para el caso concreto. |
| Reanudación de los 56 archivos | [prueba de reanudación](evidence/legal-load/20261224-publication/template-resume.json) | 56 retomados, cero nuevas versiones, cero fallos. |

Los modelos abarcan contratación, teletrabajo, plataformas, periodo de prueba, capacitación, jornada, horas extra, descansos, licencias, vacaciones, aguinaldo, PTU, privacidad, actas, rescisión, convenios, conciliación y descuentos institucionales. El contrato de plataformas indica la autorización que debe obtenerse; no la da por concedida. La entrega de un aviso de privacidad no se presenta como consentimiento.

## Acceso desde Aurora

| Entrada | Comportamiento |
|---|---|
| Machotes y formatos | 64 modelos incluidos, captura existente, PDF y Word; personalizar crea una copia de trabajo. |
| Originales oficiales archivados | Descarga del archivo íntegro con comparación SHA-256 antes de entregarlo. |
| Biblioteca legal → Archivo, NOM y autoridades | Textos por entidad, artículos por número, NOM, directorio y tablas/reglas como datos. |
| Buscador de Biblioteca legal | Búsqueda de contenido completo mediante PostgreSQL; máximo 60 resultados por consulta. |
| Artículos | Texto literal extraído, fuente y distinción entre texto principal e historial/transitorios. |
| Tablas y terminación | Consulta de datos; no ejecuta ni modifica el motor de cálculo de finiquito. |

Se conservan las pantallas y clases visuales existentes. No se cambió multitenencia, autenticación ni asistente. El catálogo se sirve después de comprobar la sesión existente. Las descargas usan identificadores, no rutas proporcionadas por el usuario; HTML se entrega como archivo adjunto inerte. Los filtros estatales contemplan tanto los nombres heredados como las claves nuevas, sin reescribir la procedencia histórica.

## Publicación y pruebas

| Comprobación | Resultado | Evidencia |
|---|---|---|
| Código integrado | PR 172 fusionado; commit `5c2588f23f194bf7ecded00999c390adfea26d7a` | [Merge](https://github.com/vivercan/aria27/commit/5c2588f23f194bf7ecded00999c390adfea26d7a) |
| Despliegue de producción | READY; alias `aurora.jjcrm27.com`; `dpl_GxyUfb1qzEfwFcBdjk9Vuwy3bCEz` | [Registro Vercel](evidence/legal-load/20261224-publication/deployment.json) |
| Suite de aplicación | 696/696; 64 archivos de pruebas | [CI 51652025012](https://github.com/vivercan/aria27/actions/runs/51652025012) |
| Cargador / exportador | 47/47; 128/128 cuerpos actuales generados y comprobados | [Contenido 51652025009](https://github.com/vivercan/aria27/actions/runs/51652025009) |
| Mantenimiento FaceID existente | 11/11 sin modificar su implementación | [Evidencia CI](evidence/legal-load/20261224-publication/ci.json) |
| Typecheck / lint / build | Pasan en CI y compilación Vercel; lint conserva 534 advertencias existentes | [Evidencia CI](evidence/legal-load/20261224-publication/ci.json) |
| API sobre dominio público autenticado | 31/31 a las 13:28:33 México; consulta, paginación, filtros, originales, exportación y rechazo de accesos/solicitudes inválidas | [Prueba de producción](evidence/legal-load/20261224-publication/published-api.json) |
| Interfaz Chrome remota | 9 comprobaciones observadas: acceso, 64 modelos, captura, PDF, Word, búsqueda, artículo 162, 44 NOM y autoridades por estado | [Registro de interfaz](evidence/legal-load/20261224-publication/browser-checks.json) |

El bloqueo de la compilación local fue la descarga de Google Fonts; el mismo código compiló correctamente en GitHub y Vercel. La prueba de interfaz descargó borradores vacíos, sin guardar expedientes ni transmitir datos de personas. No se confunde Chrome remoto con una prueba en el dispositivo físico del usuario.

La sección previa de enlaces federales muestra 473 entradas en la observación de navegador. Es un índice separado: **no significa 473 textos íntegros cargados**. Los originales archivados y comprobados en esta entrega son 152.

## Pendientes reales y fuentes fallidas

| Pendiente | Estado comprobado | Consecuencia |
|---|---|---|
| Consolidación reciente de Guanajuato | La [ruta oficial del Poder Judicial](https://www.poderjudicial-gto.gob.mx/pdfs/Ley%20del%20Trabajo%20de%20los%20Servidores%20Publicos%20al%20Servicio%20del%20Estado%20y%20de%20los%20Municipios.pdf) devolvió 503 tras reintentos. El índice de búsqueda no sustituye el original. | Se conserva la copia antigua marcada histórica; no se anuncia la consolidación reciente como descargada. |
| Texto burocrático local de CDMX | No identificado con certeza en las fuentes consultadas. | Hay fuente legislativa y autoridades; no se inventa ley ni se afirma que no exista. |
| Vigencia completa de cada consolidación estatal | Tlaxcala tiene corte 05/06/2026; hay otras copias históricas y tres textos abrogados de Nayarit identificados. | La cobertura de estados no equivale a 31 consolidaciones vigentes verificadas. |
| Solicitud CFCRL oficial en blanco | No se encontró archivo oficial descargable; sí lineamientos y servicio electrónico. | El modelo de Aurora se identifica como borrador propio. |
| Revisión profesional | Cero registros revisados por abogado; ocho documentos con OCR. | Ningún formato ni transcripción se presenta como validado para firmar o litigar. |
| Operación de un caso real y dispositivo físico | No incluida en esta carga de contenido. | Las pruebas de datos/API no acreditan un caso jurídico completo, lector físico, firma ni eficacia ante autoridad. |

El [registro de fallos](evidence/legal-load/20261224-publication/fetch-failures.json) contiene **59 eventos históricos en 44 URLs**. Incluye fallos posteriormente recuperados por otra fuente oficial; no son 44 pendientes actuales. No se borró ese historial. Resultado: `technical_checks_passed=true`, `all_acceptance_criteria_met=false`.

## Entrega y reproducción

[PR 172](https://github.com/vivercan/aria27/pull/172) · [Migraciones](../supabase/migrations/) · [Python, requisitos, PowerShell 7 y reanudación](../scripts/legal-load/README.md) · [Verificación de la aplicación publicada](../scripts/legal-load/smoke_published.py).

Los originales viven en el bucket privado `legal-raw`; las credenciales no se guardan en este informe ni en los scripts. El catálogo conserva versiones por URL y hash. Las versiones antiguas de los 28 modelos permanecen disponibles como evidencia; la vista de catálogo selecciona la actual.
