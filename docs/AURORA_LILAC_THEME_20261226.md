# AURORA RH: naturaleza con un acento lila

Solicitud de Juan, 26 de diciembre de 2026: mantener la naturaleza y los azules suaves, estandarizar la aplicación y añadir aproximadamente un 5% de lila.

## Cambio

`app/aurora-rh/nature.css` concentra la paleta de Aurora. Fondo, panel, superficie elevada, campos y bordes mezclan exactamente 5% de `#c6ace7` con su base gris/azulada mediante `color-mix`. El 5% describe esa mezcla, no una medición del área de píxeles de cada pantalla.

El acento más visible queda en selección, foco de teclado, indicadores pequeños, enlaces y botones claros. No se tiñen el video, las fotografías ni el logotipo. Los estados de error, advertencia y éxito mantienen su significado.

Se normalizaron superficies que aún conservaban azules o verdes anteriores: tablas, filtros, biblioteca, preguntas, tarjetas legales, biométricos, protocolo, borrador de correo, historial, captura socioeconómica y configuración. Se mantienen estructura, tamaños y puntos de adaptación existentes.

La recuperación de acceso ahora usa el contenedor, marca, panel y controles de Aurora; se retiraron sus colores y tipografía independientes. La acción de canje y las reglas de recuperación no cambian.

## Alcance de la revisión

- Inicio, checador, práctica y recuperación heredan el mismo layout y tema.
- Los módulos internos de `AuroraApp` comparten los componentes y selectores del tema.
- Los temas legales mantienen colores por categoría; las fotografías aportan el color natural.
- La captura de cámara mantiene su fondo oscuro funcional.
- El enlace de entrada situado en ARIA conserva el estilo de su página anfitriona.
- No se modifican datos, consultas, reglas legales, roles ni permisos.

## Comprobaciones

- Parseo de las seis hojas CSS con PostCSS sin errores.
- 40 pruebas existentes de acceso, recuperación, PWA y práctica aprobadas.
- Contraste calculado de la paleta: texto principal/panel 11.47:1; texto secundario/panel 7.28:1; botón principal 10.55:1; filtro seleccionado 6.97:1; enlace/panel 8.01:1; foco/panel 6.53:1. No constituye una auditoría completa de accesibilidad.
- La evidencia de CI, despliegue y comprobación visual se registra en el PR y en Notion al concluir la publicación.

No se declara comprobada cada pantalla privada ni el uso en teléfono físico sin esa prueba específica.
