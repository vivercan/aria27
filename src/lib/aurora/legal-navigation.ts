export const LEGAL_TOPICS = [
  {id:"contratos", title:"Contratación", detail:"Condiciones, contratos e ingreso", icon:"briefcase", tone:"green", terms:["federal del trabajo"]},
  {id:"jornada", title:"Jornadas y descansos", detail:"Horas, permisos y vacaciones", icon:"clock", tone:"mint", terms:["federal del trabajo"]},
  {id:"pagos", title:"Salarios y prestaciones", detail:"Pago, aguinaldo y utilidades", icon:"wallet", tone:"gold", terms:["federal del trabajo","impuesto sobre la renta"]},
  {id:"separacion", title:"Renuncia y separación", detail:"Finiquito, hechos y documentos", icon:"file", tone:"coral", terms:["federal del trabajo"]},
  {id:"imss", title:"IMSS y vivienda", detail:"Seguridad social e Infonavit", icon:"shield", tone:"teal", terms:["seguro social","fondo nacional de la vivienda","ahorro para el retiro"]},
  {id:"seguridad", title:"Seguridad y bienestar", detail:"Prevención y riesgos de trabajo", icon:"shield", tone:"orange", terms:["federal del trabajo","seguridad y salud","seguro social"]},
  {id:"igualdad", title:"Trato digno", detail:"Igualdad y no discriminación", icon:"users", tone:"rose", terms:["discriminacion","igualdad","violencia","federal del trabajo"]},
  {id:"privacidad", title:"Datos y biométricos", detail:"Privacidad, consentimiento y ARCO", icon:"fingerprint", tone:"violet", terms:["datos personales en posesion de los particulares"]},
  {id:"capacitacion", title:"Capacitación", detail:"Desarrollo y constancias", icon:"book", tone:"lime", terms:["federal del trabajo"]},
  {id:"conciliacion", title:"Conciliación", detail:"Orientación y servicios oficiales", icon:"scale", tone:"sand", terms:["centro federal de conciliacion","federal del trabajo"]},
  {id:"teletrabajo", title:"Teletrabajo", detail:"Condiciones y organización", icon:"home", tone:"sky", terms:["federal del trabajo","seguridad y salud"]},
  {id:"estados", title:"Por estado", detail:"32 entidades, fuentes oficiales", icon:"map", tone:"plum", terms:[]},
] as const;
const lft="https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf";
const privacy="https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPDPPP.pdf";
export const LEGAL_QUESTIONS = [
  {title:"¿Qué pasa si no hay contrato escrito?", topic:"contratos", steps:["Documenta la fecha de ingreso, funciones, jornada y pago acordados.","La falta del escrito no elimina los derechos derivados de la relación laboral.","Completa las condiciones por escrito y entrega un ejemplar a cada parte."], source:lft, reference:"LFT · artículos 24–26"},
  {title:"¿Qué pasa si alguien renuncia?", topic:"separacion", steps:["Confirma que la decisión sea libre y registra la fecha efectiva.","Revisa salarios y prestaciones pendientes; conserva su desglose y comprobantes.","La carta de renuncia no acredita el pago del finiquito."], source:lft, reference:"LFT · artículos 33, 53, 79 y 87"},
  {title:"¿Qué pasa si pide vacaciones?", topic:"jornada", steps:["Consulta antigüedad, periodo que corresponde y días realmente disfrutados.","Acuerda y registra las fechas; revisa la prima vacacional.","Entrega la constancia del periodo y conserva la solicitud."], source:lft, reference:"LFT · artículos 76–81"},
  {title:"¿Qué pasa si falta una checada?", topic:"jornada", steps:["Conserva el registro original y pide una aclaración de lo ocurrido.","Contrasta horario, evidencias y la versión de la persona.","Documenta cualquier corrección; la ausencia de una marca no prueba por sí sola una falta."], source:lft, reference:"Orientación administrativa · LFT, artículos 784 y 804"},
  {title:"¿Qué pasa si quiero usar huella o rostro?", topic:"privacidad", steps:["Define para qué se usarán, quién tendrá acceso y cuánto se conservarán los datos.","Entrega el aviso de privacidad y determina la base legal y el consentimiento aplicables.","Documenta el alta y la baja. Una llave de acceso del teléfono no es un reloj de asistencia."], source:privacy, reference:"LFPDPPP · artículos 5–15 y 18–20"},
  {title:"¿Qué pasa si el contrato tiene fecha de término?", topic:"contratos", steps:["Revisa si la causa permite una relación por tiempo determinado.","Una fecha escrita, por sí sola, no justifica esa modalidad.","Si subsiste la materia del trabajo, revisa sus efectos antes de dar la relación por terminada."], source:lft, reference:"LFT · artículos 35–39"},
  {title:"¿Qué pasa si necesito conciliar?", topic:"conciliacion", steps:["Identifica la autoridad competente según la actividad, el lugar y el asunto.","Reúne identificación, datos de contacto y documentos relevantes.","Consulta requisitos y modalidad en el portal oficial; no todos los asuntos siguen el mismo procedimiento."], source:"https://conciliacion.centrolaboral.gob.mx/", reference:"Centro Federal de Conciliación y Registro Laboral"},
  {title:"¿Qué pasa si alguien pide borrar sus datos?", topic:"privacidad", steps:["Registra la solicitud y verifica la identidad por el canal establecido.","Revisa la procedencia, obligaciones de conservación y plazos aplicables.","Comunica la respuesta y documenta el bloqueo o eliminación que corresponda."], source:privacy, reference:"LFPDPPP · derechos ARCO"},
] as const;
export const normalizeLegal = (value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export function matchesLegalQuery(title:string,query:string){
 const q=normalizeLegal(query.trim());if(!q)return true;
 const normalizedTitle=normalizeLegal(title);if(normalizedTitle.includes(q))return true;
 const related=LEGAL_TOPICS.filter(t=>normalizeLegal(t.title+" "+t.detail).includes(q)||LEGAL_QUESTIONS.some(question=>question.topic===t.id&&normalizeLegal(question.title).includes(q)));
 return related.some(t=>t.terms.some(term=>normalizedTitle.includes(term)));
}
