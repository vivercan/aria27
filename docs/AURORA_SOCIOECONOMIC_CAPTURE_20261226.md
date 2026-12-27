# AURORA RH · Captura socioeconómica por apartados

Fecha local: 26 de diciembre de 2026, America/Mexico_City.

## Comportamiento

El estudio socioeconómico ahora admite un cuestionario opcional y versionado con ocho apartados: identidad y contacto, residencia y traslado, trayectoria laboral, formación, ingresos, egresos, referencias autorizadas y documentación. Se identifica el propósito, el medio de captura y la fecha. Cada apartado conserva dato, fuente, estado aportado y fecha de cotejo. Las diferencias, el seguimiento y las interpretaciones se registran por separado.

El formulario se comparte con la práctica aislada. Los ejemplos son ficticios y se identifican como SIMULACIÓN. El cuestionario se incluye en el expediente PDF/Word y en CSV; solo entra al borrador de correo cuando el usuario selecciona expresamente el resultado correspondiente. No se envió correo durante esta entrega.

Se pueden guardar apartados pendientes. Para marcar el estudio como completado, los ocho deben estar registrados o tener un motivo de exclusión. Declarado y cotejado requieren fuente; cotejado requiere fecha. Las fechas de captura/cotejo deben estar entre la autorización registrada y el día actual de México. La captura no recaba por sí sola el consentimiento.

Los estudios anteriores siguen funcionando sin cuestionario. Una edición de un cliente anterior que omite el campo no lo borra. Retirarlo en la interfaz exige confirmación y guardar el estudio; en la API se envía null explícitamente. Se mantiene la protección de edición concurrente.

## Datos y despliegue

- Migración aditiva: `supabase/migrations/20261227002103_aurora_socioeconomic_intake.sql`.
- Proyecto: `aria27`, referencia `yhylkvpynzyorqortbkk`.
- Columna nullable JSONB `public.aurora_evaluations.socioeconomic`; versión 1, ocho apartados y límite de 192 KiB. La API aplica la validación detallada de contenido, fechas y estados.
- Migración aplicada el 27/12/2026 UTC, todavía 26/12 en México, versión remota `20261227002103`.
- La primera aplicación falló por precedencia de operadores JSONB. Se confirmó que no había columna creada, se corrigieron los paréntesis y la aplicación completa terminó correctamente.
- RLS sigue habilitado. Anon y authenticated no tienen SELECT sobre la tabla; service_role conserva UPDATE. No se modificaron políticas, grants ni otras tablas operativas.
- Auditoría existente: actor y operación. No conserva versiones completas anteriores de cada cuestionario; no equivale a auditoría individual porque el acceso Aurora sigue siendo compartido.

## Evidencia automática y de base de datos

| Comprobación | Resultado observado |
| --- | --- |
| Vitest, toda la aplicación | 766/766, 70 archivos; ejecución local con dos workers |
| `tests/aurora-socioeconomic.test.ts` | 17/17: estructura, fuentes, fechas, completitud, compatibilidad, simulación, cancelación, PDF/Word reales y selección para borrador |
| `tests/aurora-socioeconomic-api.test.ts` | 8/8: sesión, origen, actor de servidor, persistencia simulada, conflicto, omisión/null y rechazo de captura incompleta |
| SQL real en Supabase | 11 comprobaciones aprobadas: ida/vuelta JSON, campo omitido, fecha de edición, conflicto, versión, sección, tipo, tamaño, null explícito, auditoría y permisos |
| Limpieza SQL | ROLLBACK; cero candidatos y estudios ficticios persistidos. Conteo operativo después de la prueba: cero evaluaciones, cero cuestionarios |
| TypeScript y lint global | Aprobados; lint global con 0 errores y 539 advertencias. Los archivos nuevos pasan el análisis dirigido |
| Python FaceID | 11/11, sin modificar el servicio facial |

Prueba reproducible: `tests/sql/aurora-socioeconomic-rollback.sql`. La API se prueba con dependencias simuladas; la prueba SQL sí usa la base desplegada. Juntas no sustituyen el recorrido autenticado completo del navegador.

Comandos:

```bash
npm run typecheck
npm run lint
npm test -- --maxWorkers=2 --minWorkers=1
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -p 'test_aurora_faceid_rotation.py' -v
npm run build
```

## Límites y riesgos que siguen abiertos

- No es una investigación automática, evaluación psicométrica ni dictamen. No consulta registros, burós o proveedores, ni produce puntuación, capacidad de crédito o recomendación de contratación.
- El proveedor de estudios y su documentación siguen sin identificar. No se inventó un conector ni una licencia.
- La recepción y cotejo de originales corresponde al responsable. Ningún texto se marca revisado por abogado.
- Recorrido autenticado completo y uso en teléfono físico requieren su evidencia propia. No se infieren de los tests locales.
- El chequeo de seguridad del proyecto compartido reportó cinco tablas ajenas a esta entrega sin RLS, cinco vistas SECURITY DEFINER, once funciones ejecutables por anon y once por authenticated, quince funciones con search_path mutable y protección de contraseñas filtradas desactivada. No se alteraron estos componentes de ARIA como parte de una migración de captura. El chequeo no señaló aurora_evaluations en estos hallazgos.
- Referencias para los hallazgos: [RLS](https://supabase.com/docs/guides/database/database-linter?lint=0013_rls_disabled_in_public), [vistas](https://supabase.com/docs/guides/database/database-linter?lint=0010_security_definer_view), [funciones públicas](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable), [funciones autenticadas](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable), [search_path](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable), [contraseñas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

Los resultados de CI, preview y publicación se documentarán en el PR y en la página maestra de Notion al finalizar su comprobación. Esta entrega no cambia la calificación del producto completo a 100 %.
