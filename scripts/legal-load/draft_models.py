"""Own, unreviewed document models. These are NOT statutory or official form text.

Every section lists the provisions supporting its purpose. Literal evidence is
attached separately by upgrade_templates.py; no legal text is synthesized there.
"""

def section(title, articles, text):
    return {'heading': title, 'articles': articles.split(','), 'text': text.strip()}

PARTIES = section('Partes y condiciones generales', '25', '''
En {{empresa.ciudad}}, {{empresa.estado}}, el {{fecha}}, comparecen {{empresa.nombre}},
RFC {{empresa.rfc}}, domicilio {{empresa.domicilio}}, representada por
{{empresa.representante}}, con facultades acreditadas mediante {{representacion}},
y {{persona.nombre}}, para documentar las siguientes condiciones de trabajo.
Datos de la persona trabajadora: nacionalidad {{nacionalidad}}, edad {{edad}}, sexo
{{sexo}}, estado civil {{estado_civil}}, CURP {{curp}}, RFC {{rfc_persona}} y domicilio
{{domicilio_persona}}. Datos adicionales del patrón persona física, si aplica:
{{datos_patron_persona_fisica}}.
Puesto: {{persona.puesto}}. Servicios específicos: {{servicios}}. Inicio: {{persona.ingreso}}.
Lugar o lugares de trabajo: {{lugares_trabajo}}. Jornada y distribución: {{jornada}}.
Salario, forma y monto: {{salario}}. Día, lugar y medio de pago: {{pago}}.
Descansos: {{descansos}}. Vacaciones y demás prestaciones: {{prestaciones}}.
Planes de capacitación aplicables: {{capacitacion}}. Beneficiarios designados y
datos de localización, sin prejuzgar el derecho legal: {{beneficiarios}}.
''')

