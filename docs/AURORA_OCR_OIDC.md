# OCR oficial con identidad temporal de GitHub

Estado: autenticación OIDC, rechazo anónimo, consulta de cola vacía y convivencia con el cron digital probados en producción. Esta revisión prepara la consulta diaria; su publicación y primer evento schedule se verifican por separado. La mejora 3 conserva pendiente la aceptación de un original oficial realmente elegible.

## Alcance y decisión

El workflow anterior de OCR queda sólo como recuperación manual y requiere secretos persistentes SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY; ya no conserva un schedule. Esos secretos no son una dependencia del camino OIDC. El nuevo worker reutiliza archive.extract, el caché comprobado por página, Poppler, Tesseract en español y el coordinador legal existente. GitHub recibe exclusivamente una identidad OIDC temporal y una URL firmada de cinco minutos para un PDF oficial ya conservado en legal-raw. No recibe ninguna llave de Supabase ni acceso a expedientes, CV, candidatos, empresas o tablas RH.

La revisión digital y descarga oficial siguen a cargo del cron existente de Vercel. Este worker atiende exclusivamente las fuentes habilitadas de tipo documento con original archivado y error original_archived_ocr_pending. No rastrea URLs adicionales, no modifica originales ni sustituye documentos revisados. Los artículos se mantienen pendientes de indexación cuando se crea un nuevo documento OCR; no se reconstruyen por inferencia.

## Archivos y responsabilidades

| Archivo | Responsabilidad |
| --- | --- |
| src/lib/aurora/legal-ocr-identity.ts | Firma y claims con JOSE 6.3.1; issuer, audience, sub, repository y owner inmutables, main, workflow exacto, evento, runner y caducidad. |
| src/lib/aurora/legal-ocr-worker.ts | Validación de cinco comandos cerrados y generación de diagnósticos derivados; nunca acepta tabla, bucket, URL ni aprobación del llamante. |
| app/api/aurora/legal/ocr-worker/route.ts | Endpoint desactivado por defecto; límite de cuerpo, autenticación previa a cliente privilegiado, respuestas privadas y errores sin datos sensibles. |
| supabase/migrations/20261229033914_aurora_legal_ocr_oidc.sql | Transacción de importación, lease compartida, consumo de jti, reintento exacto idempotente, checkpoints y límite persistente de tres fallos OCR por fuente/huella. |
| scripts/legal-load/ocr_oidc.py | Renovación de identidad por comando, descarga limitada y verificada, extractor Python existente y reporte sin tokens ni URLs firmadas. |
| .github/workflows/aurora-legal-ocr-oidc.yml | Consulta diaria a las 04:53 UTC y ejecución manual, sólo main; límite diario 3 y manual por defecto 1. El interruptor del endpoint en Vercel controla el acceso. |
| .github/workflows/aurora-legal-refresh.yml | Recuperación manual del worker legado; se retira su programación para evitar dos caminos OCR diarios. |
| supabase/migrations/20261229042959_aurora_legal_ocr_schedule_summary.sql | Sustituye únicamente el resumen del RPC para registrar trigger y advanced_ocr_scheduled desde la ejecución verificada; conserva firmas, permisos y transacción. |
| .github/workflows/aurora-ocr-oidc-checks.yml | Contratos JWT/API/PostgreSQL aislado y OCR nativo de PDF sintético, sin credenciales ni producción. |

## Límite de confianza

La biblioteca JOSE verifica RS256 y los claims registrados antes de autorizar. Se aceptan únicamente los dos formatos de subject de GitHub para este repositorio y main: legado e inmutable. Además se exige repository_id 1112107232, repository_owner_id 223209888, repository vivercan/aria27 y workflow_ref vivercan/aria27/.github/workflows/aurora-legal-ocr-oidc.yml@refs/heads/main. Las identidades de PR, otro repositorio, otra rama, otro workflow, runner propio o issuer/audience distintos se rechazan.

Cada comando obtiene un token nuevo. La base consume su jti, ligado al run de GitHub, UUID de solicitud y SHA-256 de los bytes exactos del cuerpo. Un reintento de transporte conserva esos tres valores y devuelve el resultado previamente confirmado. Usar el token con otra solicitud se rechaza. Si un token expira después de una respuesta incierta, los checkpoints por fuente/ejecución y la deduplicación por huella siguen impidiendo un segundo documento. No se guardan JWT ni credenciales.

Los errores públicos distinguen solicitud inválida (400), conflicto de lease/replay/validación (409) y servicio temporalmente no disponible (503). Los errores de red, base o firma de URL no se convierten en conflictos. Una firma fallida después de confirmar next permite repetir exactamente UUID/jti/cuerpo y recuperar la misma fuente, sin otro avance. Un cierre interrumpido sin eventos queda fallido; no aparece como éxito por estar vacío.

