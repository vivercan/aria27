# Fase 1 — ARIA, asistencias, acceso y lector biométrico

**Estado: WP1 publicado, conexión facial protegida activa y corte de accesos heredados comprobado. Las pruebas físicas siguen pendientes.**

Fecha de corte: 21 de diciembre de 2026, America/Mexico_City. Base de código: `85a53b4cdfa63069ec4f5973e0a74512a581db76`. Publicación de código: `8096fe7a8f89d9c281e4123d8a146985cb1128b7`, [PR 169](https://github.com/vivercan/aria27/pull/169).

## Publicación comprobada

Vercel confirmó READY para `dpl_9LbmsAZzEyxiinAjqN8KpzUj7DVE`, con los dominios `aurora.jjcrm27.com` y `aria.jjcrm27.com` asignados. Se comprobó el acceso con la cuenta Aurora, el módulo Biométricos, la apertura de la configuración facial y el regreso a Inicio. Las API de configuración facial y asistencias responden 200 con sesión, 401 sin sesión y rechazan un origen ajeno con 403. La sesión usada por las pruebas HTTP se cerró al finalizar.

GitHub Actions ya quedó desbloqueado después de la actualización de pago indicada por Juan. La [ejecución 50915026738](https://github.com/vivercan/aria27/actions/runs/50915026738), commit `3537bdbe0d9d69f5f2a470a501c9a2b9f56edd67`, terminó SUCCESS: lint con cero errores y 534 advertencias, TypeScript, 684 pruebas en 62 archivos y compilación de 252 páginas. El bloqueo de la ejecución anterior es histórico; esta comprobación no certifica el saldo de facturación.

El firewall **aria-faceid-protected** ya está creado y aplicado al droplet existente. ID `1b73db30-8453-453a-bc41-dd2d7d9ea459`; DigitalOcean devuelve `succeeded`, sin cambios pendientes. Permite TCP 22/80/443, UDP 443 e ICMP desde IPv4/IPv6; salida TCP/UDP/ICMP. El puerto 8000 queda fuera de las reglas entrantes permitidas. HTTPS sigue respondiendo 200. La prueba externa a 8000 agotó el tiempo: es consistente con el cierre, pero no constituye evidencia independiente de su causa. La evidencia de aplicación proviene del plano de control de DigitalOcean.

El conector conserva alcance OAuth `read` y rechazó la escritura con 403. El firewall se creó mediante el panel autenticado ya autorizado. El propietario renovó la clave desde la sesión administrativa existente y la guardó en Aurora. La API autenticada comprobó la conexión nueva y activó FaceID. Caddy se recargó después de validar la configuración y comparar el archivo activo con el respaldo privado. No se crearon servicios de cómputo ni recursos de pago.

### Corte facial comprobado el 21 de diciembre

- Renovación administrativa confirmada a las 18:24 (America/Mexico_City); clave distinta, mismo modelo FaceID27, una persona y cinco imágenes antes y después. El procedimiento alternativo de consola no ejecutó ninguna renovación.
- Guardado en Vault comprobado a las 18:33:56; activación a las 18:37:48 mediante `/api/aurora/faceid`, después de verificar contraseña y respuesta del proveedor. La sesión HTTP temporal se cerró. La pantalla muestra **ACTIVO**.
- Las claves presentes en las dos páginas heredadas devolvieron HTTP 404 en `/api/v1/recognition/subjects/`, después de comprobar que la conexión nueva funciona. No se imprimieron claves ni cuerpos de error del proveedor.
- `/checador.html` y `/enroll.html` responden 307 hacia `https://aurora.jjcrm27.com/aurora-rh/checador`. Caddy sigue activo; recarga con código 0, sin reinicio. Configuración final SHA-256: `f1c874f8826e27e6ada5f215cc529e10afb222394e4db714540335887d2704fd`.
- CompreFace y la página de Aurora responden 200; la API facial sin sesión responde 401. El RPC heredado ya no permite ejecución a `anon` ni `authenticated`; `service_role` conserva acceso. RLS está activo en `face_enrollments`, sin lectura anónima ni inserción por `authenticated`.
- Se conserva una fila de enrolamiento de ARIA. No se crearon asistencias ni altas durante este corte. Sincronizador y sincronización automática apagados; cero empleados vinculados y cero operaciones faciales de Aurora.

Esta comprobación cubre configuración, credencial, permisos y rutas. No acredita reconocimiento con cámara, entrada/salida real, instalación móvil, WebAuthn, SMTP, adaptadores físicos ni una auditoría exhaustiva de todos los bundles o despliegues históricos.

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
| Puerta de calidad de CI | Node 24, `npm ci`, lint bloqueante; ejecución 50915026738 SUCCESS después de corregir el pago |
| Análisis sintáctico SQL / PL/pgSQL | Migración y prueba de integración analizadas con pglast; no equivale a ejecutar contra la base |
| Migraciones en Supabase | Aplicadas: `20261221221131` (asistencias) y `20261221221136` (FaceID); integración y FaceID inicialmente apagados |
| Doble sincronización contra datos reales | PASS en Supabase: sin duplicados; conserva correcciones manuales y reporta conflictos. Todo el ensayo terminó en ROLLBACK |
| Webhook desplegado | No verificado; pruebas unitarias de firma, rechazo, duplicado y conflicto aprobadas |
| Rotación de la credencial FaceID | Completada por el propietario; conexión nueva comprobada, claves heredadas rechazadas y colección conservada |
| Rutas FaceID compiladas | Inicio 200, API sin sesión 401 y origen ajeno 403 con configuración ficticia local |
| WebAuthn en teléfono/lector real | No verificado |
| Recuperación por SMTP | Código preparado, apagado por defecto; falta comprobar recepción |
| Producción | WP1 READY; FaceID activo, páginas antiguas redirigidas y acceso anónimo revocado; sincronizador apagado |

Las pruebas HTTP del webhook utilizan un doble de la base de datos. La persistencia, los reintentos y los permisos se comprobaron con las dos pruebas SQL de rollback en Supabase. No se ha ejecutado una prueba de carga concurrente con múltiples clientes. No se ha usado un emulador para afirmar una prueba biométrica física.

Evidencia resumida reproducible: [aurora-wp1-2026-12-21.json](evidence/aurora-wp1-2026-12-21.json).

## Servidor FaceID localizado

La API de la cuenta conectada y el panel confirmaron `aria-faceid`, ID `596934195`, activo en `nyc1`, con IP pública `104.248.119.60`. Panel: https://cloud.digitalocean.com/droplets/596934195. La conexión de DigitalOcean ya está disponible; el bloqueo HTTP 403 observado anteriormente en otro navegador no describe este acceso actual.

Inicialmente Web Console no respondió. Después de la intervención de Juan respondió a `pwd` y al inventario de solo lectura. La herramienta conectada identifica el droplet; las consultas administrativas y la recarga posterior de Caddy se realizaron en la consola web del propietario. El inventario inicial no cambió el servicio ni su credencial; el corte posterior se documenta arriba.

`scripts/aurora/inspect-faceid-host.py` informa nombres de servicios relevantes, puertos TCP, directorios de instalación y presencia de directivas del proxy. No imprime archivos de configuración, cabeceras, credenciales, registros, expedientes ni material biométrico. No instala componentes, no modifica archivos, no reinicia servicios y no ejecuta Docker. Su sintaxis y cinco comprobaciones locales de salida limitada fueron aprobadas. Se ejecutó en el droplet mediante Python, sin guardar allí un archivo.

Hallazgos verificados:

- Servicio `caddy.service`; `/etc/caddy/Caddyfile` dirige `104.248.119.60.nip.io` a `localhost:8000`.
- Instalación en `/opt/compreface`; la composición existente declara los componentes de CompreFace y el volumen de PostgreSQL ya instalado. No se provisionó ningún componente.
- Juan inició sesión en la interfaz CompreFace 1.2.0. Se abrió `ARIA27 FaceID → FaceID27`. Dirección: https://104.248.119.60.nip.io/. No se creó ni clonó una aplicación.
- Puerto 8000 ligado a `0.0.0.0` y `[::]`; el puerto administrativo de Caddy, 2019, está ligado a `127.0.0.1`. El inventario inicial devolvió cero firewalls; ahora está aplicado `aria-faceid-protected` y no permite 8000. No se modificaron las reglas locales ni la escucha del proceso.
- `checador.html` llama a `/api/v1/recognition/recognize` con `x-api-key` y registra la asistencia mediante `registrar_checada_facial` en Supabase. `enroll.html` llama a `/api/v1/recognition/faces`, consulta empleados y registra `face_enrollments` directamente. La revisión ocultó valores de claves, JWT e identificadores; no se consultaron imágenes ni plantillas biométricas.

La versión oficial 1.2.0 tiene una operación administrativa para renovar la clave del modelo, conservando el modelo existente: [ModelController](https://github.com/exadel-inc/CompreFace/blob/v1.2.0/java/admin/src/main/java/com/exadel/frs/controller/ModelController.java) y [ModelService](https://github.com/exadel-inc/CompreFace/blob/v1.2.0/java/admin/src/main/java/com/exadel/frs/service/ModelService.java), referencia `d3a324aff0504b010c9f076e9a43a1fd6a50cc5c`. El propietario la invocó una vez desde Swagger con su sesión administrativa; se comprobó la conservación del modelo y los recuentos.

El acceso autenticado del checador y enrolamiento está publicado y activo, con clave renovada en Vault y redirecciones comprobadas. El puerto directo está protegido por el firewall de DigitalOcean. La colección se conservó y se comprobó el rechazo de las claves anteriores sin imprimirlas. La prueba física sigue pendiente.

Se resolvieron los 224 errores generales. El lint completo termina con cero errores y 534 advertencias; TypeScript, las 684 pruebas y la compilación también terminan correctamente.

## FaceID protegido: publicado y activo

La ruta `/aurora-rh/checador` abre Biométricos después del acceso habitual de Aurora. El panel permite abrir cámara, marcar entrada/salida, agregar una foto al empleado de ARIA y guardar la conexión. Solicita cámara y ubicación al pulsar las acciones correspondientes. La credencial facial no forma parte del cliente.

El servidor restringe el proveedor al dominio HTTPS existente, impide redirecciones, limita tamaño/tiempo y elimina metadatos de imagen. Rechaza varias personas y coincidencias ambiguas; conserva el umbral 0.90 observado en el checador anterior. La identificación facial no es una prueba de vida. Se conservan las reglas de asistencia/geocerca de ARIA, incluyendo las incidencias cuando falta ubicación. La configuración compartida no identifica al operador individual.

El registro de asistencia recibe un UUID de solicitud; el RPC lo deduplica y serializa por empleado antes de invocar la función de ARIA. Las altas se reservan antes de la petición externa, requieren contraseña y referencia/fecha de consentimiento, y solo anuncian éxito después de escribir el registro de ARIA. Un resultado incierto queda para conciliación; no se borra una imagen del proveedor ni se repite automáticamente. La deduplicación y los permisos SQL pasaron la verificación transaccional. La concurrencia entre múltiples clientes y los equipos físicos aún requieren prueba real.

### Corte completado y validación física pendiente

1. **Completado:** calidad global, migraciones, pruebas SQL de rollback y publicación autenticada. La preparación mantuvo el servicio apagado hasta el corte explícito.
2. **Completado:** renovación por el propietario, guardado y comprobación en Vault; no se volvió a pulsar Execute. La aplicación no devuelve la clave.
3. **Completado:** activación protegida y revocación de permisos heredados, comprobadas mediante API, base de datos e interfaz.
4. **Completado:** firewall y redirecciones 307 de ambas páginas antiguas. Respaldo privado conservado y recarga de Caddy aprobada.
5. **Completado:** rechazo HTTP 404 de las claves heredadas y conservación del modelo, una persona y cinco imágenes.
6. **Pendiente:** prueba autorizada con cámara y entrada/salida real en ARIA, alta si corresponde y reintento deduplicado. La sincronización operativa requiere vínculos explícitos; sigue apagada. La revisión exhaustiva de bundles y despliegues históricos no forma parte de la evidencia obtenida.

Pausar FaceID mantiene el cierre del acceso anónimo. Si falla el corte, usar captura manual autorizada mientras se repara; no restaurar una clave pública ni permisos anónimos como reversión.


### Procedimiento del propietario preparado

En el servidor existente, `/root/aurora-faceid-cutover` tiene permisos 0700. Contiene el respaldo `Caddyfile.before`, su SHA-256 y `Caddyfile.prepared` (archivos 0600). La redirección pasó `caddy validate`; después se comparó el archivo activo con el respaldo, se instaló la configuración de forma atómica conservando propietario/permisos y se recargó Caddy. No volver a aplicar el respaldo como si fuera la configuración actual.

El procedimiento alternativo está en `scripts/aurora/rotate-faceid-owner.py`; copia idéntica preparada en ese directorio privado del servidor, SHA-256 `0bd35e139c4d5a6c0640392b1f9efc28d2ac483a77b3cc43ec5d1934f3323a3e`. No está programado ni se ejecuta al arrancar. **No se utilizó para este corte y no debe ejecutarse de nuevo para completarlo.** Se conserva como referencia para una futura ventana autorizada, con FaceID previamente pausado:

```bash
python3 /root/aurora-faceid-cutover/rotate-faceid-owner.py
```

Solicita el correo y contraseña propios de CompreFace, luego la contraseña de Aurora (entrada oculta), comprueba ambas sesiones y el modelo existente, y pide escribir `ROTAR` antes de la mutación. No cambia la contraseña de ninguna cuenta. Renueva solo la API key del modelo FaceID27, la guarda por la API autenticada de Aurora en Vault y comprueba el recuento y rechazo de la anterior. No muestra claves, no las guarda en archivos ni acepta destinos arbitrarios; HTTPS y certificados obligatorios, sin redirecciones ni reintentos de renovación. No instala paquetes, no ejecuta Docker, no consulta fotos, no crea asistencias ni activa el servicio.

Si el guardado se interrumpe después de confirmar, usar el mismo comando con `--resume` y confirmar `GUARDAR`. Consulta la clave actual con la cuenta administradora y vuelve a guardar sin renovar otra vez. En ese caso no declara haber comprobado el rechazo de una clave anterior que ya no tiene en memoria. La sesión temporal de Aurora se cierra al finalizar; si no se confirma ese cierre, informa que conserva su vencimiento normal.

El Swagger instalado anuncia su token URL como `http://localhost:8080/admin/oauth/token`; una consulta inicial devolvió 401. Tras iniciar sesión en la interfaz normal de CompreFace, Swagger utilizó la sesión existente y respondió 200. Esa fue la vía utilizada por el propietario para renovar una sola vez.

**Verificación del procedimiento alternativo:** 11 pruebas offline aprobadas, incluidas cancelación, gateway activo, respuesta incierta, conservación de colección, rechazo antiguo y recuperación sin segunda renovación; sintaxis Python y CI 50928085873 aprobadas. Su ejecución real no fue necesaria. La evidencia del corte real está al inicio; siguen pendientes las pruebas físicas.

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

La publicación y las dos migraciones de este corte ya se completaron. Los pasos siguientes se conservan como referencia operativa; no volver a aplicar migraciones registradas. La migración no se aplica al arrancar el servidor. GitHub Actions ya confirmó una ejecución completa aprobada después de corregir el pago.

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

- Firewall de DigitalOcean aplicado y CI de GitHub aprobado. La conexión OAuth sigue siendo de lectura; el panel autenticado permitió completar la protección de red.
- Corte técnico completado: clave renovada en Vault, gateway activo, permisos heredados revocados, páginas antiguas redirigidas y colección conservada. Falta verificar cámara y entrada/salida real.
- El rechazo de las claves antiguas está comprobado y las dos páginas ya no sirven el HTML anterior. Una revisión exhaustiva de bundles y despliegues históricos sigue sin acreditarse.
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
