const cats=["","Crear imágenes","Editar imágenes","Generar video","Modelos de lenguaje","Ejecutar modelos","Texto a voz","Audio a texto","Música y sonido","Objetos 3D","Restaurar imágenes","Leer documentos","Programar con IA","Navegar y extraer datos","Diseñar interfaces","Asistentes","Consultar archivos con IA","Búsqueda por significado","Ajustar modelos","Operación de modelos","Pruebas comparativas","Conjuntos de datos","Agentes de voz","Robótica","Visión artificial","Skills"];
const el=id=>document.getElementById(id),form=el('busqueda'),list=el('lista'),clean=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const opt=(id,v,t)=>el(id).add(new Option(t,v));
cats.slice(1).forEach((c,i)=>opt('cat',i+1,c));
const license=x=>(x.terms==="Apache-2.0"?"APACHE-2.0":x.terms)||(!x.license||x.license==='NOASSERTION'?'Por revisar':x.license.toUpperCase());
const risk=x=>license(x).includes('NC-')?'La licencia excluye el uso comercial.':['MIT','APACHE-2.0','BSD-3-CLAUSE','BSD-2-CLAUSE','ISC'].includes(license(x))?'Permisiva para el código. Conserva los avisos y consulta las condiciones de distribución.':license(x).includes('GPL')?'Revisa las obligaciones sobre código fuente y distribución antes de integrar cambios.':'Consulta los términos de la versión concreta antes de vender o redistribuir.';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const card=x=>{
 const hf=x.repo.startsWith('hf:'),url=(hf?'https://huggingface.co/':'https://github.com/')+x.canonical;
 const alt=x.alt||{'lodestone-rock/flow':'https://huggingface.co/lodestones/Chroma1-Base','huggingface/diffusers':'https://huggingface.co/docs/diffusers/api/pipelines/mochi','rhasspy/piper':'https://github.com/OHF-Voice/piper1-gpl','black-forest-labs/flux':'https://huggingface.co/black-forest-labs/FLUX.2-klein-4B'}[x.repo];
 return '<article><span class="tag">'+cats[x.cat]+(x.archived?' · Archivado':x.rank&&x.rank<=3?' · Selección':'')+'</span><h3>'+esc(x.name)+'</h3><p>'+esc(x.task)+'</p><small>'+x.count.toLocaleString('es-MX')+(hf?' descargas en 30 días':' estrellas en GitHub')+' · '+x.date+'</small><details><summary>'+esc(license(x))+' · '+(x.ram||'Ver requisitos')+'</summary><b>'+esc(x.canonical)+'</b><p>'+(x.archived?'Proyecto archivado. ':'')+(x.ram?'Equipo de referencia • '+x.ram:'Memoria sin verificar. Revisa el equipo y la variante en la fuente.')+'</p><p>'+risk(x)+' Los modelos y sus archivos pueden tener otras condiciones.</p><p>Afiliación del proyecto sin verificar.</p><a href="'+url+'/commit/'+x.sha+'">Revisión '+x.sha.slice(0,7)+' ↗</a>'+(x.licenseUrl?'<br><a href="'+x.licenseUrl+'">Leer licencia ↗</a>':'')+(alt?' · <a href="'+alt+'">Referencia adicional ↗</a>':'')+'</details><div class="links"><a href="'+url+'">'+(hf?'Modelo y archivos':'Código y guía')+' ↗</a>'+(x.guide?'<a href="guia-'+x.guide+'.html">Práctica del tema</a>':'')+'</div></article>'
};
fetch('proyectos.json').then(r=>r.json()).then(data=>{
 if(!Array.isArray(data)||!data.length)throw Error();
 [...new Set(data.map(license))].sort().forEach(l=>opt('lic',l,l));
 const fields=['q','cat','ram','lic','orden'];
try{const prev=JSON.parse(sessionStorage.getItem('jj214')||'{}');for(const k of fields)if(typeof prev[k]==='string'&&(k==='q'||[...el(k).options].some(o=>o.value===prev[k])))el(k).value=prev[k]}catch{}
let limit=12;function render(more){if(more!==true)limit=12;
 const q=el('q').value.toLowerCase().split(/\s+/).filter(z=>!['de','la','el','un','una','en','para','con'].includes(z)).map(clean),cat=el('cat').value,lic=el('lic').value,ram=el('ram').value;
 try{sessionStorage.setItem('jj214',JSON.stringify(Object.fromEntries(fields.map(k=>[k,el(k).value]))))}catch{}
const found=new Map();
 for(const x of data){
 if(cat&&+cat!==x.cat||lic&&license(x)!==lic||ram&&!(ram==='nv'?!x.ram:x.ram.split(' ·')[0]===ram||ram==='CPU'&&x.ram.startsWith('CPU')))continue;
 const hay=clean(x.name+' '+x.repo+' '+cats[x.cat]+' '+x.task+' '+({4:'llm chat',6:'tts narrar',7:'asr transcribir',11:'ocr pdf',16:'rag',17:'embeddings',18:'lora',19:'mlops',20:'benchmarks',21:'datasets',25:'habilidades diseño frontend design'}[x.cat]||''));if(!q.every(w=>hay.includes(w)))continue;
 if(!found.has(x.repo))found.set(x.repo,x);
 }
 let rows=[...found.values()];
 const pref=['QwenLM/Qwen-Image-2.1','Wan-Video/Wan2.2','QwenLM/Qwen3','hexgrad/kokoro','OpenHands/OpenHands'];
 const score=x=>pref.includes(x.repo)?pref.indexOf(x.repo):10+(x.rank||10);
 rows.sort((a,b)=>Number(a.archived)-Number(b.archived)||(el('orden').value==='fecha'?b.date.localeCompare(a.date):el('orden').value==='stars'?Number(a.repo.startsWith('hf:'))-Number(b.repo.startsWith('hf:'))||b.count-a.count:score(a)-score(b)));
 el('total').textContent=rows.length+(rows.length===1?' proyecto':' proyectos');
 el('mas').hidden=limit>=rows.length;el('mas').onclick=()=>{const last=limit;limit+=12;render(true);list.children[last]?.querySelector('summary')?.focus()};list.innerHTML=rows.slice(0,limit).map(card).join('')||'<p>Prueba con otra palabra o limpia los filtros.</p>';
 }
 form.oninput=render;form.onsubmit=e=>e.preventDefault();form.onreset=()=>setTimeout(render,0);el('orden').onchange=render;render()
}).catch(()=>{el('total').textContent='No se pudo cargar el directorio';list.innerHTML='<a href="directorio.html">Reintentar</a>'})
const calc=el('calc');
function compute(){
 const a=[...calc.querySelectorAll('input')];
 el('coste').textContent=a.every(x=>x.validity.valid)?'Total estimado • '+(a[0].valueAsNumber*a[1].valueAsNumber/60+a[2].valueAsNumber).toFixed(2)+' USD':'Escribe tres valores válidos, sin negativos.'
}
calc.oninput=compute;calc.onsubmit=e=>e.preventDefault();compute()