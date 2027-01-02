# Timón Face · SUCOA

El Sistema Universal de Corrección y Optimización Anticipada rige tanto material nuevo como publicado. Conserva el historial. Este archivo versiona el procedimiento. La bitácora maestra conserva cada corte, evidencia, riesgos y dictamen. El estado verificable es el SHA desplegado con su prueba de producción.

## Examen de aceptación

Una persona en México debe poder entender, comparar y obtener un recurso, comprobar su procedencia y volver a su búsqueda. Un enlace roto, una prueba engañosa, un dato perdido o una dependencia crítica incierta impiden aprobar el recorrido. Por cada requisito registrar ID, objetivo, dependencia, criterio, prueba, evidencia, resultado, riesgo, acción y estado. Usar VERIFICADO — CUMPLE, VERIFICADO — FALLA, NO VERIFICADO o NO APLICA — JUSTIFICADO. Distinguir conservar, corregir, optimizar, sustituir, investigar y completar.

1. **Preservación.** Fijar SHA, PR activos, estado de Git, proyecto y alias de producción. Enumerar rutas, configuraciones, activos e histórico. Aislar trabajo concurrente. Exigir restauración en copia y cero cambios laterales.
2. **Obtención.** Empezar con Hallmark público. Validar licencia, revisión, origen, archivos PK, CRC y SHA, entrada SKILL.md, apertura local y guardado autorizado. Rechazar archivos truncados o alterados. Nunca ejecutar paquetes no revisados. Distinguir fuente, instalación, SaaS y ZIP autorizado.
3. **Experiencia.** Probar en Chrome a 320, 360, 390, 430, 768, 1366 y 1920 px. Revisar todos los estados, contraste 4.5 para texto y 3 para texto grande y controles, teclado, foco, navegación, búsqueda, filtros, historial, compartir y videos. Conservar marca, Inicio y 13 guías. Verificar que cada portada explique un caso y conservar evidencia original por separado. Cada criterio visual debe llegar a 9/10 con evidencia por pantalla.
4. **Edición.** Revisar fuentes primarias, fecha de origen, corte, caso práctico, costo y límites. Separar popularidad, revisión documental y prueba. Verificar archivos previos y más reciente arriba. Proteger afiliados, contenido histórico y datos privados. Un solo editor por corte.
5. **Descubrimiento.** Validar canonical, HTML, enlaces, idioma, imágenes, datos estructurados pertinentes, 301 específicos, robots y mapas. Medir rendimiento e indexación por separado. Los conteos de mapas no acreditan indexación.
6. **Operación.** Verificar costos, permisos, fallos de red y datos, crecimiento y recuperación. Probar al validador con controles negativos. Revisar de componentes a objetivo, de objetivo a componentes, entre módulos, contra incidentes previos y ante cambios futuros. Registrar auditoría independiente desde el principio, CI general y específica, preview y producción READY en la misma revisión. Sin promedios que oculten fallos.

Revisar cada nivel desde objetivo, subsistemas y elementos hasta conexiones, funciones, interacciones, adversidad, tiempo, optimización, validación independiente y aceptación. Comparar alternativas con los mismos casos, incluyendo desempeño, costo, estabilidad y mantenimiento. Separar cobertura, construcción, cumplimiento, calidad, datos, integraciones, resistencia, regresiones, riesgos y preparación.

## Reproducción

Desde la raíz con dependencias del proyecto instaladas, ejecutar en un directorio temporal vacío.

```sh
out=$(mktemp -d)
node scripts/timon-build.mjs public/comunicacion-jj "$out"
npm test -- tests/timon-sucoa.test.ts
npm run lint
npm run typecheck
npm test
```

La prueba recorre todas las fichas compartibles. El flujo específico en GitHub comprueba ZIP y navegación. Comprobar además las páginas finales de la compilación. En cada corte editorial registrar la fecha de la fuente por separado. Cuando se conoce la hora editorial, añadir al article data-published-at con hora UTC ISO y Z. Para reconstrucciones fechadas usar scripts/timon-publicaciones.json con identificadores, PR, SHA, despliegue y primer READY, que es una referencia técnica. Si falta hora, se conserva la fecha editorial diaria del archivo por URL inequívoca y, en último término, la fecha anterior. El mapa de noticias es una instantánea de compilación. Revisar vencimientos de 48 horas incluso en días sin edición.

## Registro inicial de defectos · base 2af5b809

- **D01.** La plantilla de ficha resumía los datos y omitía pruebas al compartir. Verificar en HTML controles, reseñas, plataformas, recursos, imágenes originales, clips y tutoriales de cada ficha, incluidas las que no tienen paquete. Preservar fuente y versión. La prueba de regresión debe fallar si se retira la evidencia.
- **D02.** La fecha de lanzamiento de terceros se interpretaba como publicación local. Cotejar noticias antiguas recién incorporadas, límite de 48 horas, fechas futuras, mapa vacío y fechas contradictorias. Verificar también JSON-LD y fecha visible.
- **D03.** La portada reutilizaba la prueba a escala ilegible y los botones se repartían en distintas filas. Al agrupar controles apareció un recorte en móvil por una altura heredada. Comprobar dimensiones de hijos contra contenedor, botón de descarga completo, compartir por teclado y reproducción en ficha. Revisar cada nueva portada tanto en biblioteca como al compartir.
- **D04.** El buscador de la biblioteca se mueve por JavaScript fuera del formulario. Verificar el ancho después de hidratar. La portada y la biblioteca tienen selectores distintos.

Si falla una integración, detener la promoción. Antes de fusionar se descarta únicamente la propuesta. Después, revertir solo el commit de integración en un PR revisado sobre main vigente. Comparar el inventario y repetir el examen. No restaurar a ciegas todo el proyecto compartido ni cambiar DNS.
