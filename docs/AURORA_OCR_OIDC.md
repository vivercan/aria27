# OCR oficial con identidad temporal de GitHub

Estado: preparado para aceptación manual, sin programación nueva. La publicación del código y una cola vacía no demuestran por sí solas que la mejora 3 esté operativa. La evidencia de despliegue y de ejecución real se registra por separado.

## Alcance y decisión

El workflow anterior de OCR requiere secretos persistentes SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY. El nuevo worker reutiliza archive.extract, el caché comprobado por página, Poppler, Tesseract en español y el coordinador legal existente. GitHub recibe exclusivamente una identidad OIDC temporal y una URL firmada de cinco minutos para un PDF oficial ya conservado en legal-raw. No recibe ninguna llave de Supabase ni acceso a expedientes, CV, candidatos, empresas o tablas RH.

La revisión digital y descarga oficial siguen a cargo del cron existente de Vercel. Este worker atiende exclusivamente las fuentes habilitadas de tipo documento con original archivado y error original_archived_ocr_pending. No rastrea URLs adicionales, no modifica originales ni sustituye documentos revisados. Los artículos se mantienen pendientes de indexación cuando se crea un nuevo documento OCR; no se reconstruyen por inferencia.

## Archivos y responsabilidades

| Archivo | Responsabilidad |
| --- | --- |
| src/lib/aurora/legal-ocr-identity.ts | Firma y claims con JOSE 6.3.1; issuer, audience, sub, repository y owner inmutables, main, workflow exacto, evento, runner y caducidad. |
| src/lib/aurora/legal-ocr-worker.ts | Validación de cinco comandos cerrados y generación de diagnósticos derivados; nunca acepta tabla, bucket, URL ni aprobación del llamante. |
| app/api/aurora/legal/ocr-worker/route.ts | Endpoint desactivado por defecto; límite de cuerpo, autenticación previa a cliente privilegiado, respuestas privadas y errores sin datos sensibles. |
| supabase/migrations/20261229033914_aurora_legal_ocr_oidc.sql | Transacción de importación, lease compartida, consumo de jti, reintento exacto idempotente, checkpoints y límite persistente de tres fallos OCR por fuente/huella. |
| scripts/legal-load/ocr_oidc.py | Renovación de identidad por comando, descarga limitada y verificada, extractor Python existente y reporte sin tokens ni URLs firmadas. |
| .github/workflows/aurora-legal-ocr-oidc.yml | Ejecución manual en main, sin schedule ni variable GitHub; el interruptor del endpoint en Vercel controla el acceso. |
| .github/workflows/aurora-ocr-oidc-checks.yml | Contratos JWT/API/PostgreSQL aislado y OCR nativo de PDF sintético, sin credenciales ni producción. |

## Límite de confianza

La biblioteca JOSE verifica RS256 y los claims registrados antes de autorizar. Se aceptan únicamente los dos formatos de subject de GitHub para este repositorio y main: legado e inmutable. Además se exige repository_id 1112107232, repository_owner_id 223209888, repository vivercan/aria27 y workflow_ref vivercan/aria27/.github/workflows/aurora-legal-ocr-oidc.yml@refs/heads/main. Las identidades de PR, otro repositorio, otra rama, otro workflow, runner propio o issuer/audience distintos se rechazan.

Cada comando obtiene un token nuevo. La base consume su jti, ligado al run de GitHub, UUID de solicitud y SHA-256 de los bytes exactos del cuerpo. Un reintento de transporte conserva esos tres valores y devuelve el resultado previamente confirmado. Usar el token con otra solicitud se rechaza. Si un token expira después de una respuesta incierta, los checkpoints por fuente/ejecución y la deduplicación por huella siguen impidiendo un segundo documento. No se guardan JWT ni credenciales.

Los errores públicos distinguen solicitud inválida (400), conflicto de lease/replay/validación (409) y servicio temporalmente no disponible (503). Los errores de red, base o firma de URL no se convierten en conflictos. Una firma fallida después de confirmar next permite repetir exactamente UUID/jti/cuerpo y recuperar la misma fuente, sin otro avance. Un cierre interrumpido sin eventos queda fallido; no aparece como éxito por estar vacío.

El RPC usa SECURITY INVOKER, search_path fijo y acceso exclusivo de service_role. Ambas tablas aditivas tienen RLS y ningún permiso para anon/authenticated. No hay SQL dinámico. La cuenta privilegiada ya existente permanece en Vercel. El endpoint es un límite de aplicación deliberadamente pequeño, no un proxy de PostgREST.

La lease del coordinador existente dura 30 minutos, se renueva por comando y se comprueba dentro de la misma transacción que importa. El OCR por documento está limitado a 20 minutos más límites de descarga y de herramientas por página. El workflow termina a los 45 minutos. Una interrupción no cambia el PDF y una lease vencida no permite confirmar resultados.

## Pruebas reproducibles

- npm ci y npm run typecheck.
- npx vitest run tests/aurora-legal-ocr-identity.test.ts tests/aurora-legal-ocr-worker.test.ts tests/aurora-legal-ocr-route.test.ts.
- node scripts/legal-load/test-ocr-oidc-database.mjs.
- AURORA_OCR_REAL_FIXTURE=1 python -m unittest discover -s scripts/legal-load -p test_ocr_oidc.py -v, con Poppler, Tesseract español y fuente DejaVu instalados.

