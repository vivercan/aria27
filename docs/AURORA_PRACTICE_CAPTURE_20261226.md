# Práctica de captura y expediente — 26 diciembre 2026

## Entrega

Ruta `/aurora-rh/practica`, enlazada desde Candidatos en una pestaña nueva. Espacio explícito de SIMULACIÓN sin lectura ni escritura de registros de producción, sin almacenamiento persistente en el navegador y sin envío de correos. Es accesible sin sesión porque solo opera con la memoria local vacía y los datos ficticios que se capturan allí; no concede acceso a ninguna API privada.

- Se comparte `AuroraCaptureFields` con los formularios operativos: vacante, candidato, evaluación, persona, jornada y caso.
- Se comparten los esquemas Zod de validación. Se comprueba que las relaciones pertenezcan a la misma práctica.
- Los ejemplos no se guardan hasta pulsar Guardar en práctica. Nombres marcados SIMULACIÓN, correo `example.invalid`, sin RFC, CURP, direcciones o teléfonos reales.
- Carga de archivos de prueba: PDF/JPG/PNG/TXT/DOCX, máximo 4 MB, validación básica de firma equivalente a la ruta operativa; no es un antivirus ni autenticación documental.
- Archivos vinculados a candidato, estudio o persona, mantenidos como Blob en memoria. Máximo 50 registros por módulo y 20 archivos.
- Revisión documental reutilizada. PDF/Word generados en el navegador con el exportador existente, marcados SIMULACIÓN y BORRADOR; no envían datos al servidor.
- Borrar práctica requiere una confirmación dentro de la página y vacía registros, selección, formularios, archivos y URLs temporales de descarga. Las descargas ya guardadas en el equipo no se borran por una página web.
- Se conserva el acceso habitual a Aurora. La práctica no sustituye una prueba autenticada de persistencia, permisos, correo ni un dispositivo real.

## Cobertura de captura encontrada en el código

| Elemento | Captura disponible | Límite |
| --- | --- | --- |
| Vacante y candidato | Formulario, fuente, habilidades, experiencia, seguimiento | Sin importación estructurada automática de CV |
| Estudios | Tipo, responsable, proveedor, instrumento, fechas, referencia de autorización, resultado y fuente | Registrar autorización no la obtiene; no aplica ni interpreta psicometría |
| Documentos | Selección de archivo, categoría y vínculo al expediente | Sin OCR automático ni clasificación verificada |
| Personas, jornadas y casos | Formulario y edición; motivo obligatorio al corregir jornada | La práctica no registra asistencia física ni calcula finiquito |
| Correos | Preparación, selección de adjuntos y revisión en Protocolo | No se incluye envío en la práctica; entrega real pendiente de prueba |
| Configuración | Datos de empresa, catálogos y conexiones existentes | No acredita que todos los proveedores estén conectados |
| Estudio socioeconómico estructurado | Resultados y anexos en el estudio | No existe todavía un formulario independiente por cada sección del estudio propuesto; no se declara todo capturable |

## Verificación

`tests/aurora-practice.test.ts`: aislamiento entre ejercicios, validación real, relaciones, psicometría incompleta, fechas, adjunto necesario, separación entre candidatos, archivos inválidos/límites, corrección de jornada, captura de caso, generación real PDF/Word y vaciado.

Las pruebas de navegador y el despliegue se documentan en Notion con su versión exacta. La prueba en teléfono físico, persistencia con sesión y correo real no se consideran comprobadas por esta entrega.
