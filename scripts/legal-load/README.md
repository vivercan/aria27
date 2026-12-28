# Archivo legal de AURORA RH

Carga de contenido, catálogos y reglas como datos. No modifica pantallas, multitenencia, asistente ni motor de cálculo. Todo permanece `no_revisado`.

## Qué conserva

- `manifests/`: instantánea de procedencia recuperada de las tablas reales. Incluye URL oficial, SHA-256, descarga, jurisdicción, fechas explícitas y evidencias. Fechas desconocidas permanecen `null`.
- `archive.py`: descarga secuencial, lista cerrada de hosts oficiales, control de redirecciones, tres intentos con backoff y mínimo un segundo entre solicitudes. Extracción literal, alternativa pdfplumber y OCR español por página cuando hace falta.
- `load.py`: fases 1–6, simulación sin red, reanudación e inserción por `(source_url, content_hash)` con conflictos ignorados. No cambia registros revisados por personas.
- `intake.py`: añade fuentes oficiales seleccionadas con título y hash esperados. Las fechas sólo se aceptan con cita literal. Descarga y verifica cada objeto; reanuda sin reescribir versiones ni índices anteriores. Los manuales conservan texto completo sin convertir referencias en artículos propios.
- `nom_status.py`: incorpora el estado explícito de las fichas oficiales PLATIICA archivadas, sin alterar el texto ni el ámbito de las NOM. Rechaza discrepancias de identidad o fecha DOF.
- `nom_fields.py`: crea versiones del catálogo con el ámbito literal completo (incluidas excepciones), sin confundir el índice de contenido con el cuerpo. Toda afirmación adicional de vigencia conserva su fuente; no reemplaza revisión humana.
- `export-templates.mjs`: reutiliza `src/lib/aurora/export-document.ts`. Conserva los cuerpos heredados; no redacta cláusulas. Los seis formatos oficiales se conservan como PDF original, sin simular Word oficial.
- `verify.py`: relee filas y bytes de producción, compara hashes, substrings y citas; comprueba las cuatro búsquedas y los cuerpos de PDF/Word.
- `reindex.py`: prepara el índice corregido de artículos con reconstrucción exacta del texto completo. Exige `--document-id` y `--apply`; sin este último no modifica la base.
- `test_loader.py` y `check_exports.py`: pruebas de datos y de los archivos realmente generados. No certifican revisión jurídica ni pruebas de dispositivo.

## PowerShell 7

Desde la raíz del repositorio, con Python 3.12 y Node 24:

```powershell
$env:PYTHONUTF8 = '1'
$env:OMP_THREAD_LIMIT = '1'
py -3.12 -m venv _local/.venv-legal
& ./_local/.venv-legal/Scripts/python.exe -m pip install -r scripts/legal-load/requirements.txt
npm ci --no-audit --no-fund
& ./_local/.venv-legal/Scripts/python.exe scripts/legal-load/load.py --dry-run --resume
& ./_local/.venv-legal/Scripts/python.exe -m unittest discover -s scripts/legal-load -p test_loader.py -v
```

Para escribir se requieren `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` en el entorno del proceso. También se admite `--connection-file` con JSON privado `{ "url": "...", "key": "..." }` fuera del repositorio. Nunca pegar claves en comandos, informes, GitHub o Notion. El cargador sólo imprime errores resumidos.

```powershell
& ./_local/.venv-legal/Scripts/python.exe scripts/legal-load/load.py --resume
& ./_local/.venv-legal/Scripts/python.exe scripts/legal-load/load.py --resume --only=2
& ./_local/.venv-legal/Scripts/python.exe scripts/legal-load/load.py --resume --only=6
node scripts/legal-load/export-templates.mjs _local/legal-load-run/exports
& ./_local/.venv-legal/Scripts/python.exe scripts/legal-load/check_exports.py _local/legal-load-run/exports
npm run typecheck
npm run lint
npm test -- tests/aurora
```

Para repetir las incorporaciones complementarias, primero simular y luego aplicar. `--apply` es necesario en estas dos utilidades; omitirlo sólo prepara archivos locales o verifica datos:

```powershell
& ./_local/.venv-legal/Scripts/python.exe scripts/legal-load/intake.py --sources scripts/legal-load/manifests/supplemental-sources-20261222.json --dry-run --only=3
& ./_local/.venv-legal/Scripts/python.exe scripts/legal-load/intake.py --sources scripts/legal-load/manifests/supplemental-sources-20261222.json --resume --only=3 --apply
& ./_local/.venv-legal/Scripts/python.exe scripts/legal-load/intake.py --sources scripts/legal-load/manifests/supplemental-manuals-20261222.json --resume --only=1 --apply
& ./_local/.venv-legal/Scripts/python.exe scripts/legal-load/nom_fields.py --dry-run --only=2
& ./_local/.venv-legal/Scripts/python.exe scripts/legal-load/nom_fields.py --resume --only=2 --apply
```