La prueba PostgreSQL utiliza las migraciones reales con datos sintéticos y comprueba permisos, RLS, replay, rollback completo, deduplicación de un original revisado desde un espejo, lease vencida, recuperación y bloqueo después de tres fallos. El inventario automático de respaldo incluye legal_ocr_requests y legal_ocr_attempts mediante el criterio legal_*. La prueba toma un corte real del inventario en PostgreSQL aislado, comprueba la FK hacia legal_refresh_sources y restaura tablas, reintentos, registros de replay y bytes originales con restoreLogicalCut. La restauración lógica declara que funciones, triggers, RLS y servicios de Supabase requieren el despliegue de migraciones/plataforma; no se confunde con recuperación completa de infraestructura.

La prueba nativa crea un PDF de imagen sintético y lo procesa con las mismas herramientas existentes. Estas pruebas no equivalen a una ejecución real de GitHub contra producción.

El nombre de la migración lo generó Supabase CLI 2.89.1 en el runner de comprobación 52442556318. El runner previo 52442458150 resolvió versión e integridad de JOSE desde npm. Las tareas temporales de preparación fueron sustituidas por comprobaciones sintéticas; no quedan jobs que generen migraciones o modifiquen dependencias.

## Activación pendiente y reversible

1. Revisar y aprobar la PR y todos los checks. Aplicar la migración aditiva y desplegar el código mediante el proceso existente. Con los valores por defecto no hay worker activo.
2. Comprobar los claims OIDC reales del workflow en main, registrando sólo valores no sensibles y resultado de validación, nunca el JWT. Si la configuración de subject difiere de los dos formatos documentados, revisar la confianza explícitamente; no relajarla a un prefijo.
3. La raíz de la ejecución prepara una aceptación manual y establece AURORA_LEGAL_OCR_OIDC_ENABLED=true en Vercel sólo durante la comprobación autorizada. No hace falta variable ni secreto de repositorio. El interruptor de Vercel permanece apagado hasta esa activación explícita; GitHub no recibe SUPABASE_SERVICE_ROLE_KEY ni SUPABASE_URL.
4. Ejecutar manualmente limit=1 cuando haya un original oficial realmente pendiente. Verificar huella del original, texto/páginas, estado no_revisado, evento, diagnóstico y ausencia de duplicado ante reintento. Si la cola está vacía, documentar autenticación/cola vacía y mantener pendiente la aceptación de OCR real.
5. Verificar fallo controlado, recuperación y revocación por interruptor, sin alterar datos RH ni originales reales. Usar un entorno aislado para provocar corrupción o interrupciones destructivas.
6. Sólo después de la aceptación, decidir la sustitución del workflow anterior y agregar la programación diaria. Este cambio no agrega schedule ni elimina el workflow existente.

Para detener acceso, desactivar el interruptor de Vercel. El workflow sólo se dispara manualmente en main; no tiene schedule. Las URLs de lectura ya emitidas expiran en cinco minutos; nunca dan acceso a escrituras ni a RH. La lease restante vence o se cierra mediante el coordinador.

Los documentos de salida demasiado grandes para el límite del endpoint (3.75 MB en JSON de entrada) quedan pendientes/registrados y, tras tres fallos, bloqueados para revisión. No se truncan. La extracción no acredita vigencia ni reforma jurídica y no completa fechas jurídicas por inferencia.

## Evidencia de aceptación manual

El workflow reutiliza el verificador exacto del endpoint para comprobar firma y claims antes de emitir únicamente issuer, audience, subject, repositorio y sus IDs, ref, workflow, evento y ejecución. Puede registrar duración exp-iat y edad en segundos. No registra JWT, JTI, tokens, cookies, cuerpos upstream ni URLs firmadas. La verificación local del token no se confunde con autenticación aceptada por Aurora.

Una petición POST anónima debe devolver 401/unauthorized para continuar. Un 503/worker_disabled queda documentado como interruptor apagado y detiene el worker. Redirecciones, otro 401 u otra respuesta no acreditan la protección de Aurora. El script no sigue redirecciones ni envía cookies o autorización en esa prueba.

Al finalizar, una lista explícita de campos conserva sólo el resumen y referencias documentales permitidas del JSON del worker. Esa versión sanitizada se escribe al log con prefijo AURORA_OCR_ACCEPTANCE y se guarda como acceptance-*.json. El reporte original del worker no se publica como artifact. Una cola con cero documentos mantiene ocr_original_verified=false y operational_acceptance=false.

El agente raíz hará el workflow_dispatch manual mediante un bootstrap puntual con GITHUB_TOKEN y actions:write, y comprobará después autenticación y cola. El bootstrap no forma parte de este cambio, no crea acceso temporal compartido ni agrega secretos. La aceptación de un PDF oficial real y la programación diaria continúan pendientes hasta reunir evidencia suficiente.

CI ejecuta únicamente fixtures sintéticos de claims firmados, respuestas HTTP simuladas y sanitización; no ejecuta los modos claims/anonymous/report contra producción.

## Fuentes primarias

- https://docs.github.com/en/actions/reference/security/oidc
- https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-cloud-providers
- https://github.com/panva/jose/blob/main/docs/jwt/verify/functions/jwtVerify.md
- https://github.com/panva/jose/blob/main/docs/jwks/remote/functions/createRemoteJWKSet.md
- https://supabase.com/docs/reference/javascript/storage-from-createsignedurl
- https://supabase.com/docs/guides/database/functions
