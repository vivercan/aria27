# AURORA RH · Entrega del 27 de diciembre de 2026

## Cambios

- Empresas separadas en candidatos, personas, vacantes, estudios, jornadas, casos, archivos, historial, conversaciones, formatos y comunicaciones. Las relaciones también se validan por empresa en PostgreSQL.
- Usuarios individuales: administrador, editor y consulta. Activación o recuperación mediante enlace de un uso, válido 24 horas. Cambiar permiso o suspender revoca sesiones. No se envía correo automáticamente.
- La cuenta propietaria conserva acceso a su espacio y a la integración ARIA existente. Las cuentas individuales no acceden a FaceID, checador, passkeys ni recuperación de la cuenta propietaria.
- Captura de candidato desde PDF, DOCX, TXT, JPG o PNG, hasta 4 MB. PDF digital o reconocimiento OCR español; revisión humana antes de guardar. Herramientas y modelo servidos desde el propio dominio. Lectura de hasta 12 páginas y límites explícitos de tamaño; lectura parcial se señala.
- Reintentos de candidato/CV con referencia estable para evitar duplicación. Los documentos permanecen privados y se descargan con URL de corta duración.
- Búsqueda externa mediante consultas públicas a Google/Bing, registro manual de datos profesionales y procedencia. No es rastreo automático ni acceso a bases privadas. Incorporación a candidatos con fecha/referencia de autorización, conversión atómica y caducidad de perfiles a 90 días.
- Seguimiento institucional de IMSS, Infonavit y CFCRL y pendientes de proveedores. Responsable, estado, fecha y evidencia; exportación CSV. No se presenta como conexión API operativa.
- Exportación JSON por empresa: registros e inventario de documentos, sin contraseñas, sesiones o credenciales. No incluye bytes originales ni constituye un respaldo integral; tope interactivo 3 MB y 10,000 filas por sección. Si se excede, falla explícitamente sin entregar una copia parcial.
- Horas extra: informe PDF/Word con entradas, desglose, fundamento y pendientes de revisión; preparación de un caso desde el resultado. No amplía los supuestos legales ni calcula finiquitos automáticos.

## Verificación

- 792 pruebas Vitest pasaron en 73 archivos antes de añadir las tres pruebas de exportación laboral.
- TypeScript y compilación Next.js completos; ESLint sin errores, con advertencias previas del repositorio.
- 11 pruebas Python de mantenimiento FaceID aprobadas.
- `tests/aurora-workspace-database.sql` ejecutado con rol `service_role` en la base conectada: activación, renovación, uso único, último administrador, claves relacionadas entre empresas, conversión repetida, exportación aislada, RLS y permisos. Los datos sintéticos se revirtieron en la misma transacción.
- Migraciones aditivas aplicadas a `yhylkvpynzyorqortbkk`; los registros anteriores se asignaron al espacio de la integración existente. El nombre de archivo coincide con la versión registrada por Supabase.
- Asesores de salud sin hallazgos. Aurora mantiene tablas privadas con RLS sin políticas públicas intencionalmente. Los índices nuevos cubren las relaciones incorporadas. Hallazgos anteriores de otros módulos permanecen fuera de este cambio.
- Fuentes de jornada contrastadas con DOF `5786537` y LFT de Diputados el 27/12/2026. Los portales institucionales se verificaron contra IMSS, Infonavit y CFCRL.

## Estado que no se declara terminado

- Biblioteca: 165 documentos; diez extracciones OCR siguen sin revisión humana. No se marcó ninguna ley o plantilla como revisada por abogado. La nueva lectura de CV no cambia el estado del archivo legal.
- API psicométrica y proveedor socioeconómico: faltan proveedor, documentación y acceso de prueba. El registro manual sigue disponible.
- Sin correo real de prueba, pruebas de lector físico, instalación en teléfono ni certificación jurídica.
- La publicación y comprobaciones de interfaz se registran por separado en el control maestro; un build correcto no equivale a prueba en dispositivo real.

## Operación y recuperación

El propietario crea empresas y usuarios en Configuración. Cada usuario entra directamente a su empresa; el selector del propietario administra cuentas, no cambia silenciosamente su expediente activo. Un administrador puede renovar el enlace de acceso de su equipo.

La depuración de perfiles vencidos se ejecuta al abrir Búsqueda externa y diariamente mediante `/api/cron/aurora-sourcing-retention`, protegido por `CRON_SECRET`. No elimina candidatos ya incorporados con autorización.

Las migraciones son aditivas. Una reversión de interfaz debe conservar la capa de aislamiento y autenticación: después de crear empresas independientes no se debe restaurar una versión antigua con consultas globales. No se eliminan tablas ni datos para revertir una pantalla.
