# AURORA RH · bloque de operación y expedientes (26–43)

Corte de implementación: 27 de diciembre de 2026, Ciudad de México. Base revisada: `8e770b7a94f65470df61813b362b38f653589da9`.

Estado general: **en curso**. El código y las pruebas locales están preparados. El coordinador confirmó la aplicación de `20261228044128_aurora_operations.sql` en Supabase; ese archivo está congelado. La publicación del frontend/API, su recorrido autenticado real y los dispositivos físicos se verifican por separado. No se marca ninguna mejora terminada sólo por compilar.

## Registro por mejora

| N.º | Situación inicial | Cambio y resultado verificable | Prueba y estado actual |
|---|---|---|---|
| 26 | Captura sin aviso de contactos repetidos. | Coincidencias de correo/teléfono normalizados dentro de la empresa, excluyendo el registro actual. Aviso al capturar o importar. No une personas. | SQL aislado y API: empresa ajena excluida; sin escrituras. En curso: falta comprobar interfaz publicada. |
| 27 | Importador de un CV por apertura. | Cola secuencial de hasta 20 archivos, 4 MB cada uno; lectura, revisión, guardado u omisión individual. UUID estable por candidato y original. | Regresión extractor y reintentos API. En curso: probar cola real publicada. Los archivos pendientes permanecen sólo en memoria de la pestaña. |
| 28 | Texto extraído en un desplegable. | Original PDF paginado o imagen al lado de campos; DOCX/TXT muestran texto extraído y enlace a la copia original. | Visor compartido con biblioteca; extractor existente probado. En curso: revisión visual del PDF/imagen publicado. Word conserva enlace al original; no reproduce su diseño dentro de Aurora. |
| 29 | Tabla filtrable de candidatos. | Tablero por etapa/vacante con movimientos manuales, revisión optimista y número de registros cargados visible. | API rechaza revisión antigua y responsable ajeno. En curso: recorrido autenticado publicado. |
| 30 | Sin fecha observada de entrada en etapa. | Trigger registra entrada en altas/cambios futuros; muestra días naturales en México y próximo seguimiento. | SQL comprueba que no inventa antigüedad histórica ni acepta fecha cliente. En curso: interfaz/producción. |
| 31 | Inicio sin lista de asuntos. | Lista compacta de hoy y vencidos; abre registros autorizados. | SQL de atención por empresa y API preparada. En curso: comprobación visual y autenticada. |
| 32 | Fechas repartidas entre pantallas. | Atención reúne vencidos, hoy y próximos siete días de candidatos, casos, evaluaciones, documentos y agenda. | SQL excluye otras empresas y originales sustituidos. En curso: datos sintéticos en producción. |
| 33 | Sin agenda interna. | Entrevistas, evaluaciones y seguimientos con inicio/final, estado y vínculos; horario de Ciudad de México y paginación. | SQL FKs, API/validación; creación idempotente. En curso: interfaz publicada. |
| 34 | Sin responsable por cuenta en candidato/vacante. | Asignación a cuentas activas de la misma empresa. | API comprueba cuenta activa/empresa y FK compuesta impide cruce. En curso: recorrido publicado. Requiere que existan cuentas de responsables. |
| 35 | Sin aviso interno de seguimiento vencido. | Atención etiqueta vencidos y se actualiza cada minuto mientras está abierta. | Consulta SQL sintética; ningún envío externo añadido. En curso: comprobación real. |
| 36 | Sin lista estructurada por vacante. | Hasta 40 requisitos de documento, sin duplicados; presencia comparada con tipos de los archivos cargados del candidato. | Validación/checklist unitarios. En curso: UI. Presencia no acredita autenticidad; lista puede ser parcial si aún faltan archivos por cargar. |
| 37 | Sin vencimiento de archivo. | Fecha por versión y aviso en Atención; se excluyen originales que ya tienen sucesor. | SQL + validación API. En curso: comprobación real publicada. |
| 38 | Archivos independientes sin cadena. | Nueva versión conserva bytes, relación e historial lineal; originales descargables. | SQL real: rechaza ramificaciones, otro expediente/empresa y modificación de ubicación/huella. En curso: recorrido publicado. |
| 39 | Informe PDF/Word sin bytes originales. | ZIP de expediente de candidato y sus estudios: índice CSV, informe, originales y huellas. Hasta 50 archivos/32 MB; respuesta transmitida por bloques. | API ZIP: integridad, archivos ausentes, ámbito, viewer y rechazo de cortes parciales. Informe Word si el PDF no representa caracteres. En curso: ZIP real >4.5 MB pendiente de script. Alcance actual: candidatos y sus estudios. |
| 40 | Vista de texto antes de descargar formato. | Vista previa PDF con páginas usando el mismo generador; se invalida al cambiar campos. | Integración visor y typecheck. En curso: recorrido visual publicado. |
| 41 | Capturas principales sólo en memoria. | Borradores privados en servidor de candidatos, vacantes, personas, casos, evaluaciones y jornadas; recuperación explícita y revisión optimista. | SQL/API: empresa + principal servidor, otro usuario no lo ve, conflicto de revisiones. En curso: navegador real. La agenda, plantillas y revisión legal tienen advertencia de salida; no usan este almacén de borradores. |
| 42 | Cierre de captura sin advertencia. | Guardia de pestaña y navegación interna; editor principal, CV, subida, agenda, seguimiento, requisitos, vencimiento y formatos. La biblioteca reutiliza la misma guardia. | Lint/typecheck y rutas de cierre revisadas. En curso: teclado/Escape/navegación real. |
| 43 | UUID de reintento limitado a CV; subida podía eliminar bytes tras fallo ambiguo de base. | UUID en todas las altas principales, lectura de confirmación tras respuesta perdida, reintento de archivo por huella y conservación ante commit incierto. Borrador también relee su confirmación. | Pruebas de red simulada: estado confirmado frente a incierto; no segundo registro, no borrado de original comprometido. En curso: interrupción real controlada. |

