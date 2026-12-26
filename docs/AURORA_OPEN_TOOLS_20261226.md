# Herramientas abiertas investigadas — 26 diciembre 2026

Fuentes primarias consultadas; investigación técnica, no integración instalada. No se enviaron expedientes privados a Hugging Face, demos ni proveedores. No se contrataron APIs, GPU ni servicios. Las capacidades descritas por sus autores no constituyen una prueba en Aurora.

| Herramienta | Fuente primaria | Utilidad para Aurora | Estado y límite |
| --- | --- | --- | --- |
| Docling | https://github.com/docling-project/docling | Extraer texto, estructura y tablas de PDF/DOCX e imágenes; ofrece OCR y ejecución local | MIT. Candidato para documentos aportados; requiere prueba con archivos mexicanos y comparación contra original |
| Granite Docling V2 500M | https://huggingface.co/ibm-granite/granite-docling-v2-500m | Convertir imágenes de páginas a texto y estructura; modelo enlazado como sucesor en la ficha 258M | Apache-2.0. No instalado. Exactitud en documentos RH mexicanos, consumo y latencia NO VERIFICADOS. No sustituye validación humana |
| BGE-M3 | https://huggingface.co/BAAI/bge-m3 | Recuperación multilingüe, densa y dispersa, sobre documentos autorizados | MIT. Opcional para búsquedas futuras; se conserva búsqueda legal existente full-text/pg_trgm. No se activaron embeddings ni alojamiento pagado |
| Presidio | https://github.com/data-privacy-stack/presidio | Detectar y ocultar posibles datos personales antes de compartir un archivo | MIT. La ruta oficial anterior de Microsoft redirige a este repositorio. Configuración predeterminada inglesa; español y reconocedores mexicanos requieren adaptación y prueba |
| Tesseract | https://github.com/tesseract-ocr/tesseract | OCR abierto como línea base para escaneados | Apache-2.0. Ya estaba permitido para el cargador legal; ello no acredita OCR automático en captura de expedientes |

Presidio idiomas: https://github.com/data-privacy-stack/presidio/blob/main/docs/analyzer/languages.md . Los portales de documentación independientes de Presidio no respondieron mediante la herramienta de búsqueda; el archivo oficial del repositorio sí fue recuperado.

Granite 258M: https://huggingface.co/ibm-granite/granite-docling-258M . No se recomienda instalarlo por inercia: su ficha dirige a V2. No se descargó ningún modelo ni se ejecutó código remoto.

## Criterios para una integración posterior

- Conservar el archivo original y extraer a un borrador separado con página y procedencia.
- Presentar los campos sugeridos para confirmación humana antes de guardar.
- Medir lectura de nombres, fechas, tablas, acentos y texto escaneado con ejemplos ficticios; no adoptar una cifra global del fabricante como exactitud en Aurora.
- Procesar los archivos autorizados dentro de infraestructura propia; no usar demos públicas con datos de personas.
- No convertir ausencia de resultados en una comprobación favorable, ni deducir solvencia, antecedentes, aptitud psicológica o decisiones de empleo mediante estas herramientas.

## Lo que todavía no es una función de Aurora

Lectura automática de CV, OCR de adjuntos de expediente, cuestionario socioeconómico estructurado por sección, consulta a proveedores contratados, importación validada de sus informes y verificación humana de hallazgos. La carga de catálogo legal y la presencia de un archivo no equivalen a estas funciones.