El RPC usa SECURITY INVOKER, search_path fijo y acceso exclusivo de service_role. Ambas tablas aditivas tienen RLS y ningún permiso para anon/authenticated. No hay SQL dinámico. La cuenta privilegiada ya existente permanece en Vercel. El endpoint es un límite de aplicación deliberadamente pequeño, no un proxy de PostgREST.

La lease del coordinador existente dura 30 minutos, se renueva por comando y se comprueba dentro de la misma transacción que importa. El OCR por documento está limitado a 20 minutos más límites de descarga y de herramientas por página. El workflow termina a los 45 minutos. Una interrupción no cambia el PDF y una lease vencida no permite confirmar resultados.

Una respuesta confirmada busy permite hasta tres intentos de adquisición, con esperas de 30 y 60 segundos. Cada intento lógico utiliza UUID y token nuevos; los reintentos de transporte siguen conservando los bytes, UUID y token originales. No se llama next ni finish sobre una lease ajena. Si los tres intentos están ocupados, se conserva el reporte skipped/busy con busy_retry_exhausted=true y el proceso termina con código 1: la cola no se ha consultado y no se registra como vacía. Una ejecución ya terminada no se vuelve a adquirir.

## Pruebas reproducibles

- npm ci y npm run typecheck.
- npx vitest run tests/aurora-legal-ocr-identity.test.ts tests/aurora-legal-ocr-worker.test.ts tests/aurora-legal-ocr-route.test.ts.
- node scripts/legal-load/test-ocr-oidc-database.mjs.
- node --test scripts/legal-load/test-ocr-oidc-acceptance.mjs.
- AURORA_OCR_REAL_FIXTURE=1 python -m unittest discover -s scripts/legal-load -p test_ocr_oidc.py -v, con Poppler, Tesseract español y fuente DejaVu instalados.

La prueba PostgreSQL utiliza las migraciones reales con datos sintéticos y comprueba permisos, RLS, replay, rollback completo, deduplicación de un original revisado desde un espejo, lease vencida, recuperación y bloqueo después de tres fallos. El inventario automático de respaldo incluye legal_ocr_requests y legal_ocr_attempts mediante el criterio legal_*. La prueba toma un corte real del inventario en PostgreSQL aislado, comprueba la FK hacia legal_refresh_sources y restaura tablas, reintentos, registros de replay y bytes originales con restoreLogicalCut. La restauración lógica declara que funciones, triggers, RLS y servicios de Supabase requieren el despliegue de migraciones/plataforma; no se confunde con recuperación completa de infraestructura.

La prueba nativa crea un PDF de imagen sintético y lo procesa con las mismas herramientas existentes. Estas pruebas no equivalen a una ejecución real de GitHub contra producción.

El nombre de la migración lo generó Supabase CLI 2.89.1 en el runner de comprobación 52442556318. El runner previo 52442458150 resolvió versión e integridad de JOSE desde npm. Las tareas temporales de preparación fueron sustituidas por comprobaciones sintéticas; no quedan jobs que generen migraciones o modifiquen dependencias.

## Consulta diaria y aceptación restante

1. La raíz revisa los checks, aplica la migración aditiva de resumen y publica el cambio. El agente que preparó esta revisión no aplica DDL, fusiona ni activa producción.
2. El schedule diario pasa del workflow legado al OIDC: 04:53 UTC (22:53 Ciudad de México). Se mantiene el cron digital Vercel a los minutos 03, 23 y 43, encargado de descubrimiento, descarga y extracción digital. El horario OCR es permanente y queda diez minutos después del lote digital de :43. Ambos caminos conservan la misma lease; una demora del scheduler puede provocar una colisión legítima.
3. En un evento schedule no existe inputs.limit. El workflow usa fallback 3; la entrada manual conserva default 1. Python valida el intervalo 1..20 antes de cualquier petición. El schedule no amplía los claims admitidos: main y workflow_ref exactos siguen siendo obligatorios.
4. Tras publicar, observar un evento schedule real, su identidad verificada, respuesta anónima 401, begin adquirido, consulta next y cierre con lease libre. Un dispatch manual comprueba el worker, no el scheduler. GitHub puede retrasar o descartar una ejecución bajo carga; no se promete un horario exacto.
5. El resumen de servidor usa el trigger de legal_refresh_runs, establecido desde los claims verificados: advanced_ocr_scheduled=true significa que esta ejecución fue programada. Una ejecución manual permanece false. El reporte sanitizado exige ambos campos concordantes; ninguno acredita haber procesado un original.
6. Cuando una incorporación normal conserve un original oficial realmente pendiente, comprobar huella, texto/páginas, diagnósticos, estado no_revisado, evento y reintento sin duplicado. Hasta entonces ocr_original_verified y operational_acceptance continúan false. No alterar estados ni volver a poner en cola documentos ya extraídos para fabricar esa evidencia.