Para OCR, `TESSDATA_PREFIX` puede apuntar al directorio local que contiene `spa.traineddata`. La reanudación del complemento verifica las extracciones ya guardadas y se detiene por documento si difieren; no convierte diferencias del OCR en nuevas versiones silenciosas.

El OCR requiere Tesseract, su modelo español `spa` y Poppler (`pdftoppm`) en PATH. Se instalan desde sus distribuciones oficiales; no se usa Docker ni PostgreSQL local. Sin OCR disponible, el documento afectado se registra como fallo, no se inventa su contenido.

## Reanudación y límites

El manifiesto es un corte fechado, no un rastreador que invente nuevas equivalencias. Si una URL ahora devuelve otro hash, se registra `Source changed` y se omiten sus datos derivados hasta revisar la nueva versión. No se aplican automáticamente las cifras de un documento antiguo a uno nuevo.

`--resume` consulta la base; no depende únicamente de checkpoints locales. El guardado usa nombres inmutables por hash y confirma cada subida con una descarga. La fase 6 siempre vuelve a leer los objetos remotos. Las exportaciones locales se reutilizan; una regeneración con metadatos binarios diferentes produce una versión nueva por hash.

La lista de hosts incluye el dominio real del CFCRL (`centrolaboral.gob.mx`) y portales oficiales estatales identificados durante la carga. No se permite una redirección arbitraria a cualquier dominio `.gob.mx`.

Los textos íntegros están en `legal_documents`, los fragmentos literales en `legal_articles`, y los originales en el bucket privado `legal-raw`. Los registros de autoridades representan verificación documental; no acreditan llamadas, visita o actualización de teléfonos. Las juntas se marcan como legado.

## Reindexación aplicada

La migración `20261224163619_aurora_legal_linear_verification.sql` está registrada y aplicada en Supabase. Sustituye la validación cuadrática por reconstrucción exacta del original, mantiene acceso exclusivo del servicio, protege documentos/artículos revisados por humanos y elimina el helper temporal. Límites: bloqueo 3 segundos y sentencia 30 segundos.

El 24/12/2026 se reindexaron LFT (1,321 → 1,411 fragmentos, incluidos sufijos e historial) y la ley de vivienda de trabajadores de la educación de Coahuila (94 → 94). Se preservaron texto completo y hash de ambos documentos. Seis solicitudes inválidas fueron rechazadas sin modificar filas.

```powershell
& ./_local/.venv-legal/Scripts/python.exe scripts/legal-load/reindex.py --document-id 4d2d7009-6b49-52ab-acb3-5767f717c1a1 --document-id b77832fb-11a0-545a-aab4-c18df87b75f1 --dry-run
& ./_local/.venv-legal/Scripts/python.exe scripts/legal-load/reindex.py --document-id 4d2d7009-6b49-52ab-acb3-5767f717c1a1 --document-id b77832fb-11a0-545a-aab4-c18df87b75f1 --apply --resume
& ./_local/.venv-legal/Scripts/python.exe scripts/legal-load/intake.py --sources scripts/legal-load/manifests/supplemental-nom-status-20261224.json --only=2 --apply --resume
& ./_local/.venv-legal/Scripts/python.exe scripts/legal-load/nom_status.py --only=2 --apply --resume
& ./_local/.venv-legal/Scripts/python.exe scripts/legal-load/intake.py --sources scripts/legal-load/manifests/supplemental-states-20261224.json --only=3 --apply --resume
```

PLATIICA (`platiica.economia.gob.mx`) fue autorizado expresamente como fuente adicional el 24/12/2026. Las fichas se conservan completas; los estados anteriores permanecen en el historial. El catálogo no equivale a revisión por abogado. Las nuevas copias estatales son de portales oficiales: Tlaxcala declara corte 05/06/2026; Hidalgo conserva explícitamente una copia **histórica de 2022**.

## Evidencia histórica del corte anterior a la publicación

Este párrafo conserva el alcance anterior. La publicación del 24/12 descrita en la sección siguiente resolvió la conexión del catálogo y amplió las 28 fichas a modelos; los informes nuevos prevalecen para el estado actual.

