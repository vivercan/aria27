# Incorporación de fuentes oficiales y calidad de extracción

## Estado y alcance

Implementación del 27 de diciembre de 2026. La programación Vercel, su primera ejecución publicada y el control maestro se verifican al integrar el bloque; este archivo no declara que el cron esté operativo por existir el código. El worker Python y Vercel comparten registro, exclusión mutua y puntos de continuación.

El manifiesto revisado `manifests/refresh-sources.json` selecciona **43 documentos y dos índices oficiales** (SAT e IMSS ELSSA). No representa todos los enlaces del catálogo. Los índices agregan exclusivamente PDF del dominio y patrón autorizados. La revisión de red local devolvió HTTP200 y encontró dos PDF SAT y once IMSS elegibles. Descubrir un enlace registra una fuente pendiente: no lo cuenta como original conservado ni como incorporación completa.

## Ejecución y continuidad

- Vercel: `/api/cron/aurora-legal-refresh`, autenticación por `CRON_SECRET`, sólo servidor. Hasta tres fuentes por invocación; presupuesto interno40s, máximo de función60s. El cron coordinado cada20min distribuye la revisión diaria: las fuentes exitosas no vuelven a estar vencidas antes de24h.
- Python: `python scripts/legal-load/refresh.py --apply --run-key manual-IDENTIFICADOR --limit 250 --max-seconds 2100`. Obtiene conexión de `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`, o `--connection-file` privado. Sin `--apply` sólo valida el tamaño del manifiesto y no realiza red ni mutaciones.
- Puede restringirse una verificación manual con `--url URL --limit 1 --force`. `--force` no reactiva una fuente bloqueada o deshabilitada. `--seed-only --apply` sólo registra fuentes seleccionadas, conservando las decisiones del operador.
- `aurora_legal_refresh_begin` obtiene una lease30min. Heartbeats por fuente evitan superposición entre Vercel/Python. Una interrupción deja los resultados confirmados; una lease vencida permite reanudar. Una clave de ejecución terminada retorna `finished` sin trabajo repetido.
- Los errores de transporte tienen reintentos limitados: Python hace hasta tres intentos HTTP; las ejecuciones separadas usan próximo intento persistido con crecimiento hasta24h. Después de ocho fallos consecutivos la fuente queda bloqueada para inspección. Las fuentes con original conservado y OCR pendiente esperan24h sin contabilizarse como fuente caída.
- GitHub Actions consulta la cola de originales ya conservados mediante `.github/workflows/aurora-legal-ocr-oidc.yml`, cron 12:17 UTC (06:17 Ciudad de México), identidad temporal OIDC y límite diario 3. El workflow legado `.github/workflows/aurora-legal-refresh.yml` queda sólo manual, sin segundo schedule. No se necesitan secretos Supabase en GitHub. Véase `docs/AURORA_OCR_OIDC.md` para evidencia y límites: una cola vacía no acredita OCR real y la primera ejecución schedule debe comprobarse después de publicar.

## Datos conservados y garantías

Los originales se guardan en `legal-raw/originals/<prefijo>/<sha256>.pdf|html`, con lectura posterior y comparación de SHA256. Las inserciones de fuentes/documentos usan la identidad existente `(source_url,content_hash)` con ignorar duplicados. Un mismo archivo alcanzado por un espejo reutiliza el documento ya archivado y registra `alias_of`; conserva la procedencia original.

Se conserva cada versión anterior y toda revisión humana. Un archivo nuevo empieza `no_revisado`, sin heredar fechas ni aprobación de la versión anterior. `legal_change_verified:false` distingue el cambio de bytes de una reforma jurídica. Se comprueba identidad textual explícita del documento antes de catalogarlo; un archivo ajeno no sustituye al anterior.

Vercel extrae PDF digital y registra páginas/fragmentos señalados. Un escaneado o formato que no puede extraer conserva sus bytes verificados y registra `original_archived_ocr_pending`; no crea un documento vacío inmutable. El Python con Tesseract puede completar después su incorporación. El límite Vercel es16MiB/original; Python admite50MiB y1500páginas. Archivos que exceden esos límites requieren un worker de mayor capacidad, sin ampliar el alcance silenciosamente.

El worker Vercel entrega nuevos textos completos buscables; la indexación avanzada por artículos de nuevas leyes queda señalada `article_index_pending` para el worker Python. Python reanuda la inserción de artículos faltantes únicamente cuando son cortes exactos del texto y conserva los ya revisados. Ningún worker declara revisión jurídica.

## Contrato para el tablero

