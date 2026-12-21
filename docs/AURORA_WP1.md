# Fase 1 — ARIA, asistencias, acceso y lector biométrico

**Estado: WP1 publicado y comprobado con sesión real en producción. Las migraciones están aplicadas. El corte facial y las pruebas físicas siguen pendientes.**

Fecha de corte: 21 de diciembre de 2026, America/Mexico_City. Base de código: `85a53b4cdfa63069ec4f5973e0a74512a581db76`. Publicación de código: `8096fe7a8f89d9c281e4123d8a146985cb1128b7`, [PR 169](https://github.com/vivercan/aria27/pull/169).

## Publicación comprobada

Vercel confirmó READY para `dpl_9LbmsAZzEyxiinAjqN8KpzUj7DVE`, con los dominios `aurora.jjcrm27.com` y `aria.jjcrm27.com` asignados. Se comprobó el acceso con la cuenta Aurora, el módulo Biométricos, la apertura de la configuración facial y el regreso a Inicio. Las API de configuración facial y asistencias responden 200 con sesión, 401 sin sesión y rechazan un origen ajeno con 403. La sesión usada por las pruebas HTTP se cerró al finalizar.

GitHub Actions no inició el trabajo: el aviso de la cuenta indica un bloqueo de facturación; no hubo runner ni pasos ejecutados. [Ejecución 50911876029](https://github.com/vivercan/aria27/actions/runs/50911876029). No es un resultado de pruebas aprobadas de CI. Las comprobaciones equivalentes se ejecutaron localmente y Vercel compiló correctamente; no se alteraron reglas de protección ni facturación para integrar el PR.

El permiso OAuth de DigitalOcean es únicamente `read`. La creación de un firewall sin asociar al servidor fue rechazada con HTTP 403; no se creó ningún firewall ni se modificó la red. HTTPS responde 200. La comprobación externa del puerto 8000 agotó el tiempo, por lo que no demuestra ni apertura ni cierre. Su escucha en todas las interfaces sí estaba confirmada en el inventario del servidor. Se solicitó reconectar DigitalOcean con permiso de escritura para completar el cierre. La consola local dejó de responder a las acciones automatizadas; no se introdujeron cambios por esa vía.

## Qué incorpora

En Biométricos aparece un panel para activar la conexión, vincular empleados, consultar fechas, sincronizar, revisar ejecuciones y pendientes, preparar lectores de prueba y verificar el correo de recuperación. Se conservan los 36 machotes, el catálogo legal, el diseño, la PWA y las llaves de acceso anteriores.

La sincronización ocurre en el servidor. No necesita una nueva clave porque los dos sistemas comparten Supabase. Las correcciones manuales de Aurora se conservan; un conflicto queda visible. Los eventos de lectores se reciben en modo de prueba y no generan jornadas. Los adaptadores nativos requieren verificar la marca, modelo y protocolo reales.

## Comprobaciones y límites

| Comprobación | Resultado |
| --- | --- |
| TypeScript del repositorio | Aprobado |
| Pruebas unitarias del repositorio | 684 aprobadas en 62 archivos |
| Pruebas Aurora | 108 aprobadas; conserva las 59 previas y agrega 49 |
| ESLint del repositorio | Aprobado, cero errores; 534 advertencias históricas |
| Compilación Next.js completa con variables ficticias de CI | Aprobada; no prueba conexiones reales |
| Puerta de calidad de CI | Node 24, `npm ci`, lint bloqueante; ejecución bloqueada antes de iniciar por facturación de GitHub. Equivalentes locales aprobados |
| Análisis sintáctico SQL / PL/pgSQL | Migración y prueba de integración analizadas con pglast; no equivale a ejecutar contra la base |
| Migraciones en Supabase | Aplicadas: `20261221221131` (asistencias) y `20261221221136` (FaceID); integración y FaceID inicialmente apagados |
| Doble sincronización contra datos reales | PASS en Supabase: sin duplicados; conserva correcciones manuales y reporta conflictos. Todo el ensayo terminó en ROLLBACK |
| Webhook desplegado | No verificado; pruebas unitarias de firma, rechazo, duplicado y conflicto aprobadas |
| Rotación de la credencial FaceID | Administrador conectado, servicio existente confirmado, API e interfaz protegidas preparadas; renovación y corte todavía pendientes |
| Rutas FaceID compiladas | Inicio 200, API sin sesión 401 y origen ajeno 403 con configuración ficticia local |
| WebAuthn en teléfono/lector real | No verificado |
| Recuperación por SMTP | Código preparado, apagado por defecto; falta comprobar recepción |
| Producción | WP1 READY, sesión y navegación comprobadas; FaceID y sincronizador siguen apagados |

Las pruebas HTTP del webhook utilizan un doble de la base de datos. La persistencia, los reintentos y los permisos se comprobaron con las dos pruebas SQL de rollback en Supabase. No se ha ejecutado una prueba de carga concurrente con múltiples clientes. No se ha usado un emulador para afirmar una prueba biométrica física.

Evidencia resumida reproducible: [aurora-wp1-2026-12-21.json](evidence/aurora-wp1-2026-12-21.json).

## Servidor FaceID localizado

La API de la cuenta conectada y el panel confirmaron `aria-faceid`, ID `596934195`, activo en `nyc1`, con IP pública `104.248.119.60`. Panel: https://cloud.digitalocean.com/droplets/596934195. La conexión de DigitalOcean ya está disponible; el bloqueo HTTP 403 observado anteriormente en otro navegador no describe este acceso actual.

Inicialmente Web Console no respondió. Después de la intervención de Juan respondió a `pwd` y al inventario de solo lectura. La herramienta conectada identifica el droplet; las consultas administrativas se realizaron en la consola web del propietario. No se cambió el servicio ni su credencial.

`scripts/aurora/inspect-faceid-host.py` informa nombres de servicios relevantes, puertos TCP, directorios de instalación y presencia de directivas del proxy. No imprime archivos de configuración, cabeceras, credenciales, registros, expedientes ni material biométrico. No instala componentes, no modifica archivos, no reinicia servicios y no ejecuta Docker. Su sintaxis y cinco comprobaciones locales de salida limitada fueron aprobadas. Se ejecutó en el droplet mediante Python, sin guardar allí un archivo.

Hallazgos verificados:

- Servicio `caddy.service`; `/etc/caddy/Caddyfile` dirige `104.248.119.60.nip.io` a `localhost:8000`.
- Instalación en `/opt/compreface`; la composición existente declara los componentes de CompreFace y el volumen de PostgreSQL ya instalado. No se provisionó ningún componente.
- Juan inició sesión en la interfaz CompreFace 1.2.0. Se abrió `ARIA27 FaceID → FaceID27`. Dirección: https://104.248.119.60.nip.io/. No se creó ni clonó una aplicación.
- Puerto 8000 ligado a `0.0.0.0` y `[::]`; el puerto administrativo de Caddy, 2019, está ligado a `127.0.0.1`. La API de DigitalOcean devolvió cero firewalls en la cuenta. Esto no determina por sí solo las reglas del firewall local ni prueba acceso externo al puerto 8000.
- `checador.html` llama a `/api/v1/recognition/recognize` con `x-api-key` y registra la asistencia mediante `registrar_checada_facial` en Supabase. `enroll.html` llama a `/api/v1/recognition/faces`, consulta empleados y registra `face_enrollments` directamente. La revisión ocultó valores de claves, JWT e identificadores; no se consultaron imágenes ni plantillas biométricas.

La versión oficial 1.2.0 tiene una operación administrativa para renovar la clave del modelo, conservando el modelo existente: [ModelController](https://github.com/exadel-inc/CompreFace/blob/v1.2.0/java/admin/src/main/java/com/exadel/frs/controller/ModelController.java) y [ModelService](https://github.com/exadel-inc/CompreFace/blob/v1.2.0/java/admin/src/main/java/com/exadel/frs/service/ModelService.java), referencia `d3a324aff0504b010c9f076e9a43a1fd6a50cc5c`. No se ha invocado. El acceso administrador ya está confirmado; la colección debe conservarse.

El acceso autenticado del checador y enrolamiento ya está publicado. Falta trasladar la clave al servidor, proteger la ruta directa al puerto 8000 y coordinar la renovación. Cambiar solamente la clave publicada en JavaScript repetiría la exposición. Se deben conservar el modelo y sus registros, y comprobar el rechazo de la clave anterior sin imprimirla. La prueba física sigue pendiente.

Se resolvieron los 224 errores generales. El lint completo termina con cero errores y 534 advertencias; TypeScript, las 684 pruebas y la compilación también terminan correctamente.

## FaceID protegido: publicado, pendiente de activación

La ruta `/aurora-rh/checador` abre Biométricos después del acceso habitual de Aurora. El panel permite abrir cámara, marcar entrada/salida, agregar una foto al empleado de ARIA y guardar la conexión. Solicita cámara y ubicación al pulsar las acciones correspondientes. La credencial facial no forma parte del cliente.

El servidor restringe el proveedor al dominio HTTPS existente, impide redirecciones, limita tamaño/tiempo y elimina metadatos de imagen. Rechaza varias personas y coincidencias ambiguas; conserva el umbral 0.90 observado en el checador anterior. La identificación facial no es una prueba de vida. Se conservan las reglas de asistencia/geocerca de ARIA, incluyendo las incidencias cuando falta ubicación. La configuración compartida no identifica al operador individual.

El registro de asistencia recibe un UUID de solicitud; el RPC lo deduplica y serializa por empleado antes de invocar la función de ARIA. Las altas se reservan antes de la petición externa, requieren contraseña y referencia/fecha de consentimiento, y solo anuncian éxito después de escribir el registro de ARIA. Un resultado incierto queda para conciliación; no se borra una imagen del proveedor ni se repite automáticamente. La deduplicación y los permisos SQL pasaron la verificación transaccional. La concurrencia entre múltiples clientes y los equipos físicos aún requieren prueba real.

### Orden de corte pendiente

1. **Completado:** calidad global aprobada; las dos migraciones WP1 aplicadas y las dos pruebas SQL de rollback aprobadas. FaceID permanece apagado. La preparación no revocó accesos heredados.
2. **Completado:** interfaz autenticada publicada y permisos comprobados con sesión real. Preparar la ventana de cambio antes de tocar la clave existente.
3. Guardar y comprobar la conexión desde la pantalla de configuración. La aplicación solo devuelve si la clave está configurada; no la muestra ni permite un destino arbitrario.
4. Coordinar el corte: redirigir `/checador.html` y `/enroll.html` hacia `https://aurora.jjcrm27.com/aurora-rh/checador`, proteger el acceso directo al puerto 8000 y activar el servidor protegido. La activación revoca el RPC público y el acceso directo a altas; las páginas antiguas dejan de poder registrar anónimamente.
5. Renovar la clave del modelo existente y guardarla inmediatamente en Vault por la configuración. Esta operación puede requerir una pausa breve; no se promete una rotación atómica entre dos proveedores. Cuando se haga desde la interfaz, el propietario realiza la confirmación de la credencial. Nunca escribir la clave en chat, Notion o GitHub.
6. Verificar rechazo de la clave anterior, ausencia de claves en páginas y bundles servidos, acceso bloqueado al puerto directo, recuento de colección conservado, reconocimiento/alta autorizados y una entrada/salida real en ARIA. Repetir la solicitud y la sincronización para comprobar deduplicación en producción.

Pausar FaceID mantiene el cierre del acceso anónimo. Si falla el corte, usar captura manual autorizada mientras se repara; no restaurar una clave pública ni permisos anónimos como reversión.

## Archivos completos

- `supabase/migrations/20261221221131_aurora_attendance_bridge.sql`: tablas privadas, Vault, vínculos, sincronización transaccional, recibos y recuperación.
- `src/workers/aria_sync.ts`: ejecución, tres intentos como máximo, backoff y registro de fallos.
- `src/lib/aurora/attendance.ts` y `attendance-server.ts`: fechas, contratos y ámbito resuelto por servidor.
- `src/lib/aurora/reader-adapters.ts`: contrato, stubs, autenticación y límite del webhook.
- `src/lib/aurora/recovery.ts`: correo SMTP, hash y consumo de enlaces.
- `app/api/aurora/attendance/route.ts`: estado, configuración, vínculos y ejecución manual.
- `app/api/aurora/readers/[id]/events/route.ts`: webhook firmado.
- `app/api/aurora/recovery/route.ts` y `app/aurora-rh/recover/page.tsx`: recuperación de acceso.
- `app/api/cron/aurora-aria-sync/route.ts`: ejecución programada protegida por CRON_SECRET.
- `src/components/aurora/AuroraAttendance.tsx` y `AuroraRecoverySettings.tsx`: configuración y operación desde la página.
- `AuroraBiometrics.tsx`, `AuroraLogin.tsx` y `vercel.json`: integración de las nuevas opciones.
- `tests/aurora-attendance.test.ts`, `aurora-reader.test.ts`, `aurora-recovery.test.ts` y `fixtures/aurora-reader-event.json`: casos automatizados.
- `tests/aurora-attendance-database.sql`: verificación real transaccional, termina en ROLLBACK; no altera registros originales de ARIA.
- `supabase/migrations/20261221221136_aurora_faceid_gateway.sql`: preparación privada, Vault, activación explícita, serialización y conciliación de altas.
- `src/lib/aurora/faceid.ts`, `faceid-server.ts` y `app/api/aurora/faceid`: validación, proveedor fijo y API autenticada.
- `src/components/aurora/AuroraFaceID.tsx` y `app/aurora-rh/checador/page.tsx`: operación y configuración del checador.
- `tests/aurora-faceid.test.ts`: 23 pruebas con imágenes e identificadores ficticios. `tests/aurora-faceid-database.sql`: preflight de permisos y conservación de registros, termina en ROLLBACK; ejecutado en Supabase: PASS y rollback.

## Operación local (PowerShell 7)

Desde la carpeta del repositorio, con las variables privadas en `.env.local` sin subirlas a Git:

```powershell
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm run dev
```

El lint general ya aprueba. Las 534 advertencias restantes no equivalen a errores de compilación; tampoco las pruebas automatizadas acreditan pruebas físicas.

Para ejecutar solo Aurora:

```powershell
$auroraTests = Get-ChildItem tests/aurora*.test.ts | ForEach-Object FullName
npx vitest run $auroraTests
```

## Procedimiento de despliegue y operación

La publicación y las dos migraciones de este corte ya se completaron. Los pasos siguientes se conservan como referencia operativa; no volver a aplicar migraciones registradas. La migración no se aplica al arrancar el servidor. GitHub Actions requiere resolver el bloqueo de facturación antes de poder confirmar una ejecución de CI.

1. Resolver la puerta de calidad global, revisar el PR y confirmar que las comprobaciones pasan.
2. Comprobar el historial de migraciones remoto. Aplicar únicamente la nueva migración, sin volver a ejecutar las históricas. Con Supabase CLI autenticada:

```powershell
npx supabase login
npx supabase link --project-ref yhylkvpynzyorqortbkk
npx supabase migration list
npx supabase db push --dry-run
```

Si el plan contiene exactamente la migración WP1 esperada:

```powershell
npx supabase db push
```

3. Ejecutar `tests/aurora-attendance-database.sql` en Supabase SQL Editor. Debe concluir en ROLLBACK y confirmar todas las aserciones. Si no queda un empleado de ARIA sin vínculo, preparar un entorno de prueba aprobado; no inventar una asistencia productiva para forzar la prueba.
4. Reutilizar el proyecto Vercel `aria-jjcrm27`, primero en preview. Con la CLI ya autenticada y enlazada al proyecto existente:

```powershell
npx vercel pull --yes --environment=preview
npx vercel
```

5. Verificar sesión, controles y rechazo anónimo. Solo después de la puerta completa, promover desde Vercel o ejecutar `npx vercel --prod` con el mismo proyecto confirmado.
6. Desde Biométricos, vincular empleados conocidos por ID, activar conexión, seleccionar fechas y sincronizar dos veces. Registrar conteos reales y un caso de corrección manual conservada.
7. El cron ya está declarado, pero no importa nada con `enabled=false` o `auto_sync=false`. No se crea un servicio de Railway para esta fase.

Variables reutilizadas: `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `AURORA_ACCESS_PASSWORD_HASH`, `CRON_SECRET`. Recuperación opcional: `AURORA_RECOVERY_ENABLED=true`, `ZOHO_EMAIL`, `ZOHO_PASSWORD`. No activar correo hasta disponer de remitente operativo y dirección verificable. No se incluyen valores secretos.

## Contrato del webhook de prueba

Ruta: `POST /api/aurora/readers/{id}/events`, JSON de hasta 8 KiB. El ID y una clave privada aparecen al crear el conector desde la página; la clave solo se muestra una vez. Las llamadas se realizan desde un gateway del equipo, nunca desde un paquete público con la clave incorporada.

Cabeceras: `X-Aurora-Timestamp` (segundos Unix), `X-Aurora-Signature` (`v1=` + HMAC-SHA256 hexadecimal de `timestamp + '.' + cuerpo JSON exacto`), `Content-Type: application/json`. Ventana de ±5 minutos. No enviar imágenes o plantillas de huella. Un traductor de protocolo nativo debe producir el JSON de la fixture.

Prueba PowerShell 7, después del despliegue y usando únicamente el conector de prueba creado:

```powershell
$readerId = Read-Host 'ID del conector de prueba'
$readerSecret = Read-Host 'Clave del conector' -MaskInput
$body = Get-Content tests/fixtures/aurora-reader-event.json -Raw
$timestamp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds().ToString()
$hmac = [System.Security.Cryptography.HMACSHA256]::new([Text.Encoding]::UTF8.GetBytes($readerSecret))
try {
  $bytes = [Text.Encoding]::UTF8.GetBytes("$timestamp.$body")
  $signature = [Convert]::ToHexString($hmac.ComputeHash($bytes)).ToLowerInvariant()
  $headers = @{ 'X-Aurora-Timestamp' = $timestamp; 'X-Aurora-Signature' = "v1=$signature" }
  $uri = "https://aurora.jjcrm27.com/api/aurora/readers/$readerId/events"
  Invoke-RestMethod -Method Post -Uri $uri -ContentType 'application/json' -Headers $headers -Body $body
  Invoke-RestMethod -Method Post -Uri $uri -ContentType 'application/json' -Headers $headers -Body $body
} finally {
  $hmac.Dispose()
  Remove-Variable readerSecret -ErrorAction SilentlyContinue
}
```

Esperado: primera recepción `accepted_test`, segunda `duplicate`; ambas con `attendance_written=false`. Mismo `event_id` y otro contenido produce 409. Esta prueba no acredita que un reloj físico esté conectado.

## Cierre que todavía falta

- Resolver el permiso de escritura de DigitalOcean y el bloqueo de facturación de GitHub Actions. La interfaz, la sesión, la calidad local, Vercel y las migraciones ya están comprobados.
- Con el acceso autenticado ya publicado, cerrar la exposición directa, renovar la credencial conservando la colección y verificar el checador durante el corte coordinado. La rotación desde el navegador requiere que el propietario confirme la credencial.
- Buscar el valor antiguo, sin imprimirlo, en repositorio y archivos públicos del checador. Registrar ausencia y rechazo de la clave antigua sin exponerla. La rama actual no incorpora esa clave.
- Registrar y utilizar una llave WebAuthn en un dispositivo físico, guardar evidencia; repetir al revocarla para confirmar rechazo.
- Verificar correo real y enlace de recuperación, caducidad y segundo uso rechazado.
- Identificar marca/modelo del reloj para implementar y probar su adaptador nativo.

## Tablero de 22 entregables

Se conserva **17/22, 77 %**, del inventario anterior. Evidencia histórica: [documentación maestra](https://app.notion.com/p/43d9d35958f181589481d488df674e2d) y despliegue `dpl_w6rR9HicHaUe77HJvLNi3o2qKyeC`. Los estados anteriores no representan una nueva auditoría legal o móvil en esta fase. WP1 agrega dependencias y no aumenta el porcentaje por tener código sin publicar.

| # | Entregable original | Estado / evidencia |
| --- | --- | --- |
| 1 | Dominio y acceso Aurora aislado | Comprobado anteriormente; Notion y pruebas de acceso |
| 2 | Identidad e inicio adaptable | Comprobado anteriormente; capturas en Notion |
| 3 | Cartera de candidatos | Comprobado anteriormente; CRUD y pruebas |
| 4 | Vacantes | Comprobado anteriormente; CRUD y pruebas |
| 5 | Registro y seguimiento de estudios | Comprobado anteriormente; no equivale a ejecutar instrumentos |
| 6 | Personas y expediente administrativo | Comprobado anteriormente; no implica fusión ARIA |
| 7 | Jornadas con historial | Comprobado anteriormente; sincronización nueva verificada en Supabase con rollback, aún sin uso operativo |
| 8 | Casos | Comprobado anteriormente |
| 9 | Documentos privados | Comprobado anteriormente |
| 10 | Configuración desde la web | Comprobado anteriormente; configuración WP1 publicada y abierta con sesión real |
| 11 | Formatos personalizados | Comprobado anteriormente; 36 bases, sin validación universal |
| 12 | Calculadora de horas extraordinarias | Comprobada en alcance anterior; nueva revisión jurídica corresponde a Fase 3 |
| 13 | Asistente Aurora | Comprobado anteriormente |
| 14 | PWA instalable | Publicada anteriormente; instalación en teléfono real no verificada |
| 15 | Protocolo y preparación de expediente | Comprobado anteriormente |
| 16 | PDF / Word y selección de ámbito | Comprobado anteriormente; seleccionar estado no adapta cláusulas automáticamente |
| 17 | Consejo y novedades | Comprobado anteriormente |
| 18 | Entrega real de expediente por correo | No verificada |
| 19 | Corpus exhaustivo y validación por jurisdicción | No verificado; catálogo parcial disponible |
| 20 | Directorio y procesos completos de conciliación | No verificado |
| 21 | Búsqueda externa de candidatos | No verificada; Fase 2 no iniciada |
| 22 | Estudios con proveedores/instrumentos autorizados | No verificado |
