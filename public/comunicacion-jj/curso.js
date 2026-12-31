"use strict";
const panel = document.getElementById("leccion");
const menu = document.getElementById("temario");
const storeKey = "comunicacion-jj.curso-comercial.v1";
let saved = {};
let storageOK = true;
try {
  const raw = JSON.parse(localStorage.getItem(storeKey) || "{}");
  if (raw && typeof raw === "object" && !Array.isArray(raw)) saved = raw;
} catch { storageOK = false; }
function progressFor(id) {
  if (!saved[id] || typeof saved[id] !== "object") saved[id] = {note:"",passed:false};
  return saved[id];
}
function isComplete(id) {
  const entry = progressFor(id);
  return entry.passed === true && typeof entry.note === "string" && entry.note.trim().length > 0;
}
function persist() {
  try { localStorage.setItem(storeKey,JSON.stringify(saved)); storageOK = true; }
  catch { storageOK = false; }
}
const escapeText = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const indexFromHash = () => lecciones.findIndex(row => row.id === location.hash.slice(1));
let current = Math.max(indexFromHash(),0);
const glyphs=[
  'M5 3h10l4 4v14H5zM14 3v5h5M8 12h8M8 16h5',
  'M4 5h16v12H9l-5 4zM8 9h8M8 13h5',
  'M3 5h12v14H3zM15 10l6-4v12l-6-4z',
  'M4 14v6h16v-6M12 16V3M6 9l6-6 6 6',
  'M3 4h18v16H3zM7 12l3 3 7-7'
];
function transcript(video,box,id){
  const content=box.querySelector(".scene-copy");
  const controller=new AbortController();
  video.addEventListener("emptied",()=>controller.abort(),{once:true});
  fetch("curso-medios/"+id+".vtt",{signal:controller.signal}).then(response=>{
    if(!response.ok)throw Error();
    return response.text();
  }).then(raw=>{
    if(!box.isConnected)return;
    const cues=[...raw.replace(/\r/g,"").matchAll(/^(\d+):(\d+):(\d+\.\d+) --> [^\n]+\n([^\n]+(?:\n[^\n]+)*)/gm)];
    if(!cues.length)return;
    content.replaceChildren();
    const buttons=cues.map(([,h,m,s,line])=>{
      const time=3600*Number(h)+60*Number(m)+Number(s);
      const button=document.createElement("button"),stamp=document.createElement("span");
      stamp.textContent=Math.floor(time/60)+":"+String(Math.floor(time%60)).padStart(2,"0");
      button.type="button";button.append(stamp,document.createTextNode(line));
      button.addEventListener("click",()=>{
        video.currentTime=time;
        video.play().catch(()=>{box.querySelector(".cue-hint").textContent="Abre el video con los controles del reproductor.";});
      });
      content.append(button);
      return {button,time};
    });
    box.querySelector(".cue-hint").textContent="Elige una frase para escucharla.";
    let last=-1;
    video.addEventListener("timeupdate",()=>{
      const active=buttons.findLastIndex(c=>video.currentTime>=c.time);
      if(active===last||active<0)return;
      if(last>=0)buttons[last].button.removeAttribute("aria-current");
      const b=buttons[active].button;b.setAttribute("aria-current","true");last=active;
      if(!content.matches(":focus-within,:hover"))content.scrollTop=b.offsetTop-content.clientHeight/3;
    });
  }).catch(()=>{ /* Se conserva el guion completo si faltan los subtítulos. */ });
}
function updateProgress() {
  const n = lecciones.filter(row => isComplete(row.id)).length;
  document.getElementById("avance").value=n;
  document.getElementById("contador").textContent=n+" de "+lecciones.length+" completados";
  const notes=lecciones.filter(row=>String(progressFor(row.id).note || "").trim()).length;
  document.getElementById("estado-proyecto").textContent=notes+" de "+lecciones.length+" entregables redactados · "+n+" módulos completados";
  menu.innerHTML=lecciones.map((row,i)=>'<a class="modulo" href="#'+row.id+'"'+(i===current?' aria-current="step"':'')+'><span aria-hidden="true">'+(isComplete(row.id)?"✓":String(i+1).padStart(2,"0"))+'</span><span class="module-art" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="'+glyphs[i]+'"/></svg></span><span>'+escapeText(row.short)+'<small>'+row.minutes+' min'+(isComplete(row.id)?' · Completado':'')+'</small></span></a>').join("");
}
function updateNoteStatus(text=""){
  const target=document.getElementById("nota-estado");
  target.textContent=!storageOK?"El navegador no permitió guardar. Descarga tu proyecto antes de salir.":text;
}
function pickModule(i,focus=false) {
  if(i<0 || i>=lecciones.length)return;
  current=i;
  const row=lecciones[i], entry=progressFor(row.id), id=row.id;
  const duration=Math.floor(row.duration/60)+":"+String(row.duration%60).padStart(2,"0");
  const note=typeof entry.note==="string"?entry.note:"";
  panel.innerHTML=`<p class="etiqueta">Módulo ${i+1} de ${lecciones.length}</p>
  <h2 id="titulo" tabindex="-1">${escapeText(row.title)}</h2><p class="lead">${escapeText(row.lead)}</p>
  <video class="player" controls playsinline preload="auto" poster="curso-medios/${id}.webp" aria-label="Video narrado en español: ${escapeText(row.title)}"><source src="curso-medios/${id}.mp4" type="video/mp4"><track kind="captions" src="curso-medios/${id}.vtt" srclang="es" label="Español"><a href="curso-medios/${id}.mp4">Abrir video en español</a></video>
  <div class="player-info"><span class="meta">Demostración JJ · ${duration} · Voz y subtítulos en español</span><button id="tutorial-btn" class="tutorial-button" type="button" aria-expanded="false" aria-controls="tutorial">Ver tutorial complementario</button></div><div class="tutorial" id="tutorial" hidden></div>
  <details class="transcripcion"><summary>Leer la transcripción</summary>${row.scenes.map(scene=>'<p>'+escapeText(scene[2])+'</p>').join("")}</details>
  <section class="trabajo"><h3>Práctica · ${row.minutes} min con el video</h3><ol>${row.steps.map(step=>'<li>'+escapeText(step)+'</li>').join("")}</ol>
  <details class="prompt"><summary>Instrucción para tu asistente de IA</summary><p>${escapeText(row.prompt)}</p></details>
  <label for="nota">${escapeText(row.input)}</label><textarea id="nota" maxlength="15000" placeholder="${escapeText(row.hint)}"></textarea><small class="guardar" id="nota-estado"></small></section>
  <section class="quiz"><h3>Comprueba tu criterio</h3><form id="prueba"><fieldset><legend>${escapeText(row.question)}</legend>${row.choices.map((choice,j)=>'<label class="choice"><input type="radio" name="opcion" value="'+j+'" '+(entry.passed&&j===row.correct?'checked':'')+' required><span>'+escapeText(choice)+'</span></label>').join("")}</fieldset>
  <div class="acciones"><button type="submit" class="button acento">Comprobar respuesta</button><a class="button metal" href="${i+1<lecciones.length?'#'+lecciones[i+1].id:'#proyecto'}">${i+1<lecciones.length?'Siguiente módulo':'Ver mi proyecto'}</a></div>
  <p class="feedback" role="status" id="feedback"></p></form></section>`;
  const video=panel.querySelector("video"),box=panel.querySelector(".transcripcion");
  const duo=document.createElement("div");duo.className="lesson-screen";
  video.before(duo);duo.append(video,box);
  box.open=matchMedia("(min-width: 980px)").matches;
  const lines=document.createElement("div");lines.className="scene-copy";
  lines.append(...box.querySelectorAll("p"));
  const hint=document.createElement("div");hint.className="cue-hint";
  box.querySelector("summary").textContent="Transcripción";
  box.append(hint,lines);transcript(video,box,id);
  const area=document.getElementById("nota");area.value=note;
  updateNoteStatus(note?"Borrador guardado en este navegador.":"Escribe tu práctica y comprueba la respuesta para completar este módulo.");
  const feedback=document.getElementById("feedback");
  if(entry.passed)feedback.textContent=row.why+(note.trim()?"":" Falta redactar tu práctica para completar el módulo.");
  area.addEventListener("input",()=>{
    const doneBefore=isComplete(id);entry.note=area.value;persist();
    updateNoteStatus("Borrador guardado en este navegador.");
    if(doneBefore!==isComplete(id)&&entry.passed)feedback.textContent=row.why+(isComplete(id)?" Módulo completado.":" Falta redactar tu práctica.");
    updateProgress();
  });
  document.getElementById("prueba").addEventListener("submit",ev=>{
    ev.preventDefault();const val = new FormData(ev.currentTarget).get("opcion");
    if(val===null)return;
    if(Number(val)!==row.correct){feedback.textContent="Revisa el caso y vuelve a intentarlo. "+row.why;return;}
    entry.passed=true;persist();updateProgress();updateNoteStatus(note || area.value ? "Borrador guardado en este navegador." : "");
    feedback.textContent="Correcto. "+row.why+(isComplete(id)?" Módulo completado.":" Redacta tu práctica para completar el módulo.");
  });
  document.getElementById("tutorial-btn").addEventListener("click",ev=>{
    const btn=ev.currentTarget,area=document.getElementById("tutorial");
    if(!area.hidden){area.replaceChildren();area.hidden=true;btn.setAttribute("aria-expanded","false");return;}
    panel.querySelector("video").pause();
    const [key,title,credit]=row.tutorial;
    area.innerHTML='<p><strong>'+escapeText(title)+'</strong> · '+escapeText(credit)+'</p><iframe src="https://www.youtube-nocookie.com/embed/'+key+'?hl=es" title="'+escapeText(title)+'" allow="encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe><a href="https://www.youtube.com/watch?v='+key+'" target="_blank" rel="noopener">Abrir el tutorial en YouTube</a>';
    area.hidden=false;btn.setAttribute("aria-expanded","true");
  });
  updateProgress();
  if(focus){panel.scrollIntoView({block:"start"});document.getElementById("titulo").focus({preventScroll:true});}
}
window.addEventListener("hashchange",()=>{const i=indexFromHash();if(i>=0)pickModule(i,true);});
document.getElementById("exportar").addEventListener("click",()=>{
  const sections=lecciones.map((row,i)=>["MÓDULO "+(i+1)+" · "+row.short,row.input,String(progressFor(row.id).note||"").trim() || "[Por redactar]",isComplete(row.id)?"Módulo completado.":"Módulo en curso."].join("\n"));
  const file=new Blob(["\ufeff"+["MI CURSO COMERCIAL CON IA","Proyecto de Comunicación JJ",...sections].join("\n\n")],{type:"text/plain;charset=utf-8"});
  const url=URL.createObjectURL(file);const a=document.createElement("a");a.href=url;a.download="Mi-proyecto-de-curso.txt";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
});
pickModule(current);