| Objeto | Uso |
|---|---|
| `legal_refresh_runs` | Inicio, heartbeat, cierre, estado, resumen de incorporaciones/errores |
| `legal_refresh_sources` | Fuente seleccionada, configuración, próximo intento, error, última consulta/incorporación |
| `legal_refresh_events` | Un resultado durable por ejecución y fuente, con hash, documento y evidencia |
| `legal_document_quality` | Texto derivado, tsv español, páginas señaladas, metadatos faltantes y anomalías |
| `legal_document_pages` | Texto literal y derivado por página, procedencia OCR conocida o desconocida |

`last_original_archived_at/path/hash` registra el último archivo conservado. `last_archived_at` y `last_document_id` registran la última incorporación completa; un escaneado pendiente puede tener sólo lo primero. Los enlaces de originales siempre deben pasar por la API autenticada y verificar la ruta privada, nunca ser públicos.

Todas estas tablas son globales exclusivamente para material oficial público; no contienen datos privados de RH. RLS está habilitado, sin permisos para anon/authenticated, y las consultas pasan por el servidor autenticado. Las RPC sólo admiten `service_role` y verifican dueño/lease, identidad del original, hash y reconstrucción exacta de páginas.

## Calidad y metadatos

`quality.py --apply` analiza el texto ya archivado. `--only-ocr` selecciona documentos marcados OCR. No descarga de nuevo los originales ni toca `full_text`, revisiones o archivos. Detecta páginas pobres en texto, sustituciones y palabras fragmentadas; sólo elimina del índice derivado márgenes institucionales repetidos. Si existe el caché de extracción exacto, registra OCR por página; en históricos sin trazabilidad, conserva `null` en vez de inventarla.

Las fechas ausentes quedan identificadas. El bloque14 completa únicamente published_date y last_amendment que estén NULL en las cuatro fuentes Cámara seleccionadas (LFT, LSS, CPEUM y LFTSE), cuando el encabezado anterior al primer artículo de la primera página contiene una declaración expresa. Se conserva cita literal, URL, hash y fecha de complemento en legal_metadata_evidence. La RPC vuelve a interpretar la fecha y comprobar cita/hash; rechaza fechas futuras a la consulta, campos no admitidos y fuentes no seleccionadas. No modifica documentos revisado_abogado ni valores existentes. Los encabezados ambiguos quedan pendientes. No se infieren vigencia ni fechas del nombre, descarga o referencias del articulado. La institución y el tipo provienen del manifiesto oficial. Las fuentes fuera de ese alcance y effective_date permanecen pendientes cuando no existe evidencia automatizable.

## Pruebas reproducibles

```sh
python -m unittest discover -s scripts/legal-load -p 'test_*.py'
node scripts/legal-load/test-refresh-database.mjs
node scripts/legal-load/test-metadata-database.mjs
node_modules/.bin/vitest run tests/aurora-legal-refresh.test.ts tests/aurora-legal-metadata.test.ts
node_modules/.bin/tsc --noEmit
```

93 pruebas Python: identidad, archivo equivocado, límites, redirecciones, caché304 íntegro, reintentos, replay, nueva versión conservando revisión, reanudación de artículos, QA y trazabilidad. PostgreSQL aislado prueba las RPC reales, exclusión, expiración, hashes, reconstrucción, alias, OCR pendiente y permisos anon/authenticated. Veinte pruebas TypeScript incluyen PDF sintético real, conservación de bytes, replay, interrupción y escaneado. Todas usan datos sintéticos; ninguna de estas pruebas sustituye una primera ejecución publicada, observación del cron o prueba en dispositivo físico.

Migraciones: `20261228044103_aurora_legal_ingestion.sql` (contrato inicial, inmutable una vez aplicada), `20261228050339_aurora_legal_ocr_backoff.sql` (separa pendiente OCR de fuente fallida y espera24h), `20261228051726_aurora_legal_metadata_evidence.sql` (complemento aditivo de fechas NULL con evidencia y guardas).

Para continuar: comprobar publicación del endpoint, autenticación sin token/incorrecta, invocar lote autorizado, consultar ejecución/eventos/tablero, repetir clave sin duplicar, y observar una invocación programada. La configuración del cron no acredita por sí sola esa última comprobación.

Para comprobar el bloque14 sobre archivos ya archivados, ejecutar `python scripts/legal-load/metadata.py --connection-file ARCHIVO_PRIVADO` para previsualizar evidencia y repetir con `--apply` sólo cuando la migración51726 esté aplicada. El resultado no declara una reforma ni revisión jurídica. Las capturas posteriores pasan por la misma regla dentro de ambos workers y QA.

La verificación HTTP manual del cron debe usar `?trigger=manual` con el secreto obligatorio. Se registra como manual y no alimenta el indicador de cron observado; la invocación programada usa schedule.
