> Corte histórico. El estado y los conteos posteriores están en [AURORA_LEGAL_CONTINUATION_20261224.md](AURORA_LEGAL_CONTINUATION_20261224.md).

# AURORA RH · carga legal y documental · 22 de diciembre de 2026

Corte de lectura de producción: **2026-12-22T12:59:45.672540-06:00** (America/Mexico_City). Estado general: **carga parcial verificable; criterios completos NO cumplidos**. Todos los registros permanecen `no_revisado`. No existe dictamen de abogado en esta entrega.

[PR 172](https://github.com/vivercan/aria27/pull/172) · [CI de aplicación](https://github.com/vivercan/aria27/actions/runs/51119792077) · [CI de contenido](https://github.com/vivercan/aria27/actions/runs/51119792443).

## Antes y después

El “antes” se refiere a las tablas nuevas de esta carga, no a toda la interfaz de Aurora. Los 36 machotes previos se conservaron; no se renumeraron los 22 entregables históricos ni se recalculó su 77%. Esta es una medición distinta, de contenido.

| Contenido | Antes | Después observado en producción | Evidencia |
|---|---|---|---|
| Fuentes registradas | Tablas nuevas | 163; incluye consultas fallidas y fuentes auxiliares | `manifests/legal_sources.json` |
| Documentos íntegros archivados | Tablas nuevas | 127: 112 PDF y 15 HTML; 8 con OCR | `production-verification.json`, `manifests/legal_documents.json` |
| Fragmentos de artículos | Tabla nueva | 9,050; 1 no coincide con la extracción almacenada | `article_substring_mismatches` |
| LFT | Sin archivo en estas tablas | PDF completo; índice 1–1010 presente; 353-Ñ sin separación propia | Lectura de `legal_articles` |
| NOM | Tabla nueva | 44 códigos distintos, 86 versiones; 35 vigentes según índice STPS, 9 sin vigencia confirmada | `legal_nom_current`, manifiesto NOM |
| Autoridades | Tabla nueva | 526; centros y tribunales presentes en 32/32 entidades | `entities`, manifiesto de autoridades |
| Documentos estatales | Tabla nueva | 39 archivos de 15 entidades; incluye archivos históricos/abrogados | Manifiesto de documentos |
| Salarios 2027 | Tabla nueva | 2 zonas: general 348.12 y frontera norte 462.91 MXN diarios | `rule-source-checks.json` |
| Horas extra | Tabla nueva | 4 años: 2027–2030 | `rule-source-checks.json` |
| Catálogo documental | 36 machotes previos | 64 borradores: 36 preservados + 28 fichas; 6 originales oficiales adicionales | `template_catalog.json` |
| Archivos de plantillas | Sin estos archivos en el bucket nuevo | 134: 128 PDF/DOCX de borradores + 6 PDF oficiales | Lectura de storage y prueba de cuerpos |
| Reglas de terminación | Tabla nueva | 8 casos como datos; no motor de cálculo | `termination_rules.json` |
| Registros de contenido sin source_url | NO VERIFICADO antes | 0 de 10,100 | `production-verification.json` |
| Revisados por abogado | NO VERIFICADO antes | 0; todos `no_revisado` | `reviewed_rows: 0` |

Los 70 identificadores del catálogo NO equivalen a 70 contratos listos para firma. Las 28 incorporaciones propias son fichas de preparación/captura con artículos citados. El DC-4 se conserva como documento histórico dejado sin efectos.

## Entregables técnicos y alcance

| Entrega | Ubicación / estado |
|---|---|
| Esquema, índices GIN/trigramas y bucket privado | Cinco migraciones `supabase/migrations/*aurora_legal*`; historial y privacidad en `database-state.json` |
| Scripts Python y dependencias | `scripts/legal-load/`; `load.py --dry-run --resume --only=1..6`; `requirements.txt` |
| PowerShell 7 y OCR | `scripts/legal-load/README.md` |
| Exportación PDF/Word | Exportador existente `src/lib/aurora/export-document.ts`, invocado por `export-templates.mjs` |
| Búsqueda en producción | RPC `aurora_legal_search`, sólo servicio; cuatro consultas verificadas |
| Progreso por fase | `scripts/legal-load/PROGRESS.md` y checkpoints en `fetch_log` |
| Corrección de reindexado lineal | `pending-linear-verification.sql`, NO aplicada; fuera de migraciones aplicadas |
| Archivo en producción | Datos en Supabase y 255 objetos únicos verificados en bucket privado `legal-raw` |
| Integración con pantallas | No se sustituyeron los catálogos actuales de la interfaz. Esta carga es un archivo de datos de backend |

No se cambiaron diseño, multitenencia, asistente ni motor de cálculo. Las nuevas tablas restringen lectura/escritura al servicio; esto no prueba aislamiento de los módulos existentes entre dos tenants. Variables usadas: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`; nunca sus valores.

## Resultado de verificaciones

| Comprobación | Resultado | Evidencia |
|---|---|---|
| Descarga desde producción y SHA-256 | 255/255 objetos coinciden | `production-verification.json` → storage |
| Cuerpo de PDF y DOCX de borradores | 128/128 conservan todas las líneas del cuerpo | template_bodies; CI de exportaciones |
| Citas literales en plantillas y reglas de terminación | 491/491 corresponden a offsets de la extracción fuente | citations |
| Citas de salarios y horas extra | 6/6 registros, 24 fragmentos literales comprobados | `rule-source-checks.json` |
| Fuente y formato SHA por registro | 0 source_url vacíos y 0 SHA mal formados en 10,100 filas | No equivale a revisión jurídica |
| Fragmentos de artículos contra texto íntegro | 9,049/9,050 coinciden; falla artículo 94 de Coahuila | production-verification |
| LFT: presencia de enteros 1–1010 | Sí; no acredita integridad de todos los sufijos | lft_missing_numeric_articles |
| LFT: 353-Ñ | NO separado en índice; existe en texto íntegro | lft_353_enye_present: false |
| Idempotencia en producción | Repetir upsert de salario conserva 2 filas y los mismos IDs | `idempotence.json` |
| Pruebas nuevas del cargador | 19/19 | CI 51119792443 |
| Pruebas Aurora solicitadas | 108/108 en 13 archivos | `ci-excerpt.log` |
| Suite completa de aplicación | 684/684 en 62 archivos; 11 pruebas Python FaceID adicionales | CI 51119792077, intento 2 |
| Typecheck / lint / compilación | Pasan; lint conserva 534 advertencias, 0 errores | `ci-results.json` |

La primera compilación falló al resolver fuentes Google de Next.js. La repetición del mismo commit pasó. No se cambió la interfaz para resolverlo. Las pruebas de CI no son una prueba de flujo jurídico completo ni de dispositivo real.

| Consulta real en producción | Resultados | Resultado esperado presente |
|---|---:|---|
| horas extra 2027 | 5 | Sí |
| NOM-035 | 6 | Sí |
| prima de antigüedad | 79 | Sí |
| conciliación CDMX | 43 | Sí |

## Fuentes principales y reglas como datos

| Material | Fuente oficial y alcance |
|---|---|
| LFT consolidada | https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf — encabezado de última reforma 14/05/2026; decretos posteriores archivados aparte, sin fusionar textos con IA |
| LSS / INFONAVIT / FONACOT / LFPDPPP / discriminación | PDFs íntegros `LSS.pdf`, `LIFNVT.pdf`, `LIFNCT.pdf`, `LFPDPPP.pdf`, `LFPED.pdf` de diputados.gob.mx |
| Reglamento federal de seguridad y salud | https://www.diputados.gob.mx/LeyesBiblio/regla/n152.pdf |
| Jornada y transitorios | https://dof.gob.mx/nota_detalle_popup.php?codigo=5786537 — dobles 9/10/11/12 en 2027/28/29/30, triples 4; 4 h/día, 4 días/semana, 12 h combinadas DIARIAS |
| Salarios 2027 | https://dof.gob.mx/nota_detalle_popup.php?codigo=5808309 — 348.12/462.91, inicio 01/01/2027; importes cotejados con extracción literal |
| Registro electrónico de jornada | https://dof.gob.mx/nota_detalle_popup.php?codigo=5807804 |
| Bipedestación / Ley Silla | https://dof.gob.mx/nota_detalle_popup.php?codigo=5806460 y decretos de reforma LFT archivados |
| Catálogo NOM | https://asinom.stps.gob.mx/centro/CentroMarcoNormativo.aspx; fechas DOF presentes en los 44 códigos; no se presume vigencia de los 9 históricos |
| Centros y tribunales | https://reformalaboral.stps.gob.mx/sedes |
| Juntas de conciliación, legado | https://www.inegi.org.mx/contenidos/programas/rellaborales/doc/laborales_directorio.pdf |
| Inspección federal | https://siaat.stps.gob.mx/pdf/directorio_oficinas.pdf — directorio fechado 2023–2024, vigencia de teléfonos no comprobada por llamada |

Las reglas incluyen renuncia, despido justificado, injustificado, rescisión imputable al patrón, terminación colectiva, negativa de reinstalación, tiempo determinado y plataformas. Los 20 días no se aplican automáticamente: se almacenan las remisiones 49/52/439/947; el supuesto del 439 lleva cuatro meses. Prestaciones, prima de antigüedad, topes y condiciones conservan citas. No se creó ni certificó un motor de cálculo.

## Cobertura de entidades

Verificación documental, sin llamadas ni visita. Las juntas están marcadas legacy. El total suma 167 centros, 147 tribunales, 158 juntas y 54 oficinas de inspección. Los números no acreditan la totalidad de sedes existentes.

| Entidad | Centros | Tribunales | Juntas legacy | Inspección | Archivos estatales | Portal legislativo / observación |
|---|---:|---:|---:|---:|---:|---|
| Aguascalientes | 2 | 2 | 1 | 1 | 2 | [Portal](https://congresoags.gob.mx/agenda_legislativa/leyes) |
| Baja California | 9 | 6 | 5 | 3 | 4 | [Portal](https://www.congresobc.gob.mx/TrabajoLegislativo/Leyes) |
| Baja California Sur | 7 | 7 | 4 | 1 | 1 | [Portal](https://www.cbcs.gob.mx/index.php/trabajos-legislativos/leyes) |
| Campeche | 4 | 4 | 2 | 1 | 1 | [Portal](https://legislacion.congresocam.gob.mx/) |
| Chiapas | 5 | 4 | 3 | 2 | 2 | [Portal](https://congresochiapas.gob.mx/legislaturalxvi/trabajo-legislativo/legislacion-vigente) |
| Chihuahua | 8 | 5 | 6 | 3 | 0 | [Portal](https://www.congresochihuahua.gob.mx/biblioteca/constitucion/); sin PDF identificado/cargado, no prueba inexistencia de ley |
| Ciudad de México | 3 | 2 | 20 | 2 | 0 | [Portal](https://www.congresocdmx.gob.mx/marco-legal-cdmx-107-2.html); sin PDF identificado/cargado, no prueba inexistencia de ley |
| Coahuila | 8 | 8 | 6 | 3 | 9 | [Portal](https://congresocoahuila.gob.mx/portal/leyes-estatales-vigentes/) |
| Colima | 4 | 2 | 3 | 1 | 1 | [Portal](https://congresocol.gob.mx/web/www/leyes/index.php) |
| Durango | 3 | 3 | 2 | 1 | 1 | [Portal](https://congresodurango.gob.mx/trabajo-legislativo/legislacion-estatal/) |
| Guanajuato | 5 | 5 | 3 | 2 | 0 | [Portal](https://www.congresogto.gob.mx/legislacion); sin PDF identificado/cargado, no prueba inexistencia de ley |
| Guerrero | 6 | 5 | 5 | 2 | 1 | [Portal](https://congresogro.gob.mx/legislacion/leyes-ordinarias.php) |
| Hidalgo | 2 | 2 | 1 | 1 | 0 | [Portal](https://www.congreso-hidalgo.gob.mx/biblioteca_legislativa/LEYES_VIGENTES/leyes_vigentes-lxiv.html); sin PDF identificado/cargado, no prueba inexistencia de ley |
| Jalisco | 8 | 7 | 9 | 2 | 0 | [Portal](https://congresoweb.congresojal.gob.mx/BibliotecaVirtual/LeyesEstatales.cfm); sin PDF identificado/cargado, no prueba inexistencia de ley |
| Michoacán | 6 | 4 | 4 | 1 | 0 | [Portal](https://congresomich.gob.mx/trabajo-legislativo/marco-normativo/); sin PDF identificado/cargado, no prueba inexistencia de ley |
| Morelos | 4 | 4 | 5 | 1 | 0 | [Portal](https://marcojuridico.morelos.gob.mx/); sin PDF identificado/cargado, no prueba inexistencia de ley |
| México | 7 | 11 | 10 | 2 | 0 | [Portal](https://legislativoedomex.gob.mx/revista); sin PDF identificado/cargado, no prueba inexistencia de ley |
| Nayarit | 3 | 3 | 2 | 1 | 5 | [Portal](https://congresonayarit.gob.mx/legislacion-estatal/) |
| Nuevo León | 4 | 2 | 1 | 1 | 2 | [Portal](https://www.hcnl.gob.mx/trabajo_legislativo/leyes/) |
| Oaxaca | 4 | 4 | 4 | 2 | 4 | [Portal](https://www.congresooaxaca.gob.mx/legislaciones/legislacion_estatal.html) |
| Puebla | 3 | 3 | 14 | 1 | 0 | [Portal](https://www.congresopuebla.gob.mx/index.php?option=com_content&view=article&id=10857&Itemid=577); sin PDF identificado/cargado, no prueba inexistencia de ley |
| Querétaro | 3 | 3 | 1 | 1 | 0 | [Portal](https://legislaturaqueretaro.gob.mx/leyes/); sin PDF identificado/cargado, no prueba inexistencia de ley |
| Quintana Roo | 5 | 4 | 6 | 2 | 0 | [Portal](https://www.congresoqroo.gob.mx/#leyes); sin PDF identificado/cargado, no prueba inexistencia de ley |
| San Luis Potosí | 5 | 2 | 1 | 1 | 0 | [Portal](https://congresosanluis.gob.mx/legislacion/leyes); sin PDF identificado/cargado, no prueba inexistencia de ley |
| Sinaloa | 5 | 4 | 5 | 2 | 0 | [Portal](https://www.congresosinaloa.gob.mx/leyes-estatales/); sin PDF identificado/cargado, no prueba inexistencia de ley |
| Sonora | 9 | 8 | 1 | 2 | 0 | [Portal](https://www.congresoson.gob.mx/Transparencia/Leyes); sin PDF identificado/cargado, no prueba inexistencia de ley |
| Tabasco | 2 | 4 | 1 | 1 | 1 | [Portal](https://congresotabasco.gob.mx/leyes/) |
| Tamaulipas | 10 | 9 | 12 | 3 | 0 | [Portal](https://www.congresotamaulipas.gob.mx/LegislacionEstatal/LegislacionVigente/Vigente.asp?idtipoArchivo=1); sin PDF identificado/cargado, no prueba inexistencia de ley |
| Tlaxcala | 2 | 2 | 1 | 1 | 0 | [Portal](https://congresodetlaxcala.gob.mx/legislacion/); sin PDF identificado/cargado, no prueba inexistencia de ley |
| Veracruz | 16 | 13 | 13 | 5 | 3 | [Portal](https://www.legisver.gob.mx/Inicio.php?p=le) |
| Yucatán | 2 | 2 | 6 | 1 | 2 | [Portal](https://www.congresoyucatan.gob.mx/legislacion/leyes) |
| Zacatecas | 3 | 3 | 1 | 1 | 0 | [Portal](https://www.congresozac.gob.mx/64/esen); sin PDF identificado/cargado, no prueba inexistencia de ley |

Documentos con indicación explícita de abrogación en título/ruta; se conservan como archivo histórico, no como derecho vigente:

- [Pensiones para los Trabajadores al Servicio del Estado (Ley de). Abrogada](https://congresonayarit.gob.mx/wp-content/uploads/QUE_HACEMOS/LEGISLACION_ESTATAL/ordenamientos_abrogados/pensiones_para_los_trabajadores_al_servicio_del_estado_ley_de.pdf)
- [Estatuto Jurídico para los Trabajadores al Servicio del Estado, Municipio e Instituciones Descentralizadas de Carácter Estatal. Abrogado](https://congresonayarit.gob.mx/wp-content/uploads/QUE_HACEMOS/LEGISLACION_ESTATAL/ordenamientos_abrogados/estatuto_juridico_para_los_trabajadores_al_servicio_del_estado_municipio_e_Instituciones_descentralizadas_de_caracter_estatal_abrogado.pdf)
- [Laboral Burocrática del Estado de Nayarit. (Ley).](https://congresonayarit.gob.mx/wp-content/uploads/QUE_HACEMOS/LEGISLACION_ESTATAL/ordenamientos_abrogados/laboral_burocratica_del_estado_de_nayarit_ley.pdf)

## Formatos oficiales y catálogo propio

| Original oficial | Observación |
|---|---|
| [AFIL-02](https://www.imss.gob.mx/sites/all/statics/pdf/formatos/AFIL-02.pdf) | PDF original íntegro, no recreado |
| [NOM-035 · cuestionarios y guías en original íntegro](https://asinom.stps.gob.mx/upload/nom/48.pdf) | PDF original íntegro, no recreado |
| [DC-3 · modelo original, páginas PDF 115–116 de la edición DOF íntegra](https://dof.gob.mx/abrirPDF.php?anio=2013&archivo=14062013-MAT.pdf&repo=repositorio%2F) | PDF original íntegro, no recreado |
| [AFIL-03](https://www.imss.gob.mx/sites/all/statics/pdf/formatos/AFIL-03.pdf) | PDF original íntegro, no recreado |
| [AFIL-04](https://www.imss.gob.mx/sites/all/statics/pdf/formatos/AFIL-04.pdf) | PDF original íntegro, no recreado |
| [DC-4 · original histórico, dejado sin efectos](https://www.stps.gob.mx/gobmx/masinfo/documentos/STPSFormato_DC4_DOF28122015.pdf) | PDF original íntegro, no recreado |

El DC-3 se conserva dentro de la edición íntegra DOF del 14/06/2013, páginas PDF 115–116. Los cuestionarios NOM-035 permanecen dentro de la NOM íntegra. No se generó un Word que aparentara ser formato oficial. La solicitud CFCRL descargable en blanco no fue localizada: se archivaron portal/manual y se conserva su [captura interactiva oficial](https://conciliacion.centrolaboral.gob.mx/solicitudes/create-public?solicitud=1).

Cada borrador tiene artículos citados y estado no_revisado. Los 36 cuerpos anteriores permanecen íntegros; sus citas son contextuales, no validación de cada cláusula. Las 28 fichas nuevas no agregan cláusulas contractuales inventadas.

| Incorporación propia | Estado |
|---|---|
| Acta administrativa · registro para revisión | Ficha/borrador, no_revisado |
| Aguinaldo · hoja de datos | Ficha/borrador, no_revisado |
| Aviso de privacidad laboral · ficha de contenido | Ficha/borrador, no_revisado |
| Aviso de rescisión · ficha del artículo 47 | Ficha/borrador, no_revisado |
| Comisión de capacitación · ficha de integración | Ficha/borrador, no_revisado |
| Comisión de seguridad e higiene · ficha | Ficha/borrador, no_revisado |
| Contrato de capacitación inicial · ficha para redacción | Ficha/borrador, no_revisado |
| Contrato de teletrabajo · ficha de condiciones | Ficha/borrador, no_revisado |
| Convenio de terminación · ficha de preparación | Ficha/borrador, no_revisado |
| Descanso en bipedestación · registro documental | Ficha/borrador, no_revisado |
| Descanso semanal · programación | Ficha/borrador, no_revisado |
| Designación de beneficiarios · ficha | Ficha/borrador, no_revisado |
| FONACOT · control de descuentos y entero | Ficha/borrador, no_revisado |
| Horas extra · solicitud y registro | Ficha/borrador, no_revisado |
| INFONAVIT · control de aviso y retención | Ficha/borrador, no_revisado |
| Maternidad · control de licencia | Ficha/borrador, no_revisado |
| PTU · ficha de reparto | Ficha/borrador, no_revisado |
| PTU · registro de observaciones | Ficha/borrador, no_revisado |
| Periodo de prueba · ficha de condiciones | Ficha/borrador, no_revisado |
| Permiso de paternidad · solicitud | Ficha/borrador, no_revisado |
| Plan de capacitación · ficha de contenido | Ficha/borrador, no_revisado |
| Plataformas digitales · ficha de contrato | Ficha/borrador, no_revisado |
| Prima vacacional · hoja de datos | Ficha/borrador, no_revisado |
| Registro de jornada · hoja de captura | Ficha/borrador, no_revisado |
| Reversibilidad del teletrabajo · ficha | Ficha/borrador, no_revisado |
| Salarios pendientes · hoja de conciliación | Ficha/borrador, no_revisado |
| Solicitud de conciliación · ficha previa | Ficha/borrador, no_revisado |
| Teletrabajo · registro de desconexión | Ficha/borrador, no_revisado |

## Criterios de aceptación

| Criterio del encargo | Estado real |
|---|---|
| LFT completa cargada y buscable por artículo | PARCIAL: original completo; falta índice propio 353-Ñ, parser final pendiente |
| 32/32 entidades con centro y tribunal o nota | CUMPLIDO documentalmente: 32/32 con ambos tipos y fuente |
| Catálogo completo de NOM vigentes con URL/fecha | PARCIAL: 35 actuales + 9 con vigencia pendiente; discrepancia con conteo público 41 no resuelta |
| Salarios y horas extra con fuente/test | CUMPLIDO como datos cotejados; sin dictamen ni motor de cálculo |
| Al menos 60 plantillas con artículos y no_revisado | Cantidad CUMPLIDA: 70 IDs; alcance PARCIAL: 28 son fichas, un oficial es histórico, falta blanco CFCRL |
| Ocho reglas de terminación | CUMPLIDO como datos y citas; aplicación jurídica no revisada |
| Cero registros sin source_url | CUMPLIDO: 0/10,100 filas de contenido |
| Cuatro búsquedas de prueba | CUMPLIDO en producción |
| 108 pruebas de Aurora en verde | CUMPLIDO en CI; incluye typecheck/lint/build |

No se asigna un porcentaje global mezclando cantidades de archivos con validez jurídica. `technical_checks_passed=false` y `all_acceptance_criteria_met=false` permanecen explícitos.

## Fallos registrados y límites

44 eventos con error en 32 URLs distintas. Son intentos, problemas de procesamiento y cobertura; no equivalen a 44 documentos ausentes. Algunos fueron recuperados por otra URL oficial. El detalle íntegro permanece en `fetch-log-20261222.json`.

| Pendiente vigente | Motivo / evidencia |
|---|---|
| Índice final LFT | Timeout 57014 del RPC anterior; la sustitución de función quedó interrumpida y no se reintentó. Historial confirma que no se aplicó |
| Fragmento artículo 94 de Coahuila | Una extracción OCR posterior reordenó un pie de página: índice de 17,966 caracteres frente a 17,958 del original almacenado; no coincide literalmente |
| Función auxiliar temporal | `aurora_legal_readback_pending()` sigue creada, sin consumidores; no es la corrección del índice. Su retiro está en SQL pendiente |
| Nueve NOM de producto | 100, 101, 102, 103, 104, 106, 113, 115 y 116; PDF localizado, vigencia no confirmada |
| Legislación estatal de 17 entidades | Falta archivo identificado/cargado; notas y portales conservados, sin presumir inexistencia |
| Solicitud CFCRL en blanco | Portal interactivo/manual disponibles; PDF/DOCX en blanco no localizado |
| Machotes completos nuevos | 28 fichas requieren redacción/revisión humana de cláusulas; no se presentan como contratos terminados |
| Vigencia y alcance jurídico | OCR, consolidación de reformas, reglas y plantillas no revisados por abogado; también hay documentos históricos |

| URL con error histórico | Eventos | Último motivo registrado | Estado documental posterior |
|---|---:|---|---|
| [http://www.legisver.gob.mx/leyes/LeyesPDF/CONDICIONESTRABAJO.pdf](http://www.legisver.gob.mx/leyes/LeyesPDF/CONDICIONESTRABAJO.pdf) | 1 | PDF URL returned a portal HTML response; rejected from legal_documents | PDF recuperado por URL HTTPS; respuesta HTTP era HTML |
| [http://www.legisver.gob.mx/leyes/LeyesPDF/LEYESTATALDELSERVICIOCIVILDEVERACRUZ07102026.pdf](http://www.legisver.gob.mx/leyes/LeyesPDF/LEYESTATALDELSERVICIOCIVILDEVERACRUZ07102026.pdf) | 1 | PDF URL returned a portal HTML response; rejected from legal_documents | PDF recuperado por URL HTTPS; respuesta HTTP era HTML |
| [http://www.legisver.gob.mx/leyes/LeyesPDF/LeySeguroSocTrabEduc.pdf](http://www.legisver.gob.mx/leyes/LeyesPDF/LeySeguroSocTrabEduc.pdf) | 1 | PDF URL returned a portal HTML response; rejected from legal_documents | PDF recuperado por URL HTTPS; respuesta HTTP era HTML |
| [https://asinom.stps.gob.mx/centro/CentroMarcoNormativo.aspx](https://asinom.stps.gob.mx/centro/CentroMarcoNormativo.aspx) | 4 | El índice anuncia 41 NOM pero no enumera las normas de producto; cobertura completa requiere conciliar listado, abrogaciones y fechas. | Original presente; revisar evento de índice/cobertura si aplica |
| [https://asinom.stps.gob.mx/upload/nom/49.pdf](https://asinom.stps.gob.mx/upload/nom/49.pdf) | 1 | legal_documents HTTP 400: {"code":"22P05","details":"\\u0000 cannot be converted to text.","hint":null,"message":"unsupported Unicode escape sequence"} | Original presente; revisar evento de índice/cobertura si aplica |
| [https://asinom.stps.gob.mx/upload/nom/53.pdf](https://asinom.stps.gob.mx/upload/nom/53.pdf) | 1 | (1, 'Error opening data file /usr/share/tesseract-ocr/5/tessdata/spa.traineddata Please make sure the TESSDATA_PREFIX environment variable is set to your "tessdata" directory. Failed loading language \'spa\' Tesseract couldn\'t load any languages! Could not initialize tesseract.') | Original presente; revisar evento de índice/cobertura si aplica |
| [https://asinom.stps.gob.mx/upload/noms/Nom-013.pdf](https://asinom.stps.gob.mx/upload/noms/Nom-013.pdf) | 1 | Metadatos NOM incompletos: fecha DOF ámbito | PDF de producto recuperado por URL alternativa; vigencia pendiente |
| [https://conciliacion.centrolaboral.gob.mx/](https://conciliacion.centrolaboral.gob.mx/) | 3 | Solicitud CFCRL: esta fuente es guía/portal; no se cuenta como formato original descargable. | Original presente; revisar evento de índice/cobertura si aplica |
| [https://congresocoahuila.gob.mx/transparencia/03/Leyes_Coahuila/coa41.pdf](https://congresocoahuila.gob.mx/transparencia/03/Leyes_Coahuila/coa41.pdf) | 1 | Article 94 index differs from stored OCR extraction; reindex pending. No original PDF modified. | Original presente; revisar evento de índice/cobertura si aplica |
| [https://congresodetlaxcala.gob.mx/legislacion/](https://congresodetlaxcala.gob.mx/legislacion/) | 1 | HTTPError: 503 Server Error: Service Unavailable for url: https://congresodetlaxcala.gob.mx/legislacion/ | Consultar recuperación/pendiente en notas y manifiesto |
| [https://congresomich.gob.mx/trabajo-legislativo/marco-normativo/](https://congresomich.gob.mx/trabajo-legislativo/marco-normativo/) | 2 | HTTPError: 503 Server Error: Service Unavailable for url: https://congresomich.gob.mx/trabajo-legislativo/marco-normativo/ | Consultar recuperación/pendiente en notas y manifiesto |
| [https://legislativoedomex.gob.mx/revista](https://legislativoedomex.gob.mx/revista) | 2 | ValueError: Domain not authorized: www.congresoedomex.gob.mx | Consultar recuperación/pendiente en notas y manifiesto |
| [https://legislaturaqueretaro.gob.mx/leyes/](https://legislaturaqueretaro.gob.mx/leyes/) | 1 | HTTPError: 503 Server Error: Service Unavailable for url: https://legislaturaqueretaro.gob.mx/leyes/ | Consultar recuperación/pendiente en notas y manifiesto |
| [https://sirceempresas.stps.gob.mx/Home/ObtenerGuiaRapidaBytes](https://sirceempresas.stps.gob.mx/Home/ObtenerGuiaRapidaBytes) | 3 | DC-3: esta fuente es guía/portal; no se cuenta como formato original descargable. | Original presente; revisar evento de índice/cobertura si aplica |
| [https://www.cbcs.gob.mx/index.php/trabajos-legislativos/leyes](https://www.cbcs.gob.mx/index.php/trabajos-legislativos/leyes) | 2 | HTTPError: 503 Server Error: Service Unavailable for url: https://www.cbcs.gob.mx/index.php/trabajos-legislativos/leyes | Consultar recuperación/pendiente en notas y manifiesto |
| [https://www.congreso-hidalgo.gob.mx/biblioteca_legislativa/LEYES_VIGENTES/leyes_vigentes-lxiv.html](https://www.congreso-hidalgo.gob.mx/biblioteca_legislativa/LEYES_VIGENTES/leyes_vigentes-lxiv.html) | 2 | HTTPError: 503 Server Error: Service Unavailable for url: https://www.congreso-hidalgo.gob.mx/biblioteca_legislativa/LEYES_VIGENTES/leyes_vigentes-lxiv.html | Consultar recuperación/pendiente en notas y manifiesto |
| [https://www.congresogto.gob.mx/legislacion](https://www.congresogto.gob.mx/legislacion) | 2 | HTTPError: 503 Server Error: Service Unavailable for url: https://www.congresogto.gob.mx/legislacion | Consultar recuperación/pendiente en notas y manifiesto |
| [https://www.congresoson.gob.mx/Transparencia/Leyes](https://www.congresoson.gob.mx/Transparencia/Leyes) | 1 | HTTPError: 503 Server Error: Service Unavailable for url: https://www.congresoson.gob.mx/Transparencia/Leyes | Consultar recuperación/pendiente en notas y manifiesto |
| [https://www.congresozac.gob.mx/64/esen](https://www.congresozac.gob.mx/64/esen) | 1 | HTTPError: 503 Server Error: Service Unavailable for url: https://www.congresozac.gob.mx/64/esen | Consultar recuperación/pendiente en notas y manifiesto |
| [https://www.diputados.gob.mx/LeyesBiblio/](https://www.diputados.gob.mx/LeyesBiblio/) | 1 | Final verification interrupted: execution environment offline, exec-server HTTP 502; LFT reindex timed out; replacement migration not applied. | Consultar recuperación/pendiente en notas y manifiesto |
| [https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf](https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf) | 1 | Reindex 500: {"code":"57014","details":null,"hint":null,"message":"canceling statement due to statement timeout"} | Original presente; revisar evento de índice/cobertura si aplica |
| [https://www.dof.gob.mx/abrirPDF.php?anio=2013&archivo=14062013-MAT.pdf&repo=repositorio%2F](https://www.dof.gob.mx/abrirPDF.php?anio=2013&archivo=14062013-MAT.pdf&repo=repositorio%2F) | 1 | HTTPError: 503 Server Error: Service Unavailable for url: https://www.dof.gob.mx/abrirPDF.php?anio=2013&archivo=14062013-MAT.pdf&repo=repositorio%2F | Se usó dominio oficial dof.gob.mx sin www cuando disponible |
| [https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-100.pdf](https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-100.pdf) | 1 | HTTPError: 404 Client Error: Not Found for url: https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-100.pdf | PDF de producto recuperado por URL alternativa; vigencia pendiente |
| [https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-101.pdf](https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-101.pdf) | 1 | HTTPError: 404 Client Error: Not Found for url: https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-101.pdf | PDF de producto recuperado por URL alternativa; vigencia pendiente |
| [https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-102.pdf](https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-102.pdf) | 1 | HTTPError: 404 Client Error: Not Found for url: https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-102.pdf | PDF de producto recuperado por URL alternativa; vigencia pendiente |
| [https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-103.pdf](https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-103.pdf) | 1 | HTTPError: 404 Client Error: Not Found for url: https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-103.pdf | PDF de producto recuperado por URL alternativa; vigencia pendiente |
| [https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-104.pdf](https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-104.pdf) | 1 | HTTPError: 404 Client Error: Not Found for url: https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-104.pdf | PDF de producto recuperado por URL alternativa; vigencia pendiente |
| [https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-106.pdf](https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-106.pdf) | 1 | HTTPError: 404 Client Error: Not Found for url: https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-106.pdf | PDF de producto recuperado por URL alternativa; vigencia pendiente |
| [https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-113.pdf](https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-113.pdf) | 1 | HTTPError: 404 Client Error: Not Found for url: https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-113.pdf | PDF de producto recuperado por URL alternativa; vigencia pendiente |
| [https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-115.pdf](https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-115.pdf) | 1 | HTTPError: 404 Client Error: Not Found for url: https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-115.pdf | PDF de producto recuperado por URL alternativa; vigencia pendiente |
| [https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-116.pdf](https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-116.pdf) | 1 | HTTPError: 404 Client Error: Not Found for url: https://www.stps.gob.mx/DGSST/normatividad/noms/Nom-116.pdf | PDF de producto recuperado por URL alternativa; vigencia pendiente |
| [https://www.stps.gob.mx/bp/secciones/conoce/areas_atencion/areas_atencion/inclusion_laboral/capacitacion/ConstanciadeHabilidadesLaborales_STPS.html](https://www.stps.gob.mx/bp/secciones/conoce/areas_atencion/areas_atencion/inclusion_laboral/capacitacion/ConstanciadeHabilidadesLaborales_STPS.html) | 1 | HTTPError: 404 Client Error: Not Found for url: https://www.stps.gob.mx/bp/secciones/conoce/areas_atencion/areas_atencion/inclusion_laboral/capacitacion/ConstanciadeHabilidadesLaborales_STPS.html | Consultar recuperación/pendiente en notas y manifiesto |

## Reproducibilidad y evidencia

Las rutas de evidencia de este informe son relativas a `docs/evidence/legal-load/`; los manifiestos están en `scripts/legal-load/manifests/`. El fetch_log conserva timestamps UTC originales. El bucket es privado. Los reportes no contienen claves ni URLs firmadas.

La carga se reanuda por URL/hash. Una fuente que cambie de hash no recibe automáticamente metadatos del corte anterior: se registra fallo y se omite hasta revisar la versión. La lista de hosts oficiales controla redirecciones, el cliente identifica Aurora y limita peticiones a una por segundo, con reintentos y backoff.

Los campos de fecha desconocida permanecen null; no se inventaron fechas de entrada en vigor ni últimas reformas. SHA y fecha de descarga demuestran procedencia e integridad de los bytes, no vigencia o corrección de OCR.

No hay API pagada, embeddings pagados, Docker ni PostgreSQL local en el cargador. Este informe no prueba que una persona usuaria pueda completar un caso real de extremo a extremo desde la interfaz.