## Evidencia local

`49` pruebas enfocadas pasaron (35 nuevas y 14 regresiones existentes):

```sh
npx vitest run tests/aurora-operations.test.ts tests/aurora-operations-database.test.ts tests/aurora-operations-api.test.ts tests/aurora-operation-recovery.test.ts tests/aurora-dossier-archive.test.ts tests/aurora-document-recovery.test.ts tests/aurora-dossier-api.test.ts tests/aurora-cv.test.ts
```

La prueba PGlite ejecuta las migraciones reales de base y la migración RH en PostgreSQL aislado con datos sintéticos, sin usar la base de producción. Lint de archivos propios y `git diff --check`: sin errores. El coordinador ejecutará typecheck/build y CI del conjunto, porque los otros bloques se modifican simultáneamente.

## Continuación exacta y aceptación real

1. Publicar el conjunto tras las comprobaciones globales. Aplicación: https://aurora.jjcrm27.com/aurora-rh.
2. Ejecutar `scripts/aurora/smoke-50.py` con el archivo privado de cuatro cuentas sintéticas preparado por el coordinador. No colocar ese archivo en Git. El script usa login normal, cookies restringidas al origen, limita ritmo y guarda un reporte sin contraseñas, cookies ni respuestas completas.
3. El smoke comprueba empresas/roles, responsables, duplicados, agenda, borradores privados y conflictos, versiones/vencimientos, ZIP/índice/huellas y transmisión >4.5 MB con dos TXT sintéticos de 3 MB. El script no borra registros y cierra únicamente sus sesiones. El coordinador desactiva espacios/cuentas de QA al terminar.
4. Verificar interfaz publicada: cola CV, recuperación de borrador, visor, formato previo, tablero, Inicio, dispositivos simulados y navegación de teclado. Capturar evidencia. Una simulación móvil no cuenta como teléfono físico.
5. Actualizar el control maestro con el resultado real de cada mejora; conservar como en curso lo no comprobado.

Pruebas locales del smoke: `python3 scripts/aurora/test_smoke_50.py` → 6 aprobadas (HTTP/cookies localhost, redirección ajena bloqueada, ZIP de 6 MB, multipart, confidencialidad del reporte y cuentas de prueba coherentes).

## Guía breve de operación y verificación

Usar cuentas y expedientes sintéticos dentro de **QA AURORA 50 principal**. Para comprobar aislamiento, usar **QA AURORA 50 externa**. Los nombres no otorgan permisos: se comprueban los UUID de empresa y cuenta. El administrador, editor y visor de la empresa principal deben ser tres cuentas distintas y activas; la empresa externa usa otro administrador. Los usuarios `qa50_*` cumplen el contrato.

