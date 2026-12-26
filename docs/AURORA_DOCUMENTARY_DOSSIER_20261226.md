# AURORA RH · expediente documental · 26 de diciembre de 2026

## Comportamiento entregado

En **Candidatos → abrir registro → Protocolo y expediente** se incorpora una revisión documental por estudio y los botones **Expediente PDF** y **Expediente Word**. El corte usa exclusivamente información y archivos aportados al espacio.

- La lista distingue presencia de responsable, proveedor, autorización y fecha, fecha coherente de aplicación, resultado, referencia de fuente e informe adjunto. En psicometría también exige instrumento identificado.
- Un estudio marcado completado sin respaldo no se considera preparado para revisión. Los cancelados no entran en el denominador de estudios activos ni se exportan sus resultados como vigentes.
- **Adjuntar al estudio** abre el cargador existente con el estudio seleccionado; conserva ese contexto aun si no estaba en la primera página de la lista global. Los archivos siguen privados.
- PDF y Word llevan folio de exportación, instante UTC y día de México, identificación interna, resultados registrados, fuentes, referencias de autorización, índice de archivos y pendientes. Los originales se descargan por separado con el acceso existente.
- Las notas internas del candidato y los correos no entran en la exportación. La operación no envía correos, no cambia estados y no inserta registros.

## Interpretación de los indicadores

**Campo registrado no significa hecho verificado.** La comprobación es de presencia y coherencia de fechas. No se abre ni autentica el contenido de los adjuntos, no se obtiene consentimiento con una casilla y no se acredita identidad mediante el ID de candidato. El documento permanece como borrador pendiente de revisión humana.

No se ejecutan investigaciones externas, búsquedas de información sensible, consultas de crédito ni pruebas psicométricas. No se decide contratación ni capacidad crediticia. El texto aportado por el responsable se identifica como tal; no se reescribe como un hallazgo independiente.

## Límites y acceso

- `POST /api/aurora/protocol/export` admite solamente `candidate_id` UUID y `format` (`pdf` o `docx`). Usa la sesión, controles de origen y límite de solicitudes existentes.
- El servidor vuelve a leer los registros. No acepta resultados, fuentes ni texto de informe enviados por el cliente.
- La vista existente admite hasta 200 estudios y 200 documentos. Si el conteo no coincide con lo cargado, se bloquea la exportación, sin presentar un corte parcial como completo.
- Límite de cuerpo: 250,000 caracteres. El PDF usa la fuente actual del exportador; si hay caracteres incompatibles devuelve un error y permite conservarlos en Word.
- Cabeceras: `Cache-Control: private, no-store`, `Vary: Cookie`, `X-Content-Type-Options: nosniff` y descarga como adjunto.
- No se modifican autenticación, permisos/RLS, multitenencia, asistente, catálogo legal, medios del inicio ni esquema de base de datos.
- La lectura se hace mediante consultas consecutivas, no mediante una transacción congelada. Es un corte de consulta, no una certificación inmutable ni una firma del contenido. Cada registro y documento conserva su ID y fecha de modificación en el informe.

## Evidencia de pruebas locales

| Prueba | Resultado | Alcance |
| --- | --- | --- |
| `npm run typecheck` | Aprobado | Compilación TypeScript |
| `npm test` | 729 pruebas, 67 archivos, aprobados | Batería automatizada completa; antes 711/65 |
| `tests/aurora-dossier.test.ts` | 10 pruebas aprobadas | Faltantes, fechas, cancelados, vínculos, límites, datos excluidos, PDF y Word reales con información sintética |
| `tests/aurora-dossier-api.test.ts` | 8 pruebas aprobadas | Sesión, origen, parámetros, errores, conteos, filtros, exportación privada y compatibilidad del protocolo; base simulada |
| ESLint sobre archivos modificados | Cero errores, una advertencia preexistente | Dependencia `load` del efecto en `AuroraProtocol.tsx` |

La integración continua verifica también lint general, build y las pruebas Python de mantenimiento facial. Su resultado y la versión desplegada se registran en el PR y en la documentación maestra de Notion.

**No verificado en este corte local:** descarga autenticada con un expediente real en producción, carga desde un teléfono físico y revisión profesional de documentos. No se introdujeron candidatos, documentos ni correos de prueba en producción.

## Archivos principales

- `src/lib/aurora/dossier.ts`: revisión de campos y construcción del informe.
- `src/lib/aurora/dossier-server.ts`: lectura compartida del expediente.
- `app/api/aurora/protocol/export/route.ts`: exportación privada.
- `src/components/aurora/AuroraDossierReview.tsx`: lista de revisión y descargas.
- `src/components/aurora/AuroraProtocol.tsx`: integración en el protocolo.
- `src/components/aurora/AuroraApp.tsx`: contexto de carga de archivos por estudio.

La publicación y documentación de este incremento no acreditan que el producto esté al 100 %. Permanecen pendientes las integraciones de proveedores, envío real de correo, pruebas físicas, recorrido completo de un caso y revisión jurídica documentada.
