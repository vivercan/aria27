# Biblioteca: control de implementación y comprobaciones

Corte: 27 de diciembre de 2026, Ciudad de México. Base revisada: `8e770b7`.
Estado del bloque: **en curso**. Código y migración preparados; esta bitácora no acredita publicación, operación en producción ni prueba en dispositivo físico.

## Contrato de integración

Migración: `20261228044115_aurora_legal_experience.sql`, posterior a `20261228044103_aurora_legal_ingestion.sql`. Se añaden preferencias privadas, revisión privada, vistas y consultas; no se modifican archivos, texto literal, huellas ni aprobaciones jurídicas existentes.

- Biblioteca oficial compartida: lectura con sesión de Aurora. Favoritos por empresa y cuenta; acceso legado se identifica en servidor como `owner` dentro de su empresa. El cliente nunca decide empresa o actor.
- Bandeja por empresa; responsables de cuenta deben pertenecer a esa empresa y estar activos. Roles de consulta no pueden actualizarla. Se detectan ediciones obsoletas por `updated_at`.
- Los estados pendiente, en revisión y preparado para dictamen describen seguimiento interno. Nunca modifican `legal_documents.review_status`.
- Las versiones se agrupan por URL exacta de fuente. No se afirma que sean reformas jurídicas o normas equivalentes.
- Estado de fuente distingue último original conservado de última incorporación completa. Un PDF escaneado guardado sin OCR sigue como extracción pendiente y puede descargarse con autenticación y huella verificada.
- Página y comparador devuelven texto acotado. El comparador es literal, por bloques de 60,000 caracteres, con advertencia de desplazamientos entre bloques. El original completo permanece intacto.
- El PDF se representa en canvas y texto accesible con recursos propios de Aurora; no se activa capa de enlaces, acciones, adjuntos o XFA.
- ZIP en el navegador: hasta 10 originales, 52 MiB por archivo y 100 MiB por lote. Descarga secuencial, comprobación SHA-256 de todos los archivos, índice con ruta exacta, procedencia y huella. No se genera un paquete parcial si un archivo falla, cambia o excede el límite.

## Control por mejora

