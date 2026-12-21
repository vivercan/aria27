import { templateSchema, type TemplateRecord } from "./workspace";
const law="https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf";
const privacy="https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPDPPP.pdf";
const expanded=[
["modificacion-condiciones","Convenio de modificación de condiciones","personal",law,"Revisar consentimiento, condiciones previas, mínimos legales y régimen aplicable. No permite reducir derechos irrenunciables.",`Persona: {{persona.nombre}}
Puesto: {{persona.puesto}}
Contrato y condiciones anteriores: {{antecedentes}}
Modificación acordada y motivo: {{modificacion}}
Fecha de aplicación: {{fecha_aplicacion}}
Condiciones que permanecen vigentes: {{condiciones_vigentes}}
Salario, jornada y prestaciones resultantes: {{condiciones_resultantes}}
Las partes mantienen los derechos mínimos y la antigüedad que corresponda. Cada parte recibe un ejemplar.
Firma de la persona: ____________________
Firma del representante {{empresa.representante}}: ____________________`],
["actualizacion-salario","Constancia de actualización salarial","personal",law,"Documento de comunicación y constancia. No sustituye los movimientos ante el IMSS ni el CFDI de nómina.",`Persona: {{persona.nombre}}
Puesto: {{persona.puesto}}
Salario anterior y periodicidad: {{salario_anterior}}
Nuevo salario y periodicidad: {{salario_nuevo}}
Fecha efectiva: {{fecha_efectiva}}
Prestaciones y condiciones aplicables: {{prestaciones}}
Referencia de autorización: {{autorizacion}}
Movimientos administrativos por realizar: {{movimientos}}
Recibí la comunicación: ____________________
Responsable de RH: {{rh.nombre}}`],
["constancia-vacaciones","Constancia anual de vacaciones","personal",law,"Referencia: LFT, artículo 81. Verificar antigüedad, saldo real, fechas y condiciones antes de entregar.",`Persona: {{persona.nombre}}
Ingreso: {{persona.ingreso}}
Antigüedad al corte: {{antiguedad}}
Periodo anual: {{periodo}}
Días que corresponden y fundamento: {{dias_fundamento}}
Días disfrutados y saldo: {{disfrutados_saldo}}
Fechas de disfrute: {{fechas}}
Prima vacacional aplicable: {{prima}}
Fecha prevista de reincorporación: {{reincorporacion}}
Nombre y firma del emisor: ____________________
Acuse de recepción: ____________________`],
["revision-nomina","Hoja de aclaración de nómina","seguimiento",law,"Registro administrativo de aclaración; no es CFDI ni recibo liberatorio. Conservar los comprobantes originales.",`Persona: {{persona.nombre}}
Periodo de nómina: {{periodo}}
Conceptos e importes cuestionados: {{conceptos}}
Comprobante de referencia: {{comprobante}}
Explicación de la persona: {{version}}
Revisión, cálculo y fundamento: {{revision}}
Corrección o respuesta: {{respuesta}}
Fecha y comprobante de ajuste: {{ajuste}}
Responsable: {{rh.nombre}}`],
["solicitud-anticipo","Solicitud de anticipo de salario","personal",law,"Solicitud administrativa. Revisar procedencia y límites de descuentos conforme al artículo 110; no autoriza descuentos en blanco.",`Persona: {{persona.nombre}}
Monto solicitado: {{monto}}
Motivo comunicado: {{motivo}}
Fecha solicitada: {{fecha_solicitada}}
Resolución y condiciones específicas: {{resolucion}}
Revisión del fundamento y límites de descuento: {{revision_legal}}
Calendario de recuperación acordado, si procede: {{calendario}}
Comprobante de entrega: {{comprobante}}
Firma de quien solicita: ____________________
Firma de quien autoriza: ____________________`],
["entrega-epp","Entrega y capacitación de equipo de protección","personal",law,"Registrar equipo adecuado al riesgo, entrega real y capacitación. Esta constancia no sustituye la evaluación de riesgos ni traslada al trabajador la obligación patronal.",`Persona: {{persona.nombre}}
Puesto y centro: {{persona.puesto}} / {{centro}}
Riesgos identificados y evaluación de referencia: {{riesgos}}
Equipo, cantidad, talla y estado: {{equipo}}
Instrucción de uso y mantenimiento recibida: {{capacitacion}}
Fecha de entrega y reposición prevista: {{fechas}}
Observaciones y necesidades de ajuste: {{observaciones}}
Responsable de entrega: {{responsable}}
Firmas de entrega y recepción: ____________________`],
["reporte-incidencia","Reporte y seguimiento de incidente laboral","seguimiento",law,"Registrar hechos y fuentes sin atribuir responsabilidad automáticamente. Ante una urgencia, atender primero a las personas y activar los canales correspondientes.",`Fecha, hora y lugar: {{evento}}
Personas involucradas: {{personas}}
Hechos observados y fuente: {{hechos}}
Atención inmediata: {{atencion}}
Evidencias y ubicación: {{evidencias}}
Avisos realizados: {{avisos}}
Acciones preventivas, responsable y fecha: {{acciones}}
Seguimiento y cierre: {{seguimiento}}
Quien registra: {{responsable}}`],
["solicitud-arco","Solicitud de derechos ARCO","personal",privacy,"Adaptar al aviso de privacidad y procedimiento vigente del responsable. Este formato no resuelve automáticamente la solicitud.",`Titular: {{persona.nombre}}
Responsable del tratamiento: {{empresa.nombre}}
Medio para recibir respuesta: {{medio_respuesta}}
Derecho solicitado: {{derecho}}
Datos a los que se refiere: {{datos}}
Descripción de la solicitud: {{solicitud}}
Documentos para acreditar identidad o representación: {{acreditacion}}
Corrección solicitada y respaldo, si aplica: {{rectificacion}}
Firma y fecha: ____________________
Folio, fecha y responsable de recepción: {{recepcion}}`],
["aviso-biometrico","Aviso de privacidad para asistencia biométrica","personal",privacy,"Machote que debe adaptarse al tratamiento real y revisarse antes de recabar datos. Completar todos los campos; no publicar información genérica o inventada. Referencia: LFPDPPP vigente, artículos 5–15 y 18–20.",`Responsable: {{empresa.nombre}}, con domicilio en {{empresa.domicilio}}.
Datos tratados y cuáles son sensibles: {{datos_y_sensibles}}
Finalidades concretas, necesarias y opcionales: {{finalidades}}
Sistema, proveedor y operaciones realizadas con los datos: {{sistema_proveedor}}
Base legal y consentimiento aplicables: {{base_legal}}
Alternativa de registro de asistencia y cómo solicitarla: {{alternativa}}
Medios para limitar uso o divulgación: {{limitar_uso}}
Canal y procedimiento para ejercer derechos ARCO: {{procedimiento_arco}}
Mecanismo de revocación del consentimiento: {{revocacion}}
Transferencias previstas, destinatarios y fundamento: {{transferencias}}
Plazos o criterios de conservación, bloqueo y eliminación: {{conservacion}}
Procedimiento y medio de comunicación de cambios al aviso: {{cambios}}
Contacto: {{rh.nombre}}, {{rh.correo}}, {{rh.telefono}}.
Versión y fecha de puesta a disposición: {{version_fecha}}`],
["consentimiento-biometrico","Consentimiento para registro biométrico","personal",privacy,"Completar después de definir necesidad, proporcionalidad y base legal. Cuando corresponda, recabar consentimiento libre, informado y expreso por escrito. No usar una firma prellenada ni condicionar derechos laborales.",`Persona titular: {{persona.nombre}}
Responsable: {{empresa.nombre}}
Aviso de privacidad recibido, versión y fecha: {{aviso}}
Dato biométrico específico: {{dato_biometrico}}
Finalidad concreta y operaciones autorizadas: {{finalidad_operaciones}}
Sistema y proveedor: {{sistema}}
Conservación y acceso autorizado: {{conservacion_acceso}}
Alternativa de asistencia informada: {{alternativa}}
Canal para ejercer ARCO o revocar: {{canal}}
Decisión expresa del titular (acepta / no acepta): {{decision}}
Observaciones o límites manifestados: {{limites}}
Declaro haber recibido información sobre este tratamiento y sus mecanismos de atención.
Nombre y firma del titular: ____________________
Lugar y fecha: {{lugar_fecha}}
Quien entrega la información: {{responsable_informacion}}`],
["alta-biometrica","Ficha de alta en checador biométrico","personal",privacy,"Registro administrativo; no incorporar imágenes de huella, fotografías faciales, plantillas biométricas ni claves. El alta real se realiza en el sistema autorizado.",`Persona: {{persona.nombre}}
Identificador interno: {{identificador}}
Sistema y modalidad (facial / huella / llave de acceso): {{modalidad_sistema}}
Finalidad y centro de trabajo: {{finalidad_centro}}
Referencia del aviso y autorización o base legal: {{referencia}}
Fecha y responsable del enrolamiento: {{alta_responsable}}
Dispositivo o terminal y ubicación: {{terminal}}
Identificador de alta emitido por el sistema: {{folio}}
Resultado de prueba y evidencia administrativa: {{prueba}}
Alternativa disponible: {{alternativa}}
Observaciones: {{observaciones}}`],
["baja-biometrica","Solicitud y control de baja biométrica","personal",privacy,"Distinguir desactivación de acceso, bloqueo y eliminación real. No declarar eliminación sin evidencia del sistema y del proveedor.",`Persona: {{persona.nombre}}
Identificador y sistema: {{identificador_sistema}}
Motivo y fecha de solicitud: {{motivo_fecha}}
Accesos que se solicita desactivar: {{accesos}}
Datos sujetos a revisión para bloqueo o eliminación: {{datos}}
Obligaciones de conservación aplicables: {{conservacion}}
Acción aprobada, responsable y plazo: {{accion}}
Respuesta del sistema o proveedor: {{respuesta}}
Pendientes y próxima revisión: {{pendientes}}`],
["incidencia-biometrica","Incidencia de huella, cámara o checador","seguimiento",privacy,"Constancia de falla y registro alternativo. No presume ausencia ni modifica automáticamente la jornada o nómina.",`Persona: {{persona.nombre}}
Fecha, hora y centro: {{evento}}
Equipo, sistema y modalidad: {{equipo}}
Problema observado: {{problema}}
Mensaje mostrado, sin claves ni datos biométricos: {{mensaje}}
Registro alternativo y evidencia: {{alternativa}}
Horario comunicado por la persona: {{horario}}
Responsable de atención y solución: {{atencion}}
Corrección administrativa documentada, si procede: {{correccion}}`],
["eliminacion-biometrica","Constancia de gestión de datos biométricos","personal",privacy,"Documentar únicamente operaciones verificadas. La eliminación no se presume por dar de baja al empleado ni por desactivar una cuenta.",`Persona o identificador del titular: {{titular}}
Solicitud y fundamento: {{solicitud}}
Sistemas y proveedor involucrados: {{sistemas}}
Operación efectivamente realizada (bloqueo / eliminación / otra): {{operacion}}
Datos comprendidos: {{datos}}
Fecha, responsable y folio de evidencia: {{evidencia}}
Copias, respaldos o retenciones pendientes y fundamento: {{pendientes}}
Respuesta comunicada al titular y medio: {{respuesta}}
Fecha de siguiente revisión, si aplica: {{revision}}
Firma del responsable: ____________________`],
];
export function expandedTemplates(indefinite:TemplateRecord):TemplateRecord[]{
  const variants=[
    {key:"contrato-determinado",name:"Contrato por tiempo determinado · base",clause:"Las partes acuerdan una relación por tiempo determinado, desde {{persona.ingreso}} hasta {{fecha_termino}}, por la causa legal {{causa_temporal}}. Documentos que acreditan la temporalidad: {{evidencia_temporal}}. Se revisará la subsistencia de la materia del trabajo al concluir el plazo.",title:"CONTRATO INDIVIDUAL DE TRABAJO POR TIEMPO DETERMINADO",note:"Usar solo si la naturaleza del trabajo, una sustitución temporal u otro supuesto legal lo permite. Una fecha de término no basta. Revisar artículos 35, 37 y 39 de la LFT; no incorpora periodo de prueba."},
    {key:"contrato-obra",name:"Contrato por obra determinada · base",clause:"Las partes acuerdan una relación por obra determinada a partir de {{persona.ingreso}}, exclusivamente para la obra {{obra_delimitada}}, cuya naturaleza justifica esta modalidad: {{justificacion_obra}}. Alcance y condición objetiva de conclusión: {{conclusion_obra}}. Se revisará la subsistencia de la materia de trabajo conforme a la ley.",title:"CONTRATO INDIVIDUAL DE TRABAJO POR OBRA DETERMINADA",note:"Solo procede cuando la naturaleza del trabajo lo exige. Delimitar la obra y documentar la causa; revisar artículos 35, 36 y 39 de la LFT. No es contrato de servicios independientes."},
  ].map(v=>({...indefinite,id:"base:"+v.key,base_key:v.key,name:v.name,notes:v.note,body:indefinite.body.replace("CONTRATO INDIVIDUAL DE TRABAJO POR TIEMPO INDETERMINADO",v.title).replace("Las partes acuerdan una relación por tiempo indeterminado a partir de {{persona.ingreso}}, bajo las siguientes condiciones:",v.clause+"\n\nCondiciones:" )}));
  return [...variants,...expanded.map(([key,name,category,source_url,notes,body])=>({...templateSchema.parse({name,category,source_url,notes,body:`{{empresa.nombre}}\n${name.toLocaleUpperCase("es")}\nFecha: {{fecha}}\n\n${body}`,base_key:key}),id:"base:"+key,updated_at:""}))];
}
