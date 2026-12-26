# Aurora · colibrí en Inicio y naturaleza ligada a RH

Fecha: 26 de diciembre de 2026, America/Mexico_City.

## Cambio solicitado

El panel de Inicio todavía utilizaba el paisaje de lago. Ahora selecciona el mismo video real de colibrí que el acceso público mediante `AuroraNatureVideo kind="hummingbird"`. El encuadre de escritorio coloca la cabeza a la derecha y oscurece el área de lectura; en móvil reserva espacio superior para el ave y sitúa el texto debajo. El video sigue ocupando todo el recuadro, sin controles visibles, sin audio y con reproducción en bucle. Se mantienen ahorro de datos, movimiento reducido e imagen de respaldo.

No se agrega otra descarga de video: ambos paneles usan `/aurora-rh/hummingbird-loop-5min.mp4`. El archivo tiene 300 segundos a partir de un ciclo de veinte segundos repetido quince veces; no es una grabación única de cinco minutos. Procedencia, licencia y hashes del video están en `AURORA_WEB_NATURE_PWA_20261226.md`.

## Portadas

| Acción | Imagen | Texto breve |
| --- | --- | --- |
| Buscar candidato | Brote joven en un jardín de macetas de terracota | Talento para echar raíces. |
| Abrir expediente | Anillos de crecimiento de un árbol | Cada trayectoria deja huella. |
| Registrar jornada | Reloj de sol de piedra | Que cada hora cuente. |
| Atender un caso | Pasos de piedra que cruzan un arroyo hacia un sendero | Cada paso, con seguimiento. |

Las cuatro imágenes son generadas, de apariencia fotográfica; no son fotografías documentales. Se generaron juntas en una cuadrícula 2 × 2, sin texto ni interfaz, y se convirtieron a WebP sin alterar su composición. El archivo nuevo evita reutilizar la URL anterior que pudiera estar en caché.

- Archivo: `public/aurora-rh/nature-rh-covers.webp`.
- Resolución: 1254 × 1254; tamaño: 419,612 bytes.
- SHA-256: `0e48d62c255bbc359f48e257832ecce88b4836386ab7e186a6d74966db32a74b`.
- Generación: `exec-7db01124-3d7f-4507-8501-27df5cdd466a.png`.
- Se conservan el logotipo, la paleta piedra/carbón/azul grisáceo, los nombres explícitos de las acciones y sus destinos.

## Instalación móvil

La PWA ya fue publicada en la entrega anterior. La opción `Instalar Aurora` funciona antes y después de iniciar sesión; el navegador ofrece instalación nativa cuando está disponible y, en otro caso, instrucciones para su plataforma. En Samsung: abrir `https://aurora.jjcrm27.com/aurora-rh` en Chrome, pulsar `Instalar Aurora` y confirmar en el teléfono. Las actualizaciones requieren conexión y respetan las capturas pendientes; no requieren reinstalar.

La apertura y cierre de las instrucciones se comprobó de nuevo en Chrome de escritorio. Instalación física en Samsung/iPhone y actualización de una PWA instalada: **NO VERIFICADAS**. La app requiere conexión; no es un APK ni una publicación en tiendas.

## Verificación

- TypeScript: `npm run typecheck`, aprobado.
- ESLint del componente modificado: `npx eslint src/components/aurora/AuroraHome.tsx`, aprobado sin avisos.
- Pruebas automatizadas generales: `npm test`, 711 pruebas en 65 archivos aprobadas localmente. La CI se registra con el commit en Notion.
- Cambios limitados a `AuroraHome.tsx`, `nature.css`, la imagen WebP y esta documentación.
- La revisión visual del Inicio autenticado y el encuadre en dispositivo físico siguen **NO VERIFICADOS** en este corte; no se contaron como pruebas de producción.
- La evidencia de despliegue, comprobación HTTP de recursos, commit y CI se añade a la documentación maestra en Notion después de publicar.
