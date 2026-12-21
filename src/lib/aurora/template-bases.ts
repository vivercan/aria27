import { templateSchema, type TemplateRecord } from "./workspace";
import { expandedTemplates } from "./template-expanded";
import { EXTRA_TEMPLATES } from "./template-extra";
const law = "https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf";
const bases = [
  { key: "contrato-indeterminado", name: "Contrato por tiempo indeterminado · base", category: "contratacion", source_url: law,
    notes: "Borrador para relaciones del apartado A. Completa las condiciones del artículo 25 y revisa jornada, salario, prestaciones, representación y régimen aplicable antes de firmar. No incorpora periodo de prueba ni modalidades especiales. Referencia consultada: 20 de diciembre de 2026.",
    body: `CONTRATO INDIVIDUAL DE TRABAJO POR TIEMPO INDETERMINADO

Lugar y fecha: {{empresa.ciudad}}, {{fecha}}.
Patrón: {{empresa.nombre}}, RFC {{empresa.rfc}}, domicilio {{empresa.domicilio}}.
Representante y carácter: {{empresa.representante}}; {{representacion}}.
Datos adicionales del patrón requeridos por su naturaleza: {{datos_patron}}.
Persona trabajadora: {{persona.nombre}}. Nacionalidad: {{nacionalidad}}. Edad: {{edad}}. Sexo: {{sexo}}. Estado civil: {{estado_civil}}. CURP: {{curp}}. RFC: {{rfc_persona}}. Domicilio: {{domicilio_persona}}.

Las partes acuerdan una relación por tiempo indeterminado a partir de {{persona.ingreso}}, bajo las siguientes condiciones:

1. Puesto y servicios: {{persona.puesto}}. Funciones: {{funciones}}.
2. Lugar o lugares de trabajo: {{lugar_trabajo}}.
3. Jornada, distribución y descansos durante la jornada: {{jornada}}.
4. Salario, monto y forma: {{salario}}.
5. Día, periodicidad y lugar de pago: {{pago}}.
6. Descanso semanal, vacaciones y prestaciones convenidas: {{prestaciones}}.
7. Capacitación conforme a los planes y programas de la empresa y a la legislación aplicable: {{capacitacion}}.
8. Beneficiarios designados para los efectos legales correspondientes: {{beneficiarios}}.
9. Otras condiciones acordadas: {{otras_condiciones}}.

Las condiciones pactadas respetarán los mínimos legales y los derechos irrenunciables. Cada parte recibe un ejemplar.

Firma de la persona trabajadora: ____________________
Firma del patrón o representante: ____________________` },
  { key: "renuncia", name: "Carta de renuncia voluntaria", category: "separacion", source_url: "https://www.profedet.gob.mx/micrositio/index.php/renuncia-voluntaria",
    notes: "Debe expresar la voluntad libre de la persona trabajadora. No es un recibo de finiquito ni una renuncia a prestaciones. Revisar fecha efectiva y pagos pendientes por separado; referencia LFT, artículo 33. Fuente consultada: 20 de diciembre de 2026.",
    body: `{{empresa.ciudad}}, {{fecha}}
A: {{empresa.nombre}}

Yo, {{persona.nombre}}, quien desempeña el puesto de {{persona.puesto}}, comunico mi decisión voluntaria de concluir mi relación laboral, con efectos a partir de {{fecha_efectiva}}.

Solicito que se me informe el desglose de salarios y prestaciones que correspondan a la terminación y se me entregue la documentación respectiva. Esta comunicación no acredita que dichas cantidades hayan sido pagadas.

Entrega de pendientes acordada: {{entrega_pendientes}}.

Nombre y firma de la persona trabajadora: ____________________
Fecha de recepción y nombre de quien recibe: ____________________` },
  { key: "vacante", name: "Solicitud de contratación de personal", category: "contratacion", source_url: "",
    notes: "Define requisitos relacionados con el puesto, condiciones y autorización interna.",
    body: `{{empresa.nombre}}
SOLICITUD DE PERSONAL
Fecha: {{fecha}}
Solicitante: {{solicitante}}
Área: {{area}}
Puesto: {{puesto}}
Número de posiciones: {{posiciones}}
Motivo de la solicitud: {{motivo}}
Funciones: {{funciones}}
Experiencia y competencias necesarias: {{competencias}}
Lugar y horario propuestos: {{lugar_horario}}
Rango de remuneración autorizado: {{remuneracion}}
Fecha deseada de incorporación: {{fecha_incorporacion}}
Responsable de selección: {{rh.nombre}}
Autorización: {{autorizacion}}` },
  { key: "entrevista", name: "Guía de entrevista por competencias", category: "contratacion", source_url: "",
    notes: "Registro de evidencias relacionadas con el trabajo. No genera diagnósticos ni una decisión automática de contratación.",
    body: `{{empresa.nombre}}
ENTREVISTA POR COMPETENCIAS
Fecha: {{fecha}}
Candidato: {{candidato}}
Puesto: {{puesto}}
Entrevistador: {{entrevistador}}

Competencias requeridas: {{competencias}}
Situación de trabajo relatada: {{situacion}}
Responsabilidad de la persona en esa situación: {{responsabilidad}}
Acciones que realizó: {{acciones}}
Resultado y evidencia aportada: {{resultado}}
Preguntas pendientes de verificar: {{pendientes}}
Próximo paso y responsable: {{seguimiento}}` },
  { key: "vacaciones", name: "Solicitud de vacaciones", category: "personal", source_url: law,
    notes: "Solicitud y respuesta administrativa. Los días y condiciones deben contrastarse con antigüedad, registro real y régimen vigente; no calcula un saldo ni impone renuncias de derechos.",
    body: `{{empresa.nombre}}
SOLICITUD DE VACACIONES
Fecha: {{fecha}}
Persona: {{persona.nombre}}
Puesto y área: {{persona.puesto}} / {{persona.area}}
Fecha de ingreso: {{persona.ingreso}}
Periodo al que corresponde la solicitud: {{periodo}}
Fechas solicitadas: {{fechas_solicitadas}}
Días solicitados: {{dias}}
Reincorporación prevista: {{reincorporacion}}
Entrega de pendientes: {{pendientes}}

Firma de quien solicita: ____________________
Respuesta y observaciones: {{respuesta}}
Nombre, fecha y firma de quien autoriza: ____________________` },
  { key: "constancia", name: "Constancia laboral", category: "personal", source_url: "",
    notes: "Completar únicamente hechos confirmados del expediente. No incorpora salario ni motivos de salida por defecto.",
    body: `{{empresa.nombre}}
CONSTANCIA LABORAL
{{empresa.ciudad}}, {{fecha}}

A quien corresponda:

Se hace constar que {{persona.nombre}} {{situacion_laboral}}, en el puesto de {{persona.puesto}}, área {{persona.area}}, durante el periodo {{periodo_laborado}}.

La presente se expide a solicitud de la persona interesada para {{finalidad}}.

{{empresa.representante}}
Cargo de quien firma: {{cargo_firmante}}
Firma: ____________________
Contacto autorizado para confirmar la constancia: {{rh.correo}}` },
  { key: "entrega-equipo", name: "Entrega y recepción de equipo", category: "personal", source_url: "",
    notes: "Registra bienes y su estado. No autoriza descuentos automáticos ni determina responsabilidad por daños.",
    body: `{{empresa.nombre}}
ENTREGA Y RECEPCIÓN DE EQUIPO
Fecha y lugar: {{fecha}}, {{lugar}}
Persona que recibe: {{persona.nombre}}
Puesto: {{persona.puesto}}
Persona que entrega: {{entrega}}

Descripción, identificación y cantidad de bienes: {{bienes}}
Estado y accesorios: {{estado_equipo}}
Uso y cuidados informados: {{indicaciones}}
Observaciones: {{observaciones}}
Fecha de devolución, si corresponde: {{devolucion}}

Firma de quien entrega: ____________________
Firma de quien recibe: ____________________` },
  { key: "hechos", name: "Registro de hechos y seguimiento", category: "seguimiento", source_url: "",
    notes: "Registro neutral de hechos y versiones. No determina sanciones ni sustituye un procedimiento aplicable.",
    body: `{{empresa.nombre}}
REGISTRO DE HECHOS
Fecha de registro: {{fecha}}
Fecha, hora y lugar del hecho: {{momento_lugar}}
Personas participantes: {{participantes}}
Relato de hechos observables: {{hechos}}
Versión de la persona involucrada: {{version}}
Evidencias disponibles y ubicación: {{evidencias}}
Puntos pendientes de confirmar: {{pendientes}}
Acciones inmediatas registradas: {{acciones}}
Responsable y fecha de seguimiento: {{seguimiento}}

Nombre y firma de quien registra: ____________________
Nombre y firma de participantes, cuando corresponda: ____________________` },
];
const originalTemplates: TemplateRecord[] = [...bases.map(({ key, ...value }) => ({ ...templateSchema.parse({ ...value, base_key: key }), id: "base:" + key, updated_at: "" })), ...EXTRA_TEMPLATES];

export const TEMPLATE_BASES: TemplateRecord[] = [...originalTemplates, ...expandedTemplates(originalTemplates[0])];
