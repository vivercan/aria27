// Async imports preserve this CLI entry point without require().
(async () => {
const { createClient } = (await import("@supabase/supabase-js"));
const sb = createClient(
  "https://yhylkvpynzyorqortbkk.supabase.co",
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InloeWxrdnB5bnp5b3Jxb3J0YmtrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjUxNjgzOTYsImV4cCI6MjA4MDc0NDM5Nn0.j6R9UeyxJvGUiI5OGSgULYU559dt9lkTeIAxbkeLkIo"
);

const newProducts = [
  {sku:"SALU-0001",name:"Gel antibacterial 1L",description:"Dispensador",unit:"PIEZA",category:"Salud e higiene"},
  {sku:"SALU-0002",name:"Gel antibacterial 500ml",description:"Portátil",unit:"PIEZA",category:"Salud e higiene"},
  {sku:"SALU-0003",name:"Jabón líquido antibacterial 1L",description:"Para dispensador",unit:"PIEZA",category:"Salud e higiene"},
  {sku:"SALU-0004",name:"Jabón líquido antibacterial 5L",description:"Galón recarga",unit:"GALON",category:"Salud e higiene"},
  {sku:"SALU-0005",name:"Tapabocas desechable caja 50",description:"Tricapa",unit:"CAJA",category:"Salud e higiene"},
  {sku:"SALU-0006",name:"Tapabocas N95 caja 20",description:"Para polvo fino",unit:"CAJA",category:"Salud e higiene"},
  {sku:"SALU-0007",name:"Toallitas desinfectantes bote 80",description:"Multiusos",unit:"BOTE",category:"Salud e higiene"},
  {sku:"SALU-0008",name:"Alcohol isopropílico 1L",description:"70%",unit:"PIEZA",category:"Salud e higiene"},
  {sku:"SALU-0009",name:"Vendas elásticas 10cm",description:"Primeros auxilios",unit:"PIEZA",category:"Salud e higiene"},
  {sku:"SALU-0010",name:"Gasas estériles paq 100",description:"7.5x5cm",unit:"PAQUETE",category:"Salud e higiene"},
  {sku:"SALU-0011",name:"Cinta micropore",description:"Adhesiva médica",unit:"PIEZA",category:"Salud e higiene"},
  {sku:"SALU-0012",name:"Curitas caja 100",description:"Adhesivas",unit:"CAJA",category:"Salud e higiene"},
  {sku:"SALU-0013",name:"Suero oral sobres caja 12",description:"Rehidratación",unit:"CAJA",category:"Salud e higiene"},
  {sku:"SALU-0014",name:"Bloqueador solar FPS50 1L",description:"Industrial",unit:"PIEZA",category:"Salud e higiene"},
  {sku:"SALU-0015",name:"Repelente insectos aerosol",description:"12 horas",unit:"PIEZA",category:"Salud e higiene"},
  {sku:"SALU-0016",name:"Solución oftálmica 15ml",description:"Lavaojos",unit:"PIEZA",category:"Salud e higiene"},
  {sku:"SALU-0017",name:"Férula inmovilizadora brazo",description:"Emergencias",unit:"PIEZA",category:"Salud e higiene"},
  {sku:"SALU-0018",name:"Camilla rígida rescate",description:"Plástica",unit:"PIEZA",category:"Salud e higiene"},
  {sku:"SALU-0019",name:"Dispensador gel/jabón pared",description:"Acero inoxidable",unit:"PIEZA",category:"Salud e higiene"},
  {sku:"SALU-0020",name:"Termómetro infrarrojo",description:"Sin contacto",unit:"PIEZA",category:"Salud e higiene"},
  {sku:"PAPE-0060",name:"Toner impresora láser negro",description:"Compatible HP/Brother",unit:"PIEZA",category:"Papeleria y oficina"},
  {sku:"PAPE-0061",name:"Toner impresora láser color",description:"Compatible",unit:"PIEZA",category:"Papeleria y oficina"},
  {sku:"PAPE-0062",name:"Hojas bond carta paq 500",description:"75g blancas",unit:"PAQUETE",category:"Papeleria y oficina"},
  {sku:"PAPE-0063",name:"Hojas bond oficio paq 500",description:"75g blancas",unit:"PAQUETE",category:"Papeleria y oficina"},
  {sku:"PAPE-0064",name:"Plano impreso doble carta",description:"Impresión plotter",unit:"PIEZA",category:"Papeleria y oficina"},
  {sku:"PAPE-0065",name:"Rollo papel plotter 36 pulgadas",description:"Bond 90g",unit:"ROLLO",category:"Papeleria y oficina"},
  {sku:"PAPE-0066",name:"Folder manila carta paq 100",description:"Color crema",unit:"PAQUETE",category:"Papeleria y oficina"},
  {sku:"PAPE-0067",name:"Folder manila oficio paq 100",description:"Color crema",unit:"PAQUETE",category:"Papeleria y oficina"},
  {sku:"PAPE-0068",name:"Bitácora de obra 100 hojas",description:"Foliada triplicado",unit:"PIEZA",category:"Papeleria y oficina"},
  {sku:"PAPE-0069",name:"Libreta profesional 100 hojas",description:"Cuadrícula",unit:"PIEZA",category:"Papeleria y oficina"},
  {sku:"PAPE-0070",name:"Marcador permanente negro",description:"Punta fina",unit:"PIEZA",category:"Papeleria y oficina"},
  {sku:"PAPE-0071",name:"Cinta masking tape 48mm",description:"Para rotular",unit:"PIEZA",category:"Papeleria y oficina"},
  {sku:"PAPE-0072",name:"Memoria USB 64GB",description:"USB 3.0",unit:"PIEZA",category:"Papeleria y oficina"},
  {sku:"PAPE-0073",name:"Disco duro externo 1TB",description:"USB 3.0 portátil",unit:"PIEZA",category:"Papeleria y oficina"},
  {sku:"PAPE-0074",name:"Sello oficial empresa",description:"Personalizado",unit:"PIEZA",category:"Papeleria y oficina"},
  {sku:"LIMP-0060",name:"Desinfectante multiusos 5L",description:"Concentrado",unit:"GALON",category:"Limpieza"},
  {sku:"LIMP-0061",name:"Escoba industrial",description:"Cerdas duras",unit:"PIEZA",category:"Limpieza"},
  {sku:"LIMP-0062",name:"Recogedor industrial",description:"Metálico",unit:"PIEZA",category:"Limpieza"},
  {sku:"LIMP-0063",name:"Trapeador industrial",description:"Algodón 600g",unit:"PIEZA",category:"Limpieza"},
  {sku:"LIMP-0064",name:"Cubeta 20L plástica",description:"Con asa",unit:"PIEZA",category:"Limpieza"},
  {sku:"LIMP-0065",name:"Guantes de hule par",description:"Para limpieza",unit:"PAR",category:"Limpieza"},
  {sku:"LIMP-0066",name:"Contenedor basura 120L c/ruedas",description:"Plástico con tapa",unit:"PIEZA",category:"Limpieza"},
  {sku:"LIMP-0067",name:"Contenedor basura 240L c/ruedas",description:"Plástico con tapa",unit:"PIEZA",category:"Limpieza"},
  {sku:"LIMP-0068",name:"Bolsa basura roja 90x120 paq 25",description:"Residuos peligrosos",unit:"PAQUETE",category:"Limpieza"},
  {sku:"LIMP-0069",name:"Desodorante baño portátil 20L",description:"Químico azul",unit:"GALON",category:"Limpieza"},
  {sku:"SANI-0001",name:"Renta baño portátil mensual",description:"Con servicio limpieza",unit:"MES",category:"Sanitarios obra"},
  {sku:"SANI-0002",name:"Renta baño portátil PcD mensual",description:"Accesible discapacidad",unit:"MES",category:"Sanitarios obra"},
  {sku:"SANI-0003",name:"Renta lavamanos portátil mensual",description:"Con jabón y toalla",unit:"MES",category:"Sanitarios obra"},
  {sku:"SANI-0004",name:"Servicio limpieza sanitarios",description:"Semanal por unidad",unit:"SERVICIO",category:"Sanitarios obra"},
  {sku:"SANI-0005",name:"Tinaco 1100L para agua",description:"Rotoplas negro",unit:"PIEZA",category:"Sanitarios obra"},
  {sku:"SANI-0006",name:"Bomba de agua 1HP",description:"Periférica",unit:"PIEZA",category:"Sanitarios obra"},
  {sku:"COME-0001",name:"Servicio de comida por persona",description:"Comida corrida caliente",unit:"SERVICIO",category:"Comedor obra"},
  {sku:"COME-0002",name:"Agua purificada garrafón 20L",description:"Para bebederos",unit:"GARRAFON",category:"Comedor obra"},
  {sku:"COME-0003",name:"Hielo bolsa 5kg",description:"Para hieleras",unit:"BOLSA",category:"Comedor obra"},
  {sku:"COME-0004",name:"Vaso desechable 12oz paq 50",description:"Biodegradable",unit:"PAQUETE",category:"Comedor obra"},
  {sku:"COME-0005",name:"Plato desechable paq 50",description:"Biodegradable",unit:"PAQUETE",category:"Comedor obra"},
  {sku:"COME-0006",name:"Cubiertos desechables paq 50",description:"Biodegradable",unit:"PAQUETE",category:"Comedor obra"},
  {sku:"COME-0007",name:"Hielera 60L",description:"Portátil",unit:"PIEZA",category:"Comedor obra"},
  {sku:"COME-0008",name:"Sales de rehidratación oral paq 12",description:"Polvo para preparar",unit:"PAQUETE",category:"Comedor obra"},
  {sku:"COME-0009",name:"Bebida isotónica 600ml",description:"Gatorade o similar",unit:"PIEZA",category:"Comedor obra"},
  {sku:"COME-0010",name:"Carpa/toldo plegable 3x3m",description:"Para área de descanso",unit:"PIEZA",category:"Comedor obra"},
  {sku:"DOCU-0001",name:"Lona impresa 3x2m",description:"Letrero de obra gobierno",unit:"PIEZA",category:"Documentacion gobierno"},
  {sku:"DOCU-0002",name:"Letrero informativo obra 1.2x0.9m",description:"Datos del contrato",unit:"PIEZA",category:"Documentacion gobierno"},
  {sku:"DOCU-0003",name:"Cámara fotográfica digital",description:"Para evidencias avance",unit:"PIEZA",category:"Documentacion gobierno"},
  {sku:"DOCU-0004",name:"Impresión planos ejecutivos juego",description:"Tamaño 60x90",unit:"JUEGO",category:"Documentacion gobierno"},
  {sku:"DOCU-0005",name:"Encuadernación expediente técnico",description:"Engargolado profesional",unit:"PIEZA",category:"Documentacion gobierno"},
  {sku:"DOCU-0006",name:"Copias certificadas por hoja",description:"Ante notario",unit:"PIEZA",category:"Documentacion gobierno"},
  {sku:"DOCU-0007",name:"Fianza cumplimiento",description:"5% del contrato",unit:"SERVICIO",category:"Documentacion gobierno"},
  {sku:"DOCU-0008",name:"Fianza anticipo",description:"100% del anticipo",unit:"SERVICIO",category:"Documentacion gobierno"},
  {sku:"DOCU-0009",name:"Fianza vicios ocultos",description:"10% del contrato",unit:"SERVICIO",category:"Documentacion gobierno"},
  {sku:"DOCU-0010",name:"Póliza seguro RC obra",description:"Responsabilidad civil",unit:"SERVICIO",category:"Documentacion gobierno"},
  {sku:"TOPO-0001",name:"Estacas madera 30cm paq 100",description:"Para trazos",unit:"PAQUETE",category:"Topografia y calidad"},
  {sku:"TOPO-0002",name:"Hilo reventón 10 rollos",description:"Nylon alta resistencia",unit:"PAQUETE",category:"Topografia y calidad"},
  {sku:"TOPO-0003",name:"Pintura aerosol marca trazos",description:"Varios colores",unit:"PIEZA",category:"Topografia y calidad"},
  {sku:"TOPO-0004",name:"Clavos 2 pulgada para estacas kg",description:"Cabeza grande",unit:"KILOGRAMO",category:"Topografia y calidad"},
  {sku:"TOPO-0005",name:"Cilindro concreto 15x30 molde",description:"Para pruebas compresión",unit:"PIEZA",category:"Topografia y calidad"},
  {sku:"TOPO-0006",name:"Servicio laboratorio compresión",description:"Prueba cilindro",unit:"SERVICIO",category:"Topografia y calidad"},
  {sku:"TOPO-0007",name:"Servicio laboratorio compactación",description:"Prueba Proctor",unit:"SERVICIO",category:"Topografia y calidad"},
  {sku:"TOPO-0008",name:"Servicio laboratorio granulometría",description:"Análisis suelos",unit:"SERVICIO",category:"Topografia y calidad"},
  {sku:"TOPO-0009",name:"Densímetro nuclear renta día",description:"Control compactación",unit:"DIA",category:"Topografia y calidad"},
  {sku:"TOPO-0010",name:"Estación total renta mes",description:"Topografía",unit:"MES",category:"Topografia y calidad"},
  {sku:"TECH-0001",name:"Radio comunicación par",description:"UHF 5W recargable",unit:"PAR",category:"Tecnologia obra"},
  {sku:"TECH-0002",name:"Cargador radio comunicación",description:"Base carga rápida",unit:"PIEZA",category:"Tecnologia obra"},
  {sku:"TECH-0003",name:"Extensión eléctrica uso rudo 30m",description:"Calibre 12",unit:"PIEZA",category:"Tecnologia obra"},
  {sku:"TECH-0004",name:"Extensión eléctrica uso rudo 50m",description:"Calibre 10",unit:"PIEZA",category:"Tecnologia obra"},
  {sku:"TECH-0005",name:"Multicontacto industrial 6 pos",description:"Con supresor picos",unit:"PIEZA",category:"Tecnologia obra"},
  {sku:"TECH-0006",name:"Reflector LED 200W",description:"Iluminación obra nocturna",unit:"PIEZA",category:"Tecnologia obra"},
  {sku:"TECH-0007",name:"Planta generadora 5000W",description:"Gasolina portátil",unit:"PIEZA",category:"Tecnologia obra"},
  {sku:"TECH-0008",name:"UPS regulador 1500VA",description:"Para equipos oficina",unit:"PIEZA",category:"Tecnologia obra"},
  {sku:"TRAN-0001",name:"Servicio transporte personal obra",description:"Camión con chofer/día",unit:"DIA",category:"Transporte y logistica"},
  {sku:"TRAN-0002",name:"Servicio mudanza equipo/material",description:"Camión 3.5 ton viaje",unit:"VIAJE",category:"Transporte y logistica"},
  {sku:"TRAN-0003",name:"Diablito de carga",description:"Plegable 250kg",unit:"PIEZA",category:"Transporte y logistica"},
  {sku:"TRAN-0004",name:"Pallet jack manual 2.5 ton",description:"Para tarimas",unit:"PIEZA",category:"Transporte y logistica"},
  {sku:"TRAN-0005",name:"Tarima madera 1.2x1m",description:"Para almacenar material",unit:"PIEZA",category:"Transporte y logistica"},
  {sku:"TRAN-0006",name:"Lonas 6x8m",description:"Para cubrir material",unit:"PIEZA",category:"Transporte y logistica"},
  {sku:"TRAN-0007",name:"Cadena 3/8 por metro",description:"Para asegurar carga",unit:"METRO",category:"Transporte y logistica"},
  {sku:"TRAN-0008",name:"Faja cinta de amarre ratchet",description:"5 ton capacidad",unit:"PIEZA",category:"Transporte y logistica"},
  {sku:"AMBI-0001",name:"Contenedor separación residuos set",description:"Orgánico/inorgánico/PET",unit:"JUEGO",category:"Medio ambiente"},
  {sku:"AMBI-0002",name:"Geomembrana HDPE por m2",description:"Para contención derrames",unit:"M2",category:"Medio ambiente"},
  {sku:"AMBI-0003",name:"Material absorbente derrames 20kg",description:"Arena/vermiculita",unit:"BOLSA",category:"Medio ambiente"},
  {sku:"AMBI-0004",name:"Kit contención derrames",description:"Paños, salchichas, bolsas",unit:"KIT",category:"Medio ambiente"},
  {sku:"AMBI-0005",name:"Malla antipolvo por rollo 100m",description:"Control emisiones",unit:"ROLLO",category:"Medio ambiente"},
  {sku:"AMBI-0006",name:"Servicio recolección residuos",description:"Manejo integral semanal",unit:"SERVICIO",category:"Medio ambiente"},
  {sku:"AMBI-0007",name:"Árbol para reforestación",description:"Especie regional",unit:"PIEZA",category:"Medio ambiente"},
  {sku:"AMBI-0008",name:"Trampa de grasas prefabricada",description:"Para área de maquinaria",unit:"PIEZA",category:"Medio ambiente"},
  {sku:"CAPA-0001",name:"Servicio capacitación primeros auxilios",description:"Para brigada 20 personas",unit:"SERVICIO",category:"Capacitacion seguridad"},
  {sku:"CAPA-0002",name:"Servicio capacitación contra incendio",description:"Teórico-práctico",unit:"SERVICIO",category:"Capacitacion seguridad"},
  {sku:"CAPA-0003",name:"Servicio capacitación alturas",description:"Con certificado DC3",unit:"SERVICIO",category:"Capacitacion seguridad"},
  {sku:"CAPA-0004",name:"Servicio capacitación excavaciones",description:"Con certificado DC3",unit:"SERVICIO",category:"Capacitacion seguridad"},
  {sku:"CAPA-0005",name:"Extintor PQS 6kg recarga",description:"Servicio anual",unit:"SERVICIO",category:"Capacitacion seguridad"},
  {sku:"CAPA-0006",name:"Extintor CO2 4.5kg recarga",description:"Servicio anual",unit:"SERVICIO",category:"Capacitacion seguridad"},
  {sku:"CAPA-0007",name:"Extintor PQS 6kg nuevo",description:"ABC",unit:"PIEZA",category:"Capacitacion seguridad"},
  {sku:"CAPA-0008",name:"Camilla tipo canastilla",description:"Rescate en altura",unit:"PIEZA",category:"Capacitacion seguridad"},
  {sku:"CAPA-0009",name:"Arnés de cuerpo completo",description:"Con línea de vida",unit:"PIEZA",category:"Capacitacion seguridad"},
  {sku:"CAPA-0010",name:"Línea de vida retráctil 15m",description:"Certificada",unit:"PIEZA",category:"Capacitacion seguridad"},
  {sku:"HMEN-0001",name:"Pala cuadrada",description:"Mango largo",unit:"PIEZA",category:"Herramienta menor"},
  {sku:"HMEN-0002",name:"Pala punta",description:"Mango largo",unit:"PIEZA",category:"Herramienta menor"},
  {sku:"HMEN-0003",name:"Pico minero",description:"Con mango",unit:"PIEZA",category:"Herramienta menor"},
  {sku:"HMEN-0004",name:"Barra de acero 1 pulgada x 1.5m",description:"Para demolición",unit:"PIEZA",category:"Herramienta menor"},
  {sku:"HMEN-0005",name:"Carretilla 5ft3",description:"Llanta neumática",unit:"PIEZA",category:"Herramienta menor"},
  {sku:"HMEN-0006",name:"Marro 4 libras",description:"Con mango",unit:"PIEZA",category:"Herramienta menor"},
  {sku:"HMEN-0007",name:"Cincel frío 3/4 x 8 pulgadas",description:"Para concreto",unit:"PIEZA",category:"Herramienta menor"},
  {sku:"HMEN-0008",name:"Cuchara albañil 10 pulgadas",description:"Acero",unit:"PIEZA",category:"Herramienta menor"},
  {sku:"HMEN-0009",name:"Llana 14 pulgadas",description:"Acero inoxidable",unit:"PIEZA",category:"Herramienta menor"},
  {sku:"HMEN-0010",name:"Nivel aluminio 24 pulgadas",description:"Burbuja",unit:"PIEZA",category:"Herramienta menor"},
];

async function insert() {
  console.log("Insertando " + newProducts.length + " productos nuevos...\n");
  let inserted = 0;
  let errors = 0;
  for (let i = 0; i < newProducts.length; i += 25) {
    const batch = newProducts.slice(i, i + 25);
    const { data, error } = await sb.from("products").insert(batch).select("id, sku, name");
    if (error) {
      console.log("ERROR batch " + i + ": " + error.message);
      errors += batch.length;
    } else {
      inserted += data.length;
      console.log("Batch " + i + "-" + (i + batch.length) + ": " + data.length + " OK");
    }
  }
  console.log("\n=============================");
  console.log("Insertados: " + inserted);
  console.log("Errores: " + errors);
  const { count } = await sb.from("products").select("*", { count: "exact", head: true });
  console.log("TOTAL productos en BD: " + count);
}
insert().catch(console.error);

})().catch(error => { console.error(error); process.exitCode = 1; });
