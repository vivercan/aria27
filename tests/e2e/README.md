# Recorridos de interfaz de Aurora

Estos archivos **preparan pruebas reproducibles**. Su presencia, TypeScript o un fixture aprobado no acreditan operación en producción ni un dispositivo físico.

La configuración de Playwright define los proyectos de escritorio (1440), celular simulado (390) y tableta simulada (820). Los specs contienen cinco pruebas por proyecto; no duplican las dimensiones dentro de los archivos. La prueba de pérdida de respuesta se ejecuta únicamente en fixture y se omite explícitamente en QA.

## Fixture local explícito

```sh
AURORA_E2E_MODE=fixture AURORA_E2E_URL=http://127.0.0.1:3100 npx playwright test
```

Se usa la aplicación construida y sus componentes reales, pero todas las rutas `/api/**` del navegador están interceptadas con datos sintéticos. El fixture sólo admite HTTP en localhost/127.0.0.1/loopback IPv6 y rechaza las APIs no previstas. Nunca envía mutaciones al backend. Genera un PDF sintético real de dos páginas para ejercitar el motor PDF y la navegación. Un fixture no prueba autenticación del servidor, permisos de base de datos, integraciones, cron, respaldos ni datos reales.

## QA con respuestas reales

Establecer mediante secretos del entorno, sin incluirlos en comandos registrados ni reportes:

- `AURORA_E2E_MODE=qa`
- `AURORA_E2E_URL`: aplicación del entorno que aloja la empresa sintética.
- `AURORA_E2E_USERNAME`: cuenta administradora cuyo usuario empieza por `qa50_`.
- `AURORA_E2E_PASSWORD`: contraseña sintética temporal.

Antes de crear registros se verifica que la empresa activa devuelta por `/api/aurora/accounts` tenga nombre `QA AURORA 50` o empiece por `QA AURORA 50 `. No se permite ejecutar las capturas con una cuenta cotidiana. Las lecturas reales se espacian para respetar el límite existente; sus respuestas no se sustituyen por mocks.

Los candidatos llevan una marca única de ejecución en nombre y fuente. Las citas la llevan en título y notas. Al finalizar, sólo el candidato creado por esa ejecución se archiva, después de comprobar su marca; sólo su cita se cancela. No se borran filas, archivos, cuentas ni empresas. Los IDs quedan adjuntos en `synthetic-records.json`. El operador debe suspender al concluir las cuentas/empresa/sesiones temporales que habilitó para QA.

El favorito de biblioteca se devuelve a su estado inicial. No se modifican documentos oficiales, revisiones jurídicas, conexiones, contraseñas ni configuración. No se accionan envíos de correo, búsquedas externas, cámaras, biométricos, servicios de IA ni operaciones de pago.

## Cobertura

1. Inicio de sesión, navegación por **todas las secciones disponibles para esa cuenta**, ausencia de errores de JavaScript/API, control de desbordamiento horizontal de la página y cierre de sesión. El acceso individual no ofrece Biométricos; el fixture de acceso legado sí lo recorre sin activar hardware.
2. Alta y edición de candidato, foco inicial/restaurado, ciclos de Tab y Mayús+Tab con límites comprobados, advertencia al salir con cambios y borrador confirmado. Cierra la captura, la reabre y recupera sus valores antes de guardarlos; después mueve la etapa y registra seguimiento y cita interna. Los datos son sintéticos.
3. Filtros combinados de biblioteca, favorito privado, acceso directo autenticado, calidad/versiones, visor PDF y vista previa paginada de formato. Si el PDF real seleccionado sólo tiene una página, el reporte lo indica; la navegación a una segunda página se cubre con el PDF de fixture.
4. Cola de dos CV TXT sintéticos: extracción local real, comparación de original y campos, corrección manual, consentimiento obligatorio por archivo, guardado del primero y omisión del segundo. Comprueba un candidato y un original con nombre, tamaño y SHA-256 esperados; el fixture interpreta el multipart TXT sin acceder al almacenamiento. En QA archiva sólo el candidato marcado de esa ejecución y conserva su original sintético, sin borrarlo. Los IDs y el resultado de la limpieza quedan en `synthetic-cv-records.json`.
5. Interrupción local después de guardar: una opción explícita del fixture conserva la fila del candidato y corta su primera respuesta POST. La interfaz debe consultar el mismo ID, confirmar el guardado y mostrar exactamente una fila, sin un segundo POST. `interrupted-save.json` registra el alcance simulado y los conteos. No se induce ninguna interrupción sobre QA o producción.

Cada sección deja una captura con modo y proyecto en el nombre. `section-coverage.json` registra la lista recorrida y `physical_device: false`. Las anotaciones del reporte distinguen `LOCAL FIXTURE UI` de `REAL QA WORKSPACE`.

No basta con que la prueba termine: revisar también capturas y fallos/limitaciones. La prueba de restauración, el aislamiento de base de datos y la ejecución diaria se comprueban mediante sus pruebas especializadas, no con estos mocks.

## Estado de este corte

Autoría completada; TypeScript y ESLint comprobados sin ejecutar navegador. La ejecución de Playwright y la evidencia de CI/QA quedan a cargo de la integración. Ninguna comprobación descrita aquí se presenta todavía como aprobada en navegador.