- **Pendientes:** abrir Inicio y revisar Atención hoy. En Agenda y seguimiento, consultar vencidos y próximos siete días; abrir un asunto para comprobar su expediente. La consulta se actualiza cada minuto mientras permanece abierta.
- **Candidatos:** abrir Candidatos → Ver tablero por etapa y vacante. Elegir vacante y usar Mover / seguimiento; guardar etapa, responsable y fecha. Comprobar la nueva fecha en Atención. La antigüedad histórica sin dato debe verse como desconocida.
- **CV:** cargar dos archivos sintéticos en la misma selección. Revisar el original al lado de los campos, corregirlos y confirmar cada incorporación. El siguiente archivo empieza después del guardado u omisión. Reabrir los candidatos y sus originales. Cerrar la pestaña no conserva archivos pendientes de esta cola.
- **Agenda y requisitos:** crear entrevista, vincular candidato/vacante y asignar responsable activo. Modificar su estado de manera manual. En la misma sección, seleccionar una vacante y registrar sus tipos de documento, uno por línea. Usar esos mismos tipos al subir archivos.
- **Versiones:** en Documentos → Versiones y vencimiento, consultar el original y añadir su sucesor. Comprobar que ambos descargan, conservan el expediente y tienen historial; editar el vencimiento. Atención debe usar el vencimiento de la versión vigente.
- **Expediente ZIP:** abrir candidato → Protocolo y expediente → ZIP con informe y originales. Comprobar índice y archivos. El sistema rechaza un corte truncado, más de 50 originales, más de 32 MB o una huella que no coincida. Una cuenta de consulta puede exportar los documentos de su empresa, pero no modificar sus registros.
- **Formatos:** completar un formato y abrir Vista previa PDF paginada. Revisar varias páginas. Cambiar un campo invalida esa vista; regenerarla antes de descargar la nueva captura.
- **Borradores:** modificar una captura principal, esperar el aviso de guardado privado, cerrar y volver a abrirla. Elegir Recuperar captura. Abrir la misma captura desde otro usuario: ese borrador no debe aparecer. Editar desde dos ventanas debe producir un conflicto de revisión, no una mezcla silenciosa.
- **Cierre e interrupciones:** comprobar la advertencia al abandonar un formulario modificado y la recuperación de foco al cerrar con Escape. Para una interrupción controlada, confirmar después el registro existente con su UUID; una respuesta perdida no permite concluir por sí sola que falló el guardado. No declarar este ensayo real aprobado a partir de la prueba unitaria.
- **Salud:** abrir el panel cerrado en Inicio. La cuenta de consulta ve aplicación y biblioteca; el administrador también ve el estado de respaldos. Los estados pendientes o parciales deben conservarse como tales. La frescura del respaldo se calcula con la fecha del corte de datos, no con el momento en que terminó la copia; ambas fechas se muestran por separado. Un fallo al consultar programación o restauración debe aparecer como no comprobado.

### Ejecución del smoke por el coordinador

```sh
python3 scripts/aurora/smoke-50.py \
  --credentials-file /ruta/privada/qa-aurora.json \
  --report docs/evidence/aurora-50/smoke-rh-production.json
```

Contrato del archivo privado: `base_url`, `run_id` y `users.admin`, `users.peer`, `users.viewer`, `users.foreign`; cada usuario contiene `username`, `password`, `id` y `workspace_id`. Roles esperados: administrador, editor, visor y administrador externo, respectivamente. `run_id` debe tener entre 8 y 100 caracteres de letras, números, punto, guion o guion bajo, por ejemplo `aurora50-20261227-r1`.

El script verifica la empresa y los UUID de las cuentas mediante la API antes de crear registros. Espera al menos un segundo entre lecturas y 1.5 segundos tras escrituras, tiene un tiempo máximo de 90 segundos por solicitud y conserva avance del reporte después de cada comprobación. Los errores registran códigos y estados HTTP, nunca contraseñas, cookies ni cuerpos completos. Bloquea redirecciones fuera del origen y mantiene las cookies en memoria.

La salida `pass` requiere que no haya pruebas fallidas ni bloqueadas. El smoke no sustituye la comprobación de interfaz, recuperación de foco, navegación de teclado, pantallas simuladas ni dispositivos físicos. Al concluir, el coordinador debe desactivar los espacios/cuentas de QA y revocar cualquier otra sesión temporal; los registros sintéticos se conservan identificados, sin borrar expedientes.