MODELS = {
'acta-administrativa': [
section('Identificación y hechos observados', '47,423', '''
Empresa: {{empresa.nombre}}. Centro de trabajo: {{centro}}. Persona: {{persona.nombre}}.
Puesto: {{persona.puesto}}. Lugar, fecha y hora del levantamiento: {{lugar_fecha_hora}}.
Comparecientes y carácter en que intervienen: {{comparecientes}}.
Hechos descritos individualmente, con fecha, hora, lugar y conducta observable:
{{hechos}}. Documentos, registros y testigos relacionados: {{evidencia}}.
Disposición del reglamento interior o deber laboral cuya posible aplicación se
examinará, con versión y fecha: {{disposicion_aplicable}}. Este registro no declara
acreditada una causal de rescisión ni sustituye el aviso previsto en el artículo 47.
'''),
section('Manifestaciones y audiencia', '423', '''
Se permite a la persona trabajadora expresar su versión antes de considerar una
medida disciplinaria. Manifestación íntegra: {{manifestacion_persona}}.
Pruebas o aclaraciones ofrecidas: {{pruebas_persona}}. Manifestaciones de los demás
comparecientes: {{manifestaciones}}. Pendientes de comprobación: {{pendientes}}.
Si no compareció o no quiso declarar, registrar únicamente la circunstancia y
su evidencia: {{circunstancia}}; no se presume confesión.
'''),
section('Cierre del registro', '47,423', '''
Anexos identificados: {{anexos}}. Copia entregada y medio: {{copia}}.
Firmas o constancia factual de negativa: {{firmas}}. Responsable: {{rh.nombre}}.
La firma acredita la participación documentada; no contiene renuncia de derechos.
Una eventual sanción requiere examen independiente del reglamento y de la ley.
El artículo 423 exige oír al trabajador y limita a ocho días la suspensión disciplinaria.
''')],
'aguinaldo': [
section('Periodo y base de cálculo', '87', '''
Empresa {{empresa.nombre}}; persona {{persona.nombre}}; ejercicio {{ejercicio}}.
Ingreso {{persona.ingreso}}; fecha de separación, si existe: {{separacion}}.
Días de salario anuales pactados: {{dias_aguinaldo}} (mínimo legal: quince).
Salario diario utilizado y respaldo de su determinación: {{base_salarial}}.
Tiempo trabajado y periodo considerado: {{periodo}}. Criterio de proporcionalidad
y operaciones verificadas por nómina: {{calculo}}. Corresponde la parte proporcional
también a quien no completó el año, esté o no trabajando en la fecha de pago.
'''),
section('Desglose y entrega', '87', '''
Importe bruto {{importe_bruto}}. Deducciones, fundamento y comprobante separado:
{{deducciones}}. Importe neto {{importe_neto}}. Fecha de pago {{fecha_pago}},
considerando el límite legal anterior al 20 de diciembre. Medio y referencia:
{{referencia_pago}}. Diferencias o saldo pendiente: {{saldo}}.
Elaboró {{rh.nombre}}; revisó el cálculo {{revisor}}; recepción {{acuse}}.
Este registro documenta el pago indicado, sin afirmar que otras prestaciones estén saldadas.
''')],
'anexo-periodo-prueba': [
section('Contrato y supuesto de aplicación', '39-A,39-C', '''
Anexo al contrato {{contrato_referencia}}, de {{fecha_contrato}}, entre
{{empresa.nombre}} y {{persona.nombre}}, puesto {{persona.puesto}}.
Tipo de relación: {{tipo_relacion}}. Si es temporal, duración total {{duracion_relacion}}.
El periodo de prueba sólo se establece en relaciones por tiempo indeterminado o
que excedan de 180 días. Inicio {{inicio_prueba}} y término {{fin_prueba}}.
Duración {{dias_prueba}}: máximo 30 días; hasta 180 únicamente para los supuestos
de dirección, administración general o labores profesionales especializadas.
Supuesto y funciones concretas que justifican, en su caso, la excepción: {{justificacion}}.
'''),
section('Objetivo, derechos y evaluación', '39-A,39-C', '''
Requisitos y conocimientos del puesto que se verificarán: {{competencias}}.
Medios, fechas y responsable de evaluación: {{evaluacion}}.
Durante el periodo se garantizan salario {{salario}}, seguridad social
{{registro_seguridad_social}} y prestaciones del puesto {{prestaciones}}.
Resultado documentado {{resultado}}. Opinión de la Comisión Mixta de Productividad,
Capacitación y Adiestramiento y consideración de la naturaleza del puesto:
{{opinion_comision}}. El resultado no produce una terminación automática en este formato.
'''),
section('Límites y constancia escrita', '39-C,39-D', '''
Antecedentes de periodos de prueba o capacitación con este patrón: {{antecedentes}}.
No se pacta prórroga, aplicación simultánea, sucesiva o repetida, aunque cambie el
puesto o se trate de otra relación con el mismo patrón. Este anexo se hace constar
por escrito, sin alterar las restantes condiciones del contrato citado.
Lugar y fecha {{lugar_fecha}}. Firma de las partes {{firmas}}. Entrega de copia {{copia}}.
''')],
'autorizacion-horas-extra': [
section('Solicitud y límites aplicables', '66,67,68', '''
Empresa {{empresa.nombre}}; persona {{persona.nombre}}; puesto {{persona.puesto}}.
Semana y ejercicio {{semana_ejercicio}}. Circunstancia extraordinaria {{motivo}}.
Jornada ordinaria y descansos {{jornada_ordinaria}}. Fechas, inicio y fin propuestos
de cada extensión {{horario_propuesto}}. Acumulado extraordinario previo {{acumulado}}.
Texto y transitorio aplicables a ese ejercicio, con fuente: {{regla_anual_fuente}}.
Comprobación separada de límites diarios, días por semana y acumulado:
{{verificacion_limites}}. No se autoriza exceder los límites aplicables ni se
impone la prestación de servicios por encima de ellos.
'''),
section('Trabajo efectivo y pago', '67,68', '''
Responsable que autoriza y fecha {{autorizacion}}. Registro real de entrada,
salida y pausas {{registro_real}}. Horas efectivas {{horas_efectivas}}.
Salario por hora y soporte {{base_hora}}. Horas e importe con retribución doble
{{dobles}}. Horas e importe con retribución triple, cuando corresponda {{triples}}.
Diferencias entre lo previsto y lo trabajado {{diferencias}}. Fecha y referencia
del pago {{pago}}. Revisión de nómina {{revision}}. Acuse de la persona {{acuse}}.
La autorización interna no reemplaza el registro efectivo ni elimina el derecho
al pago del tiempo extraordinario efectivamente trabajado.
''')],
'aviso-infonavit': [
section('Control interno del aviso', '29', '''
Empresa {{empresa.nombre}}, RFC {{empresa.rfc}}, registro patronal {{registro_patronal}}.
Persona {{persona.nombre}}, NSS {{nss}}, número de crédito {{credito}}.
Tipo y folio del aviso emitido por INFONAVIT {{tipo_folio_aviso}}; fecha de
notificación {{notificacion}}; documento oficial anexo {{aviso_oficial}}.
Movimiento a registrar {{movimiento}}, fecha de efectos indicada {{efectos}}.
Este control interno no es aviso oficial de retención, suspensión o modificación,
ni sustituye el trámite y las determinaciones del Instituto.
'''),
section('Aplicación y entero', '29', '''
Dato o factor comunicado por el Instituto y unidad {{factor}}. Periodo de nómina
{{periodo}}; cálculo revisado {{calculo}}; incidencias y tratamiento conforme a
la versión aplicable del artículo 29 {{incidencias}}. Importe descontado {{descuento}}.
Fecha, importe y comprobante del entero {{entero}}. Diferencias o correcciones
pendientes {{diferencias}}. Responsable {{rh.nombre}}; revisión {{revision}}.
Constancia de información a la persona {{acuse}}. No se fija un porcentaje
universal ni se modifica el crédito mediante este documento.
''')],
'aviso-privacidad-laboral': [
section('Responsable, versión y datos tratados', '14,15', '''
Aviso de privacidad laboral de {{empresa.nombre}}, domicilio {{empresa.domicilio}}.
Versión {{version_aviso}}; fecha {{fecha}}; alcance del tratamiento {{alcance}}.
Datos personales recabados {{datos_personales}}. Identificación expresa y separada
de datos sensibles {{datos_sensibles}}. Procedencia y canales de obtención {{canales}}.
Este aviso informa el tratamiento descrito; no sustituye el consentimiento
específico cuando sea legalmente exigible.
'''),
section('Finalidades y mecanismos de control', '15', '''
Finalidades necesarias para la relación laboral {{finalidades_necesarias}}.
Finalidades que requieren consentimiento {{finalidades_consentimiento}}.
Opciones y medios para limitar el uso o divulgación {{limitacion}}.
Medios y procedimiento para ejercer acceso, rectificación, cancelación u oposición
{{procedimiento_arco}}. Área o persona de contacto {{contacto_privacidad}}.
Procedimiento y medio para comunicar cambios al aviso {{cambios}}.
'''),
section('Puesta a disposición y constancia', '16', '''
Modalidad de entrega {{modalidad_entrega}}, fecha {{fecha_entrega}} y evidencia
{{evidencia_entrega}}. Ubicación del aviso integral {{url_aviso_integral}}.
Si se utiliza un aviso simplificado por medios electrónicos, deberá mostrar
los elementos de las fracciones I a IV del artículo 15 e indicar dónde consultar
el integral. Responsable de entrega {{responsable_entrega}}.
Acuse de recepción, sin convertirlo en consentimiento general {{acuse}}.
''')],
'aviso-rescision-47': [
section('Persona, conductas y causal propuesta', '47', '''
A {{persona.nombre}}, puesto {{persona.puesto}}, de {{empresa.nombre}}:
Se comunica la rescisión de la relación con efectos a partir de {{fecha_efectos}},
por las conductas descritas a continuación, sujetas a la comprobación y calificación
legal que correspondan. Conducta concreta, fecha y circunstancias de cada hecho:
{{conductas_fechadas}}. Fracción o fracciones del artículo 47 invocadas y relación
individual de cada hecho con la causal {{causal_y_hechos}}. Evidencia {{evidencia}}.
No utilizar descripciones genéricas ni firmar sin revisión jurídica del caso.
'''),
section('Control del plazo', '517', '''
Fecha de conocimiento de la causa por el patrón {{conocimiento}}; soporte
{{soporte_conocimiento}}. Cómputo y revisión del plazo de un mes previsto para
las acciones patronales aplicables {{computo_plazo}}. Responsable jurídico
{{responsable_juridico}}. Este campo no suspende ni interrumpe la prescripción.
'''),
section('Entrega o comunicación al Tribunal', '47', '''
Vía elegida {{via}}: entrega personal al momento del despido o comunicación al
Tribunal competente dentro de los cinco días hábiles siguientes.
Entrega personal: lugar, fecha, hora y acuse {{entrega_personal}}.
Comunicación al Tribunal: órgano, fecha, folio y último domicilio registrado
para notificación personal {{comunicacion_tribunal}}. Comprobantes {{comprobantes}}.
Emite {{empresa.representante}}, carácter {{caracter}}, firma {{firma_emisor}}.
La falta de aviso tiene las consecuencias previstas en el artículo 47.
''')],
'comision-capacitacion': [
section('Integración paritaria', '153-E', '''
Empresa {{empresa.nombre}}; centro {{centro}}; fecha {{fecha}}.
Número de trabajadores {{numero_trabajadores}}. El artículo 153-E requiere esta
comisión en empresas con más de 50 trabajadores. Supuesto aplicable {{supuesto}}.
Representantes de trabajadores y constancia de designación {{representantes_personal}}.
Representantes del patrón y constancia de designación {{representantes_patron}}.
Se integra con igual número de representantes de ambas partes.
'''),
section('Funciones y seguimiento', '153-E', '''
La comisión vigilará, instrumentará, operará y mejorará los sistemas y programas
de capacitación y adiestramiento; propondrá cambios de organización y tecnología
para productividad; atenderá los acuerdos de productividad y las objeciones de
los trabajadores en los términos de este artículo.
Programas a revisar {{programas}}; asuntos y acuerdos {{acuerdos}};
responsables y fechas de seguimiento {{seguimiento}}; objeciones recibidas y
respuesta {{objeciones}}. Reunión siguiente {{reunion}}.
Firmas y entrega de copia {{firmas_copias}}. No acredita por sí sola cursos impartidos.
''')],
'comision-seguridad': [
section('Constitución', '509', '''
Empresa {{empresa.nombre}}; centro y domicilio {{centro_domicilio}}; fecha {{fecha}}.
Se constituye la Comisión de Seguridad e Higiene para investigar causas de
accidentes y enfermedades, proponer medidas preventivas y vigilar su cumplimiento.
Representantes del patrón {{representantes_patron}} y de trabajadores
{{representantes_trabajadores}}, en igual número. Constancias de designación
{{designaciones}}. Áreas o turnos comprendidos {{alcance}}.
'''),
section('Recorridos, hallazgos y medidas', '509', '''
Recorrido o sesión: {{recorrido}}. Accidentes, enfermedades o condiciones
examinadas y evidencias {{hallazgos}}. Causas por investigar {{causas}}.
Medidas preventivas propuestas {{medidas}}. Responsable y plazo por medida
{{responsables_plazos}}. Comprobación posterior del cumplimiento {{seguimiento}}.
Participantes y firmas {{firmas}}. Este modelo no certifica cumplimiento de las
NOM aplicables; deberán incorporarse sus requisitos específicos antes de utilizarlo.
''')],
'contrato-capacitacion-inicial': [PARTIES,
section('Capacitación inicial y duración', '39-B', '''
La persona prestará servicios subordinados bajo dirección del patrón para
adquirir los conocimientos o habilidades {{habilidades_objetivo}} del puesto.
Programa, instructor, actividades y criterios de evaluación {{programa_evaluacion}}.
Periodo del {{inicio_capacitacion}} al {{fin_capacitacion}}. Duración {{duracion}}:
máximo tres meses; hasta seis sólo para los puestos especiales del artículo 39-B.
Supuesto excepcional y funciones que lo sustentan, si procede {{supuesto_excepcional}}.
Durante el periodo disfrutará del salario, seguridad social y prestaciones del puesto.
Registro y fecha de seguridad social {{seguridad_social}}.
'''),
section('Evaluación y límites del periodo', '39-B,39-C,39-D,39-E', '''
Resultado de evaluación y evidencia {{resultado}}. Opinión de la Comisión Mixta
de Productividad, Capacitación y Adiestramiento, considerando la naturaleza del
puesto {{opinion_comision}}. Antecedentes de capacitación o prueba con el mismo
patrón {{antecedentes}}. No se pactan prórrogas ni periodos sucesivos o repetidos.
Si subsiste la relación al concluir el periodo, se considera por tiempo indeterminado
y el tiempo se computa para antigüedad. La determinación concreta requiere examen
de los supuestos legales; no se genera una baja automática.
Se hace constar por escrito. Firma de ambas partes {{firmas}}; copias {{copias}}.
''')],
'contrato-plataformas': [PARTIES,
section('Modelo sujeto al registro correspondiente', '291-C,291-G', '''
Plataforma {{plataforma}}. Naturaleza de los servicios {{naturaleza_servicios}}.
Este borrador documenta una relación laboral en plataformas; la clasificación
del supuesto del artículo 291-C y sus condiciones requiere revisión {{revision_supuesto}}.
Contrato laboral separado de los términos de uso de la plataforma. Datos de
autorización y registro del modelo ante el CFCRL {{autorizacion_registro_cfcrl}}.
Si no existe esa autorización, este documento permanece borrador y no la acredita.
'''),
section('Tiempo, ingresos, equipo y supervisión', '291-D,291-H', '''
Sistema de contabilización de ingresos {{sistema_ingresos}} y de tiempo efectivo
{{sistema_tiempo}}, desde la aceptación de la tarea hasta su conclusión definitiva.
Monto, porcentaje o método de pago por tarea, servicio, obra o trabajo {{pago_tarea}}.
Bonos y método de determinación {{bonos}}. Equipo e insumos proporcionados y
condiciones de seguridad y salud {{equipo_seguridad}}. Mecanismos de contacto
{{contacto}} y supervisión {{supervision}}. Condiciones adicionales acordadas
{{condiciones_adicionales}}. No se fijan en este modelo umbrales monetarios sin fuente.
'''),
section('Suscripción y copia', '25,291-G', '''
Medio de firma {{medio_firma}}; identificación de firmantes {{firmantes}};
fecha {{fecha_firma}}; copia accesible a ambas partes {{copias}}.
Anexos del modelo autorizado, en su caso {{anexos}}. Debe revisarse integralmente
el capítulo de plataformas antes de su registro o uso; no es contrato autorizado.
''')],
'contrato-teletrabajo': [PARTIES,
section('Modalidad, lugar y organización', '330-A,330-B', '''
Las partes acuerdan la modalidad de teletrabajo, con actividades {{actividades}}
y proporción del tiempo fuera del centro {{proporcion}}. Verificación de que
se actualiza el supuesto legal, distinto del trabajo ocasional {{supuesto}}.
Lugar acordado {{lugar_teletrabajo}}; horario, pausas y distribución {{horario}}.
Medios de contacto y supervisión {{contacto_supervision}}, dentro de la jornada pactada.
'''),
section('Equipo, costos y derechos', '330-B,330-E', '''
El patrón proporcionará, instalará y mantendrá el equipo necesario descrito en
{{inventario_equipo}}, incluidos los elementos ergonómicos aplicables.
Servicios de telecomunicación y parte proporcional de electricidad a cargo del
patrón: importes o método acordado y periodicidad {{costos}}.
Registro del equipo entregado {{registro_equipo}}. Mantenimiento y atención
de fallas {{mantenimiento}}. Seguridad de la información {{seguridad_informacion}}.
Seguridad social {{seguridad_social}}; capacitación y asesoría {{capacitacion_modalidad}}.
Se respeta la desconexión al término de la jornada {{canal_desconexion}}.
'''),
section('Voluntariedad, reversibilidad y seguridad', '330-G,330-J', '''
Manifestación del acuerdo voluntario y antecedentes {{acuerdo_modalidad}}.
Mecanismos, procesos y tiempos para la reversibilidad {{reversibilidad}}.
Condiciones de seguridad y salud que deberán verificarse conforme a la NOM
aplicable {{verificacion_nom037}}; anexos {{anexos_seguridad}}. Este borrador no
certifica por sí mismo la evaluación de conformidad con NOM-037-STPS-2023.
Fecha y firmas {{firmas}}; entrega de ejemplares {{copias}}.
''')],
'convenio-terminacion': [
section('Voluntad, hechos y fecha', '53,33', '''
En {{lugar}}, el {{fecha}}, {{empresa.nombre}}, representada por
{{empresa.representante}}, y {{persona.nombre}}, identificada mediante
{{identificacion}}, manifiestan su voluntad de terminar por mutuo consentimiento
la relación iniciada el {{persona.ingreso}}, puesto {{persona.puesto}}, con efectos
el {{fecha_terminacion}}. Relación circunstanciada de los hechos {{hechos}}.
No se hace constar renuncia de salarios devengados, indemnizaciones u otros derechos.
'''),
section('Derechos y cantidades individualizadas', '33,76,80,87,162', '''
Salario y periodos pendientes {{salarios_pendientes}}. Vacaciones devengadas y
proporcionales, periodos y cálculo {{vacaciones}}. Prima vacacional, porcentaje
y cálculo {{prima_vacacional}}. Aguinaldo proporcional {{aguinaldo}}.
Prima de antigüedad: supuesto aplicable o razón documentada de improcedencia,
base y cálculo separados {{prima_antiguedad}}. Otros derechos y reservas,
incluida la participación de utilidades cuando corresponda {{otros_derechos}}.
Total bruto {{total_bruto}}; deducciones con fundamento y soporte {{deducciones}};
total neto {{total_neto}}. No se presumen veinte días por año ni una indemnización universal.
'''),
section('Pago y ratificación', '33', '''
Forma, fecha y referencia de cada pago {{pagos}}. Diferencias pendientes {{pendientes}}.
Autoridad competente ante la que se someterá a ratificación {{autoridad}};
fecha o cita {{cita}}. Constancia de ratificación, únicamente si ya ocurrió
{{constancia_ratificacion}}. Firmas {{firmas}}. Copias entregadas {{copias}}.
El convenio debe examinarse y ratificarse ante el Centro o Tribunal competente;
este archivo no equivale a su aprobación ni a una resolución de autoridad.
''')],
'derecho-desconexion': [
section('Jornada y canales', '330-B,330-E', '''
Empresa {{empresa.nombre}}; persona {{persona.nombre}}; acuerdo de teletrabajo
{{acuerdo}}. Jornada pactada y zona horaria {{horario}}; pausas {{pausas}}.
Canales de contacto durante la jornada {{canales}}. Horas de desconexión
{{desconexion}}. La persona empleadora respeta la desconexión al término de la jornada.
'''),
section('Aplicación y seguimiento', '330-E', '''
Responsables de configurar avisos y programación de mensajes {{responsables}}.
Mecanismo para comunicar contactos fuera de jornada {{reporte}}. Registro de
incidencias y medidas de corrección {{incidencias}}. Capacitación para aplicar
la medida {{capacitacion}}. Fecha y constancia de comunicación {{acuse}}.
Este documento no exige disponibilidad permanente ni amplía la jornada por sí mismo.
''')],
'descanso-bipedestacion': [
section('Puestos y asientos disponibles', '132,423', '''
Empresa {{empresa.nombre}}; centro {{centro}}; fecha {{fecha}}.
Sector y actividades {{sector_actividades}}. Puestos con trabajo de pie
{{puestos}}. Sillas con respaldo disponibles, ubicación y estado {{asientos}}.
Áreas específicas para descanso periódico {{areas}}. En establecimientos
industriales, análisis de la naturaleza del trabajo {{analisis_industrial}}.
'''),
section('Reglas de uso y seguimiento', '132,423', '''
Reglas documentadas para el uso de los asientos o sillas y descansos periódicos
{{reglas_uso}}; referencia a su incorporación al reglamento interior
{{reglamento}}. Comunicación a las personas {{comunicacion}}.
Responsables de disponibilidad y mantenimiento {{responsables}}.
Incidencias, medidas correctivas y fechas {{seguimiento}}. Firmas {{firmas}}.
No se fija en este modelo una duración universal de descansos que no conste en la fuente.
''')],
'descanso-semanal': [
section('Asignación del descanso', '69', '''
Empresa {{empresa.nombre}}; persona {{persona.nombre}}; semana {{semana}}.
Días de trabajo previstos {{dias_trabajo}}; día o días de descanso pagado
{{dias_descanso}}. Jornada y distribución aplicables {{distribucion}}.
Se respeta al menos un día de descanso con salario íntegro por cada seis días
trabajados, sin reducir condiciones más favorables {{condicion_favorable}}.
'''),
section('Servicios en día de descanso', '73', '''
La persona no está obligada a prestar servicios en sus días de descanso.
Si se prestaron, registrar fecha, horas y evidencia {{servicios_descanso}}.
Salario correspondiente al descanso {{salario_descanso}} y salario doble
adicional por el servicio {{pago_adicional}}. Fecha y comprobante {{pago}}.
Observaciones {{observaciones}}; responsable {{rh.nombre}}; acuse {{acuse}}.
''')],
'designacion-beneficiarios': [
section('Designación y localización', '25,501', '''
Yo, {{persona.nombre}}, persona trabajadora de {{empresa.nombre}}, identificada
mediante {{identificacion}}, señalo a las siguientes personas para efectos de
la designación prevista en el artículo 25, fracción X:
Nombre, vínculo, domicilio y datos de contacto de cada persona {{beneficiarios}}.
Fecha de la designación {{fecha}}; designación previa que se actualiza
{{designacion_previa}}; documentación de respaldo {{documentacion}}.
'''),
section('Alcance y recepción', '25,501', '''
La designación se refiere a salarios y prestaciones devengadas no cobradas o
generadas por fallecimiento o desaparición en el supuesto legal. No modifica
el orden, requisitos ni derechos que deban determinarse conforme al artículo 501.
Firma de la persona {{firma_persona}}; recibe {{rh.nombre}}; fecha {{recepcion}};
copia entregada {{copia}}. La determinación de beneficiarios por la autoridad,
cuando sea necesaria, no se sustituye por este formato.
''')],
'fonacot-descuentos': [
section('Crédito y aceptación', '110,132', '''
Empresa {{empresa.nombre}}; registro del centro {{registro_centro}};
persona {{persona.nombre}}; folio del crédito FONACOT {{credito}}.
Aviso o instrucción oficial, fecha y referencia {{instruccion_oficial}}.
Aceptación libre de los descuentos por la persona trabajadora y evidencia
{{aceptacion_descuentos}}. Salario y periodicidad considerados {{salario_periodicidad}}.
Importe solicitado {{importe_solicitado}}; verificación del límite del 20%
del salario conforme al artículo 110, fracción VII {{verificacion_limite}}.
'''),
section('Control de descuento y entero', '110,132', '''
Periodo {{periodo}}; descuento practicado {{descuento}}; fecha, importe y
referencia del entero {{entero}}. Conciliación con la instrucción del Instituto
{{conciliacion}}; diferencias y correcciones {{diferencias}}.
Elaboró {{rh.nombre}}; revisó {{revisor}}; acuse {{acuse}}.
No se concede un crédito mediante este control ni se sustituye la documentación FONACOT.
''')],
'licencia-maternidad': [
section('Solicitud y modalidad', '170', '''
Persona {{persona.nombre}}; empresa {{empresa.nombre}}; puesto {{persona.puesto}}.
Modalidad: maternidad o adopción {{modalidad}}. Fecha probable de parto o recepción
del infante {{fecha_evento}}. Constancia expedida por profesional o institución
competente, folio y fecha {{constancia}}. Periodo solicitado {{periodo}}.
Para maternidad, seis semanas antes y seis después del parto; la transferencia
de hasta cuatro semanas previas requiere solicitud y autorización médica escrita
en los términos del artículo 170. Para adopción, seis semanas posteriores a la recepción.
'''),
section('Ajustes justificados y seguimiento', '170', '''
Solicitud de transferencia o ampliación, si corresponde {{ajuste_solicitado}};
autorización y soporte médico {{autorizacion_medica}}; opinión patronal y
condiciones de trabajo consideradas cuando proceda {{condiciones_trabajo}}.
Periodo finalmente documentado {{periodo_documentado}}. Registro de salario,
subsidio o prestaciones conforme al régimen aplicable {{prestaciones_soporte}}.
Fecha de reincorporación {{reincorporacion}}. Medidas de lactancia acordadas
{{lactancia}}. Responsable {{rh.nombre}}; recepción y firmas {{firmas}}.
No se exige incluir diagnósticos innecesarios ni se reemplaza la certificación médica.
''')],
'objeciones-ptu': [
section('Identificar la vía', '121,125', '''
Empresa {{empresa.nombre}}; ejercicio {{ejercicio}}; promoventes y carácter
{{promoventes}}. Objeto: objeciones a declaración fiscal (artículo 121) u
observaciones al proyecto de reparto individual (artículo 125) {{via}}.
Documento examinado y fecha en que se puso a disposición {{documento_fecha}}.
No confundir las autoridades, plazos ni requisitos de ambas vías.
'''),
section('Observaciones y soporte', '121,125', '''
Concepto cuestionado, dato publicado y corrección solicitada {{observaciones}}.
Documentación que lo sustenta {{soporte}}. Destinatario competente {{destinatario}}.
Para el proyecto individual, fecha de publicación {{publicacion_proyecto}} y
control del plazo de quince días para observaciones {{plazo_observaciones}};
respuesta de la comisión dentro de los quince días previstos {{respuesta_comision}}.
Para objeciones fiscales, legitimación y cómputo específico del artículo 121
{{control_fiscal}}. Fecha, firma y acuse {{firma_acuse}}. Este archivo no acredita
presentación ante el SAT ni suspende plazos.
''')],
'permiso-paternidad': [
section('Solicitud y periodo', '132', '''
Yo, {{persona.nombre}}, puesto {{persona.puesto}}, solicito a {{empresa.nombre}}
el permiso de paternidad por {{nacimiento_o_adopcion}}, ocurrido el {{fecha_evento}}.
Solicito cinco días laborables con goce de sueldo conforme al artículo 132,
fracción XXVII Bis, sin perjuicio de condiciones más favorables {{mejora_pactada}}.
Días laborables de permiso {{dias_permiso}}; reincorporación {{reincorporacion}}.
Comprobante y folio {{comprobante}}. Fecha y firma de solicitud {{firma_solicitud}}.
'''),
section('Registro de otorgamiento', '132', '''
Empresa: periodo registrado {{periodo_registrado}}, conservación del salario
{{registro_nomina}}, responsable {{rh.nombre}}, fecha {{fecha_registro}}.
Observaciones de calendario {{observaciones}}. Acuse de entrega a la persona
{{acuse}}. El formato documenta el permiso, sin sustituir el derecho legal.
''')],
'plan-capacitacion': [
section('Identificación y cobertura', '153-A,153-H', '''
Empresa {{empresa.nombre}}; centro {{centro}}; inicio de operaciones {{inicio_operaciones}}.
Fecha de elaboración {{fecha}}; control de los sesenta días hábiles posteriores
al inicio de operaciones {{control_plazo}}. Vigencia del plan {{vigencia}},
considerando el máximo de dos años y las excepciones previstas en la ley.
Puestos, niveles y personal incluidos {{cobertura}}. Necesidades detectadas
{{necesidades}}. Acuerdo con trabajadores o sindicato {{acuerdo}}.
'''),
section('Programa y ejecución', '153-A,153-H', '''
Objetivos, conocimientos y habilidades {{objetivos}}. Cursos, contenidos,
duración y responsables {{cursos}}. Etapas de capacitación para la totalidad
del personal {{etapas}}. Orden y procedimiento de selección de participantes
de la misma categoría {{seleccion}}. Normas técnicas de competencia laboral
aplicables, si existen {{normas_competencia}}. Evidencia de asistencia y
evaluación {{evidencia}}. Seguimiento y ajustes {{seguimiento}}.
Firmas de quienes lo acuerdan {{firmas}}. No equivale a una constancia DC-3 expedida.
''')],
'prima-vacacional': [
section('Vacaciones y salario base', '76,80', '''
Empresa {{empresa.nombre}}; persona {{persona.nombre}}; ingreso {{persona.ingreso}}.
Aniversario y años de servicio {{antiguedad}}. Periodo vacacional {{periodo}};
días de vacaciones conforme a antigüedad y condición pactada {{dias}}.
Salario correspondiente al periodo de vacaciones y respaldo {{salario_vacaciones}}.
'''),
section('Prima y comprobación', '80', '''
Porcentaje pactado {{porcentaje}} (no inferior al 25%).
Operación: salario correspondiente a vacaciones por porcentaje {{operacion}}.
Importe bruto {{bruto}}; deducciones documentadas {{deducciones}}; neto {{neto}}.
Fecha, medio y referencia de pago {{pago}}. Diferencias pendientes {{diferencias}}.
Elaboró {{rh.nombre}}; revisión de nómina {{revision}}; acuse {{acuse}}.
El pago de prima se documenta separadamente del disfrute de vacaciones.
''')],
'ptu-reparto': [
section('Utilidad repartible y participantes', '117,123,124,127', '''
Empresa {{empresa.nombre}}; ejercicio {{ejercicio}}. Utilidad repartible y
documento fiscal de respaldo {{utilidad_soporte}}. Porcentaje determinado por
la Comisión Nacional y referencia aplicable {{porcentaje_fuente}}.
Personas incluidas, días trabajados y salarios computables {{padron}}.
Exclusiones o límites especiales, con supuesto del artículo 127 {{supuestos_especiales}}.
Salario para el reparto determinado conforme al artículo 124 {{salario_reparto}}.
'''),
section('Proyecto individual y límite', '123,125,127', '''
Primera mitad distribuida por días trabajados {{mitad_dias}}. Segunda mitad
en proporción a salarios {{mitad_salarios}}. Importe preliminar por persona
{{preliminar}}. Comparación entre tres meses de salario y promedio de PTU
recibida en los tres últimos años, aplicando el límite más favorable según
artículo 127 {{limite_favorable}}. Resultado individual {{resultado}}.
Comisión paritaria que elaboró el proyecto {{comision}}; publicación en lugar
visible {{publicacion}}; observaciones y respuesta {{observaciones_respuesta}}.
'''),
section('Constancias del reparto', '125', '''
Documentos de asistencia y nómina examinados {{documentos}}. Acuerdos o
intervención del Inspector ante falta de acuerdo {{acuerdos}}. Revisión del
proyecto {{revision}}; firmas {{firmas}}. Referencias de pago {{pagos}}.
Este modelo no determina automáticamente la base fiscal ni el importe individual.
''')],
'registro-jornada': [
section('Jornada pactada y registro efectivo', '58,59,66,68', '''
Empresa {{empresa.nombre}}; persona {{persona.nombre}}; centro {{centro}};
semana y año {{periodo}}. Tipo, duración y distribución de jornada pactada
{{jornada}}. Fuente y transitorio anual utilizados {{regla_anual_fuente}}.
Registro por fecha: entrada, salida, pausas y tiempo a disposición del patrón
{{marcaciones}}. Medio y referencia de los registros originales {{origen_registros}}.
'''),
section('Incidencias y revisión', '58,66,68', '''
Ausencias, permisos o correcciones solicitadas {{incidencias}}. Tiempo ordinario
{{horas_ordinarias}}; extraordinario {{horas_extra}}. Verificación de límites
diarios y semanales y clasificación para pago {{revision_limites_pago}}.
Justificación, evidencia y responsable de cada corrección {{correcciones}}.
Observaciones de la persona {{observaciones}}. Responsable de revisión
{{rh.nombre}}; fecha {{fecha_revision}}; acuse {{acuse}}.
Este formato es una constancia de captura; por sí solo no certifica el cumplimiento
de requisitos técnicos de registro electrónico ni verifica identidad biométrica.
''')],
'reversion-teletrabajo': [
section('Solicitud y acuerdo', '330-G', '''
Empresa {{empresa.nombre}}; persona {{persona.nombre}}; puesto {{persona.puesto}}.
Acuerdo de teletrabajo vigente {{acuerdo_vigente}}. Solicitud de cambio a
modalidad presencial presentada por {{solicitante}} el {{fecha_solicitud}}.
Mecanismo, proceso y tiempos de reversibilidad pactados {{mecanismo_pactado}}.
Acuerdo alcanzado {{acuerdo_reversion}}; fecha de efectos {{fecha_efectos}}.
'''),
section('Transición documentada', '330-G', '''
Lugar presencial {{lugar}}; condiciones del acuerdo de transición
{{condiciones_transicion}}. Actividades y responsables para el cambio
{{actividades}}; seguimiento {{seguimiento}}. Constancia de voluntad de ambas
partes {{voluntad}}; firmas y fecha {{firmas}}; copias entregadas {{copias}}.
La reversión no se presume por silencio ni altera otras condiciones sin su revisión.
''')],
'salarios-pendientes': [
section('Relación de periodos adeudados', '82,88', '''
Empresa {{empresa.nombre}}; persona {{persona.nombre}}; puesto {{persona.puesto}}.
Periodo, días o servicios y salario pactado {{periodos}}. Plazo de pago aplicable:
no mayor de una semana para trabajo material y de quince días para los demás
trabajadores, conforme al artículo 88 {{periodicidad}}.
Importes devengados {{devengados}}; pagos anteriores y comprobantes {{pagos_previos}};
saldo por cada periodo {{saldos}}. Diferencias en revisión {{diferencias}}.
'''),
section('Pago y constancia', '101', '''
Importe bruto {{bruto}}; deducciones con fundamento y soporte {{deducciones}};
neto {{neto}}. Fecha {{fecha_pago}}; medio {{medio_pago}}; referencia {{referencia}}.
Si se paga por depósito o medio electrónico, constancia de consentimiento
{{consentimiento_medio}}; los costos del medio corresponden al patrón.
Desglose de conceptos y deducciones entregado {{desglose}}. Firma o recibo
{{recibo}}. Saldo expresamente pendiente {{saldo_pendiente}}.
La recepción se limita a la cantidad indicada; no incluye renuncia de otros derechos.
''')],
'solicitud-conciliacion': [
section('Solicitante y contraparte', '684-B,684-C', '''
Al Centro de Conciliación {{centro_competente}}:
Solicitante {{persona.nombre}}, CURP {{curp}}, identificación {{identificacion}},
domicilio para notificaciones dentro del lugar de residencia del Centro
{{domicilio_notificaciones}}; contacto {{contacto}}. Buzón electrónico asignado
por el Centro, cuando exista {{buzon}}. Si no cuenta con identificación oficial,
medio de identificación a examinar por el Centro {{medio_alternativo}}.
Persona, sindicato o empresa a citar {{contraparte}}, domicilio para notificar
{{domicilio_contraparte}}. Si la persona trabajadora ignora el nombre del patrón,
domicilio donde prestó los servicios {{domicilio_servicios}}.
'''),
section('Objeto y presentación', '684-B,684-C,684-D', '''
Objeto de la cita {{objeto}}. Síntesis de lo que se pretende conciliar
{{pretension}}. Régimen, competencia y eventual excepción al trámite que deberá
revisar la autoridad {{revision_competencia}}. Fecha y firma {{firma_fecha}}.
Medio de presentación ante el Centro {{medio_presentacion}}; folio o acuse,
sólo después de presentar {{acuse_real}}; audiencia notificada {{audiencia}}.
Este es un escrito propio de apoyo, no el formulario oficial del CFCRL. Guardarlo
en Aurora no presenta una solicitud, no asigna audiencia y no suspende plazos.
El procedimiento conciliatorio no debe exceder de 45 días naturales conforme
al artículo 684-D; el cómputo concreto se verifica con las actuaciones del Centro.
''')],
}