| Nº | Situación inicial | Cambio preparado y resultado verificable | Prueba / resultado | Estado y dependencia |
|---|---|---|---|---|
| 5 | Sin resumen de incorporación diaria en archivo | Resumen por fecha de CDMX, documentos incorporados y originales conservados separados | SQL aislado: evento OCR pendiente suma original, no documento incorporado | En curso: publicar y comprobar ejecución real |
| 6 | Sin última incorporación por fuente | Consulta, éxito, original conservado e incorporación completa visibles | Contrato SQL y descarga autenticada de fuente aprobados | En curso: datos reales del worker |
| 7 | Sin tablero de pendientes | Filtros de fallos, consulta >36 h y extracción/QA pendientes | SQL aislado: original sin extracción queda pendiente y consulta no realizada queda atrasada | En curso: publicación/UI real |
| 8 | Versiones como fichas separadas | Conteo y lista paginada por URL exacta | SQL aislado: dos hashes de misma fuente forman familia de dos | En curso: publicación |
| 9 | Sin comparador | Comparación literal con adiciones, retiradas y texto igual | Invariantes de reconstrucción en casos vacíos, duplicados, Unicode y miles de líneas; API rechaza fuentes distintas | En curso: UI y caso real de dos versiones |
| 10 | Sin responsables de revisión | Bandeja por empresa con responsable y control de concurrencia | API/SQL: rechazo de responsable ajeno, viewer, edición obsoleta; revisión jurídica intacta | En curso: publicación |
| 11 | OCR sin diagnóstico navegable | Ficha técnica consume QA de ingestión | Contrato consumido; algoritmo pertenece a ingestión | En curso: ejecutar análisis real de los OCR pendientes |
| 12 | Sin navegación a páginas señaladas | Listado de anomalías y enlace a página literal/PDF | API acotada; marcadores preservan texto | En curso: datos QA y UI real |
| 13 | Búsqueda con márgenes repetidos | Usa índice QA derivado; evita resultados cuyo único término esté en margen eliminado | SQL aislado: término de margen excluido también de resultados de artículos; texto original permanece | En curso: QA aplicado y producción |
| 14 | Fechas faltantes invisibles | Ficha muestra metadatos ausentes sin inferir fechas | Contrato QA; completado sólo con datos publicados a cargo de ingestión | En curso: metadatos oficiales disponibles |
| 15 | Cobertura general sin distinguir archivo | Tabla de 32 entidades con originales, fuentes y OCR; aclara alcance parcial | Agregación SQL y alias de jurisdicciones | En curso: cotejo real de 32 filas |
| 16 | Un filtro de entidad | Entidad, institución y tipo combinables en listado y búsqueda | API/SQL combinados aprobados | En curso: publicación |
| 17 | Orden por título | Publicación e incorporación, fechas desconocidas separadas | SQL aislado: publicación descendente con nulos al final | En curso: publicación |
| 18 | Búsqueda literal y una sigla | Expansión de RH/RRHH, LFT, PTU, IMSS, STPS, RFC, CURP, Infonavit, CDMX y horas extraordinarias conservando AND | SQL aislado: LFT + vacaciones y variantes PTU | En curso: publicación; ampliar variantes con uso observado |
| 19 | Inicio del documento como extracto | Fragmento cercano a la coincidencia calculado después de paginar | SQL aislado: encuentra término lejos de introducción | En curso: publicación |
| 20 | Sin resaltado | Marcadores de servidor representados como texto/mark de React; resaltado en texto consultado | Prueba de HTML literal y conservación de caracteres | En curso: publicación |
| 21 | Descarga PDF externa | Visor dentro de Aurora con páginas, límites y texto accesible | Typecheck; comprobaciones de bytes y huella; sin prueba física | En curso: recorrido real del visor |
| 22 | Sólo navegación por artículo | Páginas y encabezados detectados para manuales | Prueba: encabezados más allá de primeros 500 caracteres; paginación de 36 páginas | En curso: manual real; detección heurística, no índice editorial certificado |
| 23 | Sin favoritos | Favoritos privados de cuenta y empresa, paginados | API: lectura/eliminación no afecta otra cuenta/empresa, reintento idempotente | En curso: publicación |
| 24 | Sin enlaces a fichas | Enlaces de documentos/artículos; App y Knowledge abren biblioteca tras autenticarse | Parseo estricto y guardia de sesión; las URLs no conceden acceso | En curso: recorrido de enlace autenticado |
| 25 | Descarga individual | ZIP con índice y originales verificados | ZIP generado y descomprimido en prueba: rutas y hashes coinciden; alteración, cancelación o exceso impiden ZIP | En curso: descarga real en navegador |

## Evidencia local reproducible

- `npx vitest run tests/aurora-legal-{workbench,private-api,api,bundle-client}.test.ts`: **39 pruebas aprobadas** en el corte.
- `node scripts/aurora/test-legal-experience-database.mjs`: migraciones reales en PostgreSQL aislado PGlite; pruebas de filtros, siglas, extractos, limpieza, permisos, integridad de estado y resumen diario. Sin mutaciones en producción.
- `npm run typecheck`: aprobado en el corte de integración.
- ESLint dirigido a API/componentes/lib/tests de biblioteca: aprobado en el corte.
- Banco de volumen: responsabilidad de integración; usa `scripts/aurora/legal-test-database.mjs` y la misma función SQL, sin datos de producción.

## Publicación y continuación exacta

No hay evidencia de publicación dentro de este registro todavía. Aplicación objetivo: https://aurora.jjcrm27.com/aurora-rh

1. Aplicar migración de ingestión y experiencia en orden, una vez aprobadas pruebas integradas.
2. Publicar el conjunto con recursos PDF del build y ejecutar recorrido autenticado de filtros, favorito, revisión, visor, comparación y ZIP.
3. Comprobar cuenta de consulta, cuenta editora y dos empresas sintéticas; desactivar accesos temporales al terminar.
4. Registrar aquí URL/revisión publicada y resultados de producción. No sustituir esa evidencia por compilación local.
5. Ejecutar QA sobre el archivo real, contrastar el corte 197/233/30 y actualizar el tablero con el primer resultado real del proceso automático.
6. Mantener como pendiente cualquier OCR sin extracción, metadato no publicado, verificación jurídica profesional y prueba en teléfono físico.
