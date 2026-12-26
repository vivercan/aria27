# Aurora · acceso amplio, naturaleza e instalación

Fecha: 26 de diciembre de 2026, America/Mexico_City.

## Comportamiento

- Acceso de escritorio en dos columnas, con formulario compacto y paisaje. Pantallas pequeñas y zoom conservan desplazamiento para no ocultar acciones.
- Paleta carbón, piedra y azul grisáceo; las portadas muestran bosque, río, montañas y flores. Los nombres de acciones y módulos siguen siendo explícitos.
- Doce mensajes de doble lectura contextual en el inicio, además de acceso, tarjetas y formatos. El texto cambia cada 24 segundos; el video no se reinicia ni cambia de paisaje.
- Video decorativo exclusivamente dentro del recuadro principal: 1920 × 1080, 24 fps, 300 segundos, sin pista de audio, controles, contador ni pantalla completa. `loop`, `muted` y `playsInline`.
- El video respeta movimiento reducido, ahorro de datos y visibilidad de la pestaña. Si la reproducción automática no está disponible, conserva el cartel.
- Instalación disponible antes y después de iniciar sesión. Usa el diálogo nativo cuando el navegador lo proporciona; en otro caso muestra instrucciones para Android, iOS o escritorio. Instalar sigue requiriendo la confirmación del usuario en su dispositivo.
- La versión publicada se consulta al abrir, recuperar foco/conexión y cada minuto. Se difiere la recarga si hay captura, formulario modificado, modal, carga o una sección sensible. Se evita repetir recargas con el mismo identificador.
- El service worker sirve la navegación desde red y no almacena expedientes, credenciales ni datos privados offline. La app necesita conexión para operar. Las instalaciones anteriores reciben este comportamiento al abrir o recargar esta versión por primera vez.

## Procedencia del material visual

Las portadas y el paisaje son material generado, no fotografías documentales. El archivo de cinco minutos se compone de repeticiones suavizadas de una toma generada de diez segundos; no representa cinco minutos de acontecimientos únicos.

Video de origen: tarea Runway `86d16523-7f25-4b5a-b7c8-cc616e81e708`, generación silenciosa, sin referencias musicales. El enlace temporal del proveedor no se usa en producción. Las imágenes son un mosaico generado con cuatro paisajes, convertido a WebP.

| Archivo | Tamaño / propiedad | SHA-256 |
| --- | --- | --- |
| `public/aurora-rh/nature-covers.webp` | 416,078 bytes; 1254 × 1254 | `a01b5cd1371b5669bef36132e3774630dde178f93634b4e5ef7079fd0f18600e` |
| `public/aurora-rh/nature-loop-5min.mp4` | 47,032,807 bytes; H.264, 300 segundos, sin audio | `62b43a529eb8306ceff07a0a3f6265ac3b1d4470b4a493edfe2f02ee061a795b` |
| `public/aurora-rh/nature-poster.jpg` | Cartel extraído del video | `8260a33de1d499da42f56983109c65ca16333e8cfe2eedc2ddc4970c82a4973b` |

El video usa un fundido de un segundo entre el final y el inicio; se toma el tramo cerrado de nueve segundos, se ajusta a diez y se concatena treinta veces. H.264, CRF 31, límite 1200 kbps, búfer 2400 kbps y `faststart`. Se descarga progresivamente, sin base64 ni peticiones al proveedor de generación.

El repositorio conserva `assets/aurora/nature-loop-5min.mp4.br` (1,566,540 bytes). `scripts/aurora/prepare-web-media.mjs` lo descomprime y verifica su SHA-256 durante instalación, desarrollo y compilación. El despliegue sirve un MP4 normal de 47 MB; no requiere Brotli en el navegador ni conexión al generador. La compresión de almacenamiento aprovecha la repetición de datos y no modifica la calidad audiovisual.

## Verificación local

- Vitest: 711 pruebas, 65 archivos, todas aprobadas. Quince pruebas nuevas de actualización e identificación de plataforma en `tests/aurora-pwa.test.ts`.
- Python FaceID: 11 pruebas aprobadas. No se modifica el servicio facial.
- ESLint general: cero errores; conserva 532 advertencias del repositorio. No se desactivan reglas.
- TypeScript: aprobado antes del empaquetado final.
- Compilación Next.js completa: aprobada con variables ficticias de CI.
- FFprobe: duración exacta 300 segundos, 1920 × 1080, 24 fps, un único stream de video, ninguna pista de audio.

Las pruebas de lógica y la medición del archivo no acreditan instalación en un teléfono físico, WebAuthn físico ni revisión visual del área autenticada. El resultado del despliegue y de la revisión web se registra en la documentación maestra de Notion con su commit.