Ver [cierre técnico del 24/12](../../docs/AURORA_LEGAL_CONTINUATION_20261224.md), [continuación anterior](../../docs/AURORA_LEGAL_SUPPLEMENT_20261222.md), [corte anterior](../../docs/AURORA_LEGAL_LOAD_20261222.md) y [PR 172](https://github.com/vivercan/aria27/pull/172). La carga no sustituye los catálogos de la interfaz; esa conexión requiere trabajo posterior fuera de este alcance. Los 28 documentos nuevos son fichas de preparación con citas, no 28 contratos listos para firmar. Los 36 cuerpos previos se conservaron íntegros y sus citas son contextuales, no un dictamen de cada cláusula.
# Continuación del 24 de diciembre: modelos y acceso al archivo

Los 28 modelos nuevos se amplían con redacción propia, campos concretos y citas
por sección. Siguen `no_revisado`; no se convierten en formatos oficiales ni en
documentos aprobados para firma. Las 36 bases previas y las versiones históricas
permanecen intactas. `upgrade_templates.py` agrega versiones inmutables y compara
el cuerpo de PDF/DOCX después de exportar. `--resume` reconoce el hash del modelo
para no generar otra versión por las fechas internas del PDF o Word.

```powershell
python scripts/legal-load/upgrade_templates.py --dry-run --only=4 --directory ./_local/modelos
python scripts/legal-load/upgrade_templates.py --apply --resume --only=4 --directory ./_local/modelos
python scripts/legal-load/intake.py --sources scripts/legal-load/manifests/supplemental-current-20261224.json --apply --resume --only=3 --directory ./_local/actualizaciones
python scripts/legal-load/intake.py --sources scripts/legal-load/manifests/supplemental-hidalgo-20261224.json --apply --resume --only=3 --directory ./_local/hidalgo
python -m unittest discover -s scripts/legal-load -p 'test_*.py' -v
```

Usar las mismas variables privadas de conexión descritas abajo. Nunca guardar sus
valores en GitHub. El endpoint nuevo `/api/aurora/legal` utiliza la sesión Aurora
existente, pagina documentos y artículos, consulta el índice de texto completo y
expone directorios, NOM y reglas como datos. `/api/aurora/legal/download` comprueba
SHA-256 antes de devolver el original privado. No admite rutas libres.

Los machotes archivados se personalizan como copia del espacio existente. No se
modifican los registros globales desde el editor. Las fuentes originales de las
pantallas se conservan como referencias adicionales y respaldo.


## Continuación del 25 de diciembre

Los manifiestos `supplemental-phase{1,2,3}-20261225.json` incorporan siete originales:
LFTSE, consolidación y publicación oficial de Guanajuato, ficha institucional de
procedencia, Constitución CDMX (corte 08/10/2026), solicitud electrónica pública
CFCRL y formato original del CCL Querétaro. Este último es **local, no federal**.
El PDF del Congreso de Guanajuato está en su bucket oficial de S3, enlazado desde
la ficha institucional de Celaya; no se permite cualquier bucket de Amazon.
La Constitución procede del IECM y no se presenta como ley burocrática local.

La página inicial del servicio CFCRL ya estaba archivada con el mismo SHA-256.
Se conserva su extracción original, cuyos separadores son saltos de línea.
La comprobación de reanudación no la sustituye por una extracción con espacios.

```powershell
$conexion = 'C:/ruta-privada/connection.json'
1..3 | ForEach-Object {
    python scripts/legal-load/intake.py --sources "scripts/legal-load/manifests/supplemental-phase${_}-20261225.json" --only=$_ --directory ./_local/cierre-20261225 --dry-run
    python scripts/legal-load/intake.py --sources "scripts/legal-load/manifests/supplemental-phase${_}-20261225.json" --only=$_ --directory ./_local/cierre-20261225 --apply --resume --connection-file $conexion
}
python scripts/legal-load/load.py --only=4 --resume --directory ./_local/cierre-20261225 --connection-file $conexion
python scripts/legal-load/load.py --only=5 --resume --directory ./_local/cierre-20261225 --connection-file $conexion
python scripts/legal-load/load.py --only=6 --resume --directory ./_local/cierre-20261225 --connection-file $conexion
```

Tesseract requiere el modelo español para seis páginas del Periódico Oficial de
Guanajuato. Su OCR sigue pendiente de revisión humana. El índice reconoce ahora
encabezados «TRANSITORIOS DEL DECRETO...» y ordinales compuestos; conserva cada
fragmento como un intervalo exacto del texto extraído. El cambio no reindexa
masivamente documentos existentes: la utilidad requiere IDs explícitos y protege
los registros revisados por personas. Los originales y el texto completo nunca
se reemplazan con una redacción generada.

## Seguimiento estatal y antecedentes excluidos · 25 de diciembre

`supplemental-procedure-20261225.json` añade los lineamientos CFCRL publicados
el 17/02/2021, íntegros y con OCR donde corresponde. El manual CFCRL ya archivado,
página 77, describe el acuse CGCI-01 como documento generado por SINACOL; no es
un PDF en blanco. Esta observación no certifica que no exista otro formulario.

`supplemental-state-followup-20261225.json` añade dos compilaciones del Congreso
de Campeche, la de Colima con reforma declarada 28/02/2026 y los índices oficiales
de Campeche y Jalisco. Se conservan las advertencias de consulta y el alcance
municipal indicado en la segunda ley de Campeche. El índice de Jalisco enlaza
la copia de 2023 ya archivada: su antigüedad no permite inventar otra reforma.

`excluded-proposals-20261225.json` usa `catalog_action: evidence_only`: almacena
el PDF original de una iniciativa CDMX en el bucket privado, con hash y metadatos
en `fetch_log`, sin crear fuentes, documentos ni artículos del catálogo legal.
`--resume` no repite el evento de exclusión por URL/hash. No es ley promulgada.

El índice acepta el prefijo `ARTÍCULO` en mayúsculas antes de transitorios
ordinales. `word-numbered-sources.json` habilita, sólo para la fuente inspeccionada
de Campeche, números escritos como «Ciento Sesenta Y Tres». No se convierten en
números arábigos ni se modifica el texto. El reindexador requiere IDs explícitos,
hash coincidente, reconstrucción literal y ausencia de revisión humana.

```powershell
$conexion = 'C:/ruta-privada/connection.json'
python scripts/legal-load/intake.py --sources scripts/legal-load/manifests/supplemental-procedure-20261225.json --only=1 --dry-run
python scripts/legal-load/intake.py --sources scripts/legal-load/manifests/supplemental-procedure-20261225.json --only=1 --apply --resume --connection-file $conexion --directory ./_local/seguimiento/fase1
python scripts/legal-load/intake.py --sources scripts/legal-load/manifests/supplemental-state-followup-20261225.json --only=3 --apply --resume --connection-file $conexion --directory ./_local/seguimiento/fase3
python scripts/legal-load/intake.py --sources scripts/legal-load/manifests/excluded-proposals-20261225.json --only=3 --apply --resume --connection-file $conexion --directory ./_local/seguimiento/antecedentes
python scripts/legal-load/load.py --only=6 --resume --connection-file $conexion --directory ./_local/seguimiento/verificacion
```

Se necesita Tesseract con el modelo español (`spa`). Si se instala en un directorio
privado, definir `$env:TESSDATA_PREFIX = 'C:/ruta/tessdata'`. Los errores de fuente
y su HTTP conocido se registran; un 503 nunca cuenta como documento descargado.
La comprobación de originales incluye también los antecedentes excluidos.

La comprobación de la API publicada acepta `--supplement` repetido. Para una
fuente incorporada compara el registro, su índice y el hash de la descarga. Para
un antecedente excluido exige que no esté en el catálogo y que los endpoints de
documento y descarga respondan 404 a su ID. Usa una sesión obtenida por el acceso
normal; el archivo de cookies permanece fuera del repositorio y se elimina al
cerrar la sesión. No se exportan secretos en el informe.

```powershell
python scripts/legal-load/smoke_published.py `
    --cookie-file 'C:/ruta-privada/aurora-cookie.json' `
    --output './_local/seguimiento/published-api.json' `
    --supplement scripts/legal-load/manifests/supplemental-procedure-20261225.json `
    --supplement scripts/legal-load/manifests/supplemental-state-followup-20261225.json `
    --supplement scripts/legal-load/manifests/excluded-proposals-20261225.json
```

## Guías oficiales de apoyo — 27 de diciembre de 2026

`manifests/supplemental-guides-20261227.json` incorpora 32 PDF originales,
917 páginas: 14 guías informativas y un protocolo de STPS, 15 recursos ELSSA
del IMSS, y el manual y directorio de reparto de utilidades 2026 del SAT.
Cada entrada fija su SHA-256, procedencia y alcance; ninguna crea artículos
normativos. Las ediciones históricas y el OCR parcial se conservan identificados.
La descarga y extracción no equivalen a revisión jurídica: estado `no_revisado`.

```powershell
python scripts/legal-load/intake.py --sources scripts/legal-load/manifests/supplemental-guides-20261227.json --only=1 --dry-run
python scripts/legal-load/intake.py --sources scripts/legal-load/manifests/supplemental-guides-20261227.json --only=1 --apply --resume --connection-file $conexion --directory ./_local/guias-20261227
```

Los PDF/Word de más de 4 MB se entregan desde Storage mediante un enlace privado
de 60 segundos, después de autenticar, validar la ruta y comprobar el hash del
original. Así se evita el límite de respuesta de Vercel. Los HTML mantienen la
descarga inerte. La comprobación publicada limita la cookie de Aurora a su host
HTTPS y conserva la verificación de hash al seguir la redirección.

El inventario verificable está en `docs/evidence/legal-load/20261227-guides/`.