El interruptor AURORA_LEGAL_OCR_OIDC_ENABLED de Vercel permite detener nuevas solicitudes. No se necesita variable ni secreto GitHub. Las URLs ya emitidas expiran en cinco minutos y sólo permiten lectura de un original asignado; la lease vence o se cierra mediante el coordinador. La programación sólo opera después de publicar en la rama predeterminada main.

Esta migración no agrega tablas ni dependencias al respaldo. La prueba aislada sigue comprobando inventario, archivos y restauración de las tablas OCR; las funciones, permisos y RLS requieren desplegar las migraciones antes de operar una restauración.

Los documentos de salida demasiado grandes para el límite del endpoint (3.75 MB en JSON de entrada) quedan pendientes/registrados y, tras tres fallos, bloqueados para revisión. No se truncan. La extracción no acredita vigencia ni reforma jurídica y no completa fechas jurídicas por inferencia.

## Evidencia de aceptación manual

El workflow reutiliza el verificador exacto del endpoint para comprobar firma y claims antes de emitir únicamente issuer, audience, subject, repositorio y sus IDs, ref, workflow, evento y ejecución. Puede registrar duración exp-iat y edad en segundos. No registra JWT, JTI, tokens, cookies, cuerpos upstream ni URLs firmadas. La verificación local del token no se confunde con autenticación aceptada por Aurora.

Una petición POST anónima debe devolver 401/unauthorized para continuar. Un 503/worker_disabled queda documentado como interruptor apagado y detiene el worker. Redirecciones, otro 401 u otra respuesta no acreditan la protección de Aurora. El script no sigue redirecciones ni envía cookies o autorización en esa prueba.

Al finalizar, una lista explícita de campos conserva sólo el resumen y referencias documentales permitidas del JSON del worker. Esa versión sanitizada se escribe al log con prefijo AURORA_OCR_ACCEPTANCE y se guarda como acceptance-*.json. El reporte original del worker no se publica como artifact. Una cola con cero documentos mantiene ocr_original_verified=false y operational_acceptance=false.

La raíz realizó la aceptación mediante bootstraps puntuales con GITHUB_TOKEN y actions:write, retirados al concluir. No se creó acceso temporal compartido. Evidencia:

- [52448218435](https://github.com/vivercan/aria27/actions/runs/52448218435): autenticación válida y begin ocupado por el cron digital; se respetó la lease.
- [52448580221](https://github.com/vivercan/aria27/actions/runs/52448580221): identidad verificada, duración JWT de 300 segundos, rechazo anónimo 401, begin adquirido, next sin fuente y finish correcto. Ejecución de base c9db91eb-c62e-4ed7-b770-d544f0511396 con tres comandos concordantes.
- Consulta de sólo lectura de 2026-12-29T04:24:37Z: 203 documentos, 239 fuentes del catálogo, 54 monitoreadas y cero originales elegibles OCR. Los 30 documentos marcados OCR ya tienen texto; no son 30 pendientes actuales. Cuatro fuentes bloqueadas por identidad y dos con fallo de transporte no tienen original archivado y no son elegibles.
- Las credenciales están resueltas. La dependencia real restante es la llegada normal de un original oficial que cumpla el predicado de la cola. La cola vacía acredita consulta, no OCR de un PDF real.

La migración del resumen se generó con Supabase CLI 2.89.1 en [52449035123](https://github.com/vivercan/aria27/actions/runs/52449035123), sin conexión a base ni credenciales. El helper temporal se elimina de esta revisión.

CI ejecuta únicamente fixtures sintéticos de claims firmados, respuestas HTTP simuladas y sanitización; no ejecuta los modos claims/anonymous/report contra producción.

## Fuentes primarias

- https://docs.github.com/en/actions/reference/security/oidc
- https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-cloud-providers
- https://github.com/panva/jose/blob/main/docs/jwt/verify/functions/jwtVerify.md
- https://github.com/panva/jose/blob/main/docs/jwks/remote/functions/createRemoteJWKSet.md
- https://supabase.com/docs/reference/javascript/storage-from-createsignedurl
- https://supabase.com/docs/guides/database/functions
- https://docs.github.com/en/actions/reference/workflows-and-actions/contexts
- https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule
