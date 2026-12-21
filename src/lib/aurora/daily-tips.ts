const tips = [
  ["Contrata con criterio, no con prisa.", "Define tres competencias observables del puesto antes de entrevistar. Haz las mismas preguntas clave a cada candidato."],
  ["El tiempo también deja huella.", "Revisa una jornada pendiente y documenta el motivo de cualquier corrección. Una aclaración hoy evita una discusión mañana."],
  ["Que el expediente hable claro.", "Verifica que cada archivo tenga nombre, fecha y persona correcta. Separa el documento recibido de tu interpretación."],
  ["Pregunta por hechos, no por etiquetas.", "En una entrevista, pide una situación concreta, la acción de la persona y el resultado. Registra la evidencia relacionada con el puesto."],
  ["Un acuerdo sin fecha se queda en intención.", "Cierra cada seguimiento con una acción, una persona responsable y una fecha de revisión."],
  ["La bienvenida también retiene.", "Antes del ingreso, confirma quién recibe a la persona, qué herramientas necesita y qué hará en su primera semana."],
  ["El buen consejo empieza por escuchar.", "Dedica diez minutos a una conversación sin interrupciones. Pregunta qué obstáculo puede resolver RH esta semana."],
  ["Cada envío tiene destino.", "Antes de compartir un expediente, revisa destinatario, propósito, autorización y archivos. Comparte solo lo necesario."],
  ["La fuente vale más que el rumor.", "Si te comparten una reforma, abre la publicación oficial y distingue la fecha de publicación de la entrada en vigor."],
  ["Lo urgente merece un orden.", "Registra primero qué pasó, quién necesita atención y cuál es el siguiente paso. Completa el detalle cuando la situación lo permita."],
  ["Un puesto claro abre mejores puertas.", "Revisa una vacante: funciones, ubicación, horario y requisitos relacionados con el trabajo deben entenderse sin explicación adicional."],
  ["Reconoce la acción que quieres repetir.", "Da una retroalimentación concreta: describe lo que la persona hizo y el efecto que tuvo en el equipo."],
  ["La capacitación se nota al hacer.", "Después de una capacitación, acuerda una tarea práctica y una fecha para revisar lo aprendido."],
  ["Antes de dar el sí, reúne el porqué.", "Comprueba qué estudios están solicitados, cuáles tienen resultado y cuáles carecen de evidencia. Un pendiente no es un resultado."],
  ["La prevención gana tiempo.", "Revisa un riesgo cotidiano con el equipo y asigna un responsable para corregirlo. Deja constancia del seguimiento."],
  ["Cada versión cuenta su historia.", "Identifica el formato vigente y archiva los anteriores. Conserva quién revisó el contenido y para qué alcance."],
  ["El cierre también es parte del trato.", "En una salida, organiza documentos, equipo, accesos y pendientes con responsables. Verifica por separado los conceptos que requieran revisión legal."],
  ["Medir es empezar a entender.", "Elige una señal útil: tiempo para cubrir una vacante, pendientes vencidos o capacitación completada. Compara siempre periodos equivalentes."],
  ["La confianza no se improvisa.", "Explica al candidato el siguiente paso y cuándo recibirá una respuesta. Si la fecha cambia, actualiza el compromiso."],
  ["Menos cabos sueltos, más equipo.", "Revisa los tres pendientes más antiguos de RH. Cierra uno o registra qué falta para resolverlo."],
  ["Los datos también necesitan cuidado.", "Revisa quién necesita acceso a cada documento y evita duplicar información sensible fuera del expediente."],
  ["El relevo empieza antes de la ausencia.", "Documenta una tarea crítica y quién puede cubrirla. Comprueba que la explicación sirva a alguien que no la realiza diario."],
  ["La claridad baja el volumen al conflicto.", "Cuando existan versiones diferentes, regístralas por separado y distingue lo confirmado de lo pendiente."],
  ["Un buen proceso también sabe esperar.", "Confirma que el instrumento, proveedor y autorización del estudio estén definidos antes de programarlo."],
  ["Escuchar al que llega mejora el camino.", "Pregunta a una persona recién incorporada qué fue claro y qué faltó. Convierte su respuesta en una mejora concreta."],
  ["No todo pendiente tiene la misma prisa.", "Ordena los casos por fecha comprometida e impacto en las personas. Atiende primero el riesgo inmediato."],
  ["Una firma merece una lectura.", "Entrega los documentos con tiempo para revisarlos y aclarar dudas. Conserva la versión que efectivamente se utilizó."],
  ["La experiencia cuenta cuando se puede contar.", "Pide ejemplos de tareas parecidas a las del puesto y registra qué parte realizó la persona."],
  ["La mejora cabe en un paso.", "Elige un formulario que genere dudas, elimina una pregunta innecesaria y explica con claridad la siguiente acción."],
  ["La seguridad empieza en lo cotidiano.", "Pregunta al equipo qué dificultad se ha normalizado. Una observación pequeña puede revelar una mejora importante."],
  ["Humanos primero, también en el proceso.", "Revisa si una instrucción de RH puede entenderse bajo presión. Usa una acción por paso y palabras conocidas."],
];
export function dailyTip(now = new Date()) {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const index = Math.floor(Date.parse(day + "T12:00:00Z") / 86400000) % tips.length;
  return { title: tips[index][0], text: tips[index][1], day };
}
