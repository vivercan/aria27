# AURORA RH · aceptación real con sesiones temporales

Este flujo usa el ejecutor existente de GitHub Actions y la aplicación publicada. No instala servicios adicionales ni cambia producción por sí solo. El workflow está inicialmente limitado a workflow_dispatch; activar su ejecución requiere una acción expresa del operador.

## Acceso y alcance

El runner crea cuatro identidades sintéticas en memoria de configuración privada y tres tokens por identidad: uno para RH, otro para biblioteca y otro para la interfaz. Sólo muestra UUID, nombres sintéticos, vencimiento y huellas SHA-256 en los nombres de pasos QA_META/QA_ADMIN/QA_PEER/QA_VIEWER/QA_FOREIGN.

El operador crea dos empresas y cuatro cuentas exclusivamente sintéticas a partir de esos metadatos. Debe usar el password_placeholder exacto en password_hash, y credential_version exacto en las doce sesiones. Ese placeholder no es un hash de contraseña válido: no habilita inicio de sesión con contraseña. Las sesiones deben expirar como máximo en expires_at, 30 minutos desde la preparación. No reactivar cuentas anteriores ni reutilizar tokens.

Los nombres de empresas deben ser:
- QA AURORA 50 <run_id> principal
- QA AURORA 50 <run_id> externa

Admin, peer y viewer comparten la primera empresa; foreign pertenece a la segunda. Roles: admin/editor/viewer/admin, respectivamente. Antes de escribir, el runner comprueba las identidades, roles y empresa reales con las APIs autenticadas. Espera como máximo cinco minutos a que el operador termine la provisión. No requiere ni prueba login por contraseña en este modo.

## Comprobaciones

- Scripts RH/biblioteca existentes conservan intacto su modo de contraseña. El modo temporal exige --allow-temporary-sessions, archivo con permisos 0600 y origen https://aurora.jjcrm27.com.
- RH crea y conserva candidatos, vacantes, citas, documentos y expedientes sintéticos; verifica aislamiento, permisos, borradores, idempotencia, originales, versiones y ZIP superior a 4.5 MB.
- Biblioteca prueba originales reales existentes; no crea documentos oficiales. Comprueba los cuatro originales incorporados por cron por relectura y SHA-256, separación extracción/calidad, favoritos privados y asignaciones internas. La ausencia de dos versiones reales o de original pendiente sigue bloqueada y no se transforma en éxito.
- Playwright usa APIs reales. La cola CV usa dos archivos TXT sintéticos. Se comprueba comparación, consentimiento y conservación; formato PDF paginado; teclado/foco; descarga en navegador de dos originales legales con índice, procedencia, estado y huellas. Los tamaños móvil/tableta son simulados.
- La pérdida de respuesta sólo se induce en fixture local. Se omite expresamente esa prueba en producción.
- El paso de cierre de sesión de cada proyecto UI se difiere al cierre final porque comparte una sesión de suite. No se afirma que el flujo de contraseña se haya probado.

## Evidencia y cierre

Trace y vídeo están desactivados en modo QA. No se guarda HAR ni storageState. El artefacto contiene exclusivamente reportes sanitizados y capturas/adjuntos JSON seleccionados. Antes de exportarlo se busca cada token efímero en todos los archivos seleccionados. Si aparece uno se bloquea la exportación. No se exportan configuración, originales, HTML de trazas, cookies ni cuerpos HTTP.

El cierre final envía logout para las doce sesiones y comprueba rechazo HTTP 401. Aun si una prueba falla, el workflow intenta cerrar sesiones y elimina los cinco archivos de configuración propios del runner. El operador debe además desactivar las cuatro cuentas y las dos empresas y revocar cualquier sesión residual por sus UUID exactos. Los datos y originales sintéticos se conservan.

Un workflow sin fallos no significa 50/50: el resumen mantiene pruebas bloqueadas, omisiones expresas, resultados API/UI y falta de prueba física por separado.
