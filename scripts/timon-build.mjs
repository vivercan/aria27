// node scripts/timon-build.mjs [source] [output] [local overlay for QA]
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {join,dirname} from 'node:path';
const [src='public/comunicacion-jj',out='public/timon-static',overlay]=process.argv.slice(2);
const read=n=>readFileSync(join(overlay&&existsSync(join(overlay,n))?overlay:src,n),'utf8').replace(/^\uFEFF/,'');
const data=n=>JSON.parse(read(n+'.json'));
function write(n,v){const path=join(out,n);mkdirSync(dirname(path),{recursive:true});writeFileSync(path,v)}
const host='https://timonface.com', base='/comunicacion-jj/',brand=base+'brand/',name='Timón Face';
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const clean=v=>(v||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').replaceAll('&amp;','&').replaceAll('&quot;','"').trim();
const safe=u=>/^https:\/\/[^/\s]+/i.test(u)?u:'';
const link=(href,title)=>`<a href="${esc(href)}">${esc(title)}</a>`;
const covers=read('reader-covers.js'),coverMap=JSON.parse(covers.slice(covers.indexOf('{'),covers.lastIndexOf('}')+1));
const share=read('compartir.js'), assistants=JSON.parse(share.split('const items=')[1].split('];')[0]+']');
const news=read('noticias.html');
write('news-source.txt',news);
for(const script of ['compartir','obtener','cabecera-jj','edicion','signal-desk','reader-detail']){
 const js=read(script+'.js')
 .replace('from.pathname.startsWith(base+"/")','["/noticias","/herramientas","/","/archivo","/tops","/skills"].includes(from.pathname)')
 .replace('new URL(back.href).pathname!==from.pathname','new URL(back.href).pathname.replace("/comunicacion-jj/","/").replace(".html","")!==from.pathname')
 .replaceAll('https://aria.jjcrm27.com/comunicacion-jj',host)
 .replace(/out=new URL\(base\+current\.pathname[^\n]+;/,'out=new URL(current.pathname,base);')
 .replace('if(/^\\/comunicacion-jj\\/?$/.test(location.pathname))','if(location.pathname==="/")')
 .replace('const path=location.pathname.split("/").pop().replace(".html","");','const path=document.documentElement.dataset.jjQuery?"ficha":location.pathname.split("/").pop().replace(".html","").replace(/^cursos$/,"curso");')
 .replaceAll('new URLSearchParams(location.search)','new URLSearchParams(document.documentElement.dataset.jjQuery||location.search)')
 .replaceAll('fetch("noticias.html"','fetch("/timon-static/news-source.txt"')
 .replace('}catch{root.replaceChildren(paragraph("No se pudo cargar','}catch{if(root.querySelector(".tf-content"))return;root.replaceChildren(paragraph("No se pudo cargar')
 .replace('if(article){url.hash=article.id;url.search="";}','if(article&&/^[\\w-]+$/.test(article.id)){url.pathname="/skills/"+article.id;url.hash="";url.search="";}')
 .replace('const more=card.querySelector(\'.reader-more[href*="ficha.html"]\');','const more=card.querySelector(\'.reader-more[href*="ficha.html"],.reader-more[data-jj-original]\');')
 .replace('new URL(more.href).searchParams','new URL(more.dataset.jjOriginal||more.href).searchParams')
 .replaceAll('false,location.href)','false,new URL("ficha.html?"+p.toString(),document.baseURI).href)')
 .replaceAll('.endsWith("tops.html")','.endsWith("/tops")');
 write((script==='reader-detail'?'ficha':script)+'.js',js);
}
function adaptLinks(){
 function fix(a){
  const raw=a.getAttribute('href');
  if(!raw||a.hasAttribute('download'))return;
  if(raw.startsWith('#')){a.setAttribute('href',location.pathname+location.search+raw);return}
  let u;try{u=new URL(a.href,document.baseURI)}catch{return}
  if(u.origin!==location.origin||!/^\/comunicacion-jj(?:\/|$)/.test(u.pathname))return;
  const file=u.pathname.split('/').pop(),p=u.searchParams,id=p.get('id'),type=p.get('tipo');
  let path;
  if(file==='ficha.html'){
   a.dataset.jjOriginal=u.href;
   if(!/^[\w-]+$/.test(id||''))return;
   if(type==='noticia')path='/noticias/'+id;
   if(type==='herramienta')path='/herramientas/'+id;
   if(type==='revision'&&/^\d{4}-\d{2}-\d{2}$/.test(p.get('fecha')))path='/revision/'+id+'-'+p.get('fecha');
   if(!path)return;
   for(const key of ['tipo','id','fecha'])p.delete(key);
  }else if(!file||file==='comunicacion-jj'||file==='index.html')path='/';
  else if(/^[\w-]+\.html$/.test(file))path='/'+(file==='curso.html'?'cursos':file.slice(0,-5));
  else return;
  a.setAttribute('href',path+u.search+u.hash);
 }
 function scan(n){if(n.nodeType!==1)return;if(n.matches('a[href]'))fix(n);n.querySelectorAll('a[href]').forEach(fix)}
 scan(document.body);
 new MutationObserver(records=>records.forEach(r=>r.type==="attributes"?fix(r.target):r.addedNodes.forEach(scan))).observe(document.body,{subtree:true,childList:true,attributeFilter:["href"]});
}
write('nav.js','('+adaptLinks.toString()+')();');
write('list.css',`.tf-index,.tf-content{max-width:72rem;margin:1.4rem auto;padding:1.2rem;background:white;color:#152944;border-radius:12px;overflow-wrap:anywhere;line-height:1.55}.tf-index ul{padding-inline-start:1.2rem;columns:18rem}.tf-index li{break-inside:avoid;margin-bottom:.65rem}.tf-index a,.tf-content a{color:#153eaa;text-decoration:underline}.tf-index summary{cursor:pointer;font-weight:700}.tf-content img{display:block;max-width:100%;height:auto;border-radius:10px}.tf-content a[download]{display:inline-block;padding:.8rem 1rem;background:#163eb1;color:white;border-radius:8px}.tf-content h1{line-height:1.15;font-size:clamp(1.6rem,4vw,2.5rem)}`);
write('manifest.webmanifest',JSON.stringify({name,short_name:name,lang:'es-MX',start_url:'/',scope:'/',display:'standalone',theme_color:'#14253e',background_color:'#ffffff',icons:['icon-192','icon-512','maskable-512'].map(i=>({src:brand+i+'.png',sizes:i.slice(-3)+'x'+i.slice(-3),type:'image/png',purpose:i.startsWith('maskable')?'maskable':'any'}))}));
const pages=[], routes={},groups={herramientas:'Herramientas',noticias:'Noticias',skills:'Skills',revision:'Reseñas',agentes:'Agentes',modelos:'Modelos'};
const pkg=new Map(data('paquetes').map(i=>[i.id,i]));
function add(cat,id,title,desc,paragraphs,url,date,key,extra={}){
 if(!/^[a-zA-Z0-9_-]+$/.test(id)||!title||!desc)throw Error(cat+'/'+id+' incomplete');
 const path='/'+cat+'/'+id,cover=coverMap[key]?.path;
 const image=cover?new URL(cover,host+base).href:undefined;
 const body=paragraphs.filter(Boolean).map(t=>'<p>'+esc(t)+'</p>').join('')+(safe(url)?'<p>'+link(url,'Consultar fuente original ↗')+'</p>':'');
 pages.push({cat,path,title,desc,body,image,date,...extra});
}
for(const i of data('catalogo'))add('herramientas',i.id,i.nombre,i.funcion,[i.novedad?.cambio,i.prueba],i.url,i.incorporada,'herramienta:'+i.id,{query:'tipo=herramienta&id='+i.id,type:'SoftwareApplication',category:i.tipo,updated:i.novedad?.fecha});
for(const [id,title,label,question,desc,example,skill,task,url] of assistants){
 if(pages.some(p=>p.path==='/herramientas/'+id))continue;
 add('herramientas',id,title,desc,[label+' · '+question,example],url,null,null,{type:'SoftwareApplication',image:host+base+'guia-ia/'+id+'.svg',extra:link('/?guia='+id,'Abrir guía de '+title)+(pkg.has(skill)?' · '+link('/skills/'+skill,task):'')});
}
for(const d of data('ediciones'))for(const i of d.entradas)add('revision',i.id+'-'+d.fecha,i.titulo||i.nombre,i.resuelve||i.breve,[i.breve,i.prueba,i.limite],i.url,d.fecha,'revision:'+i.id+':'+d.fecha,{query:'tipo=revision&id='+i.id+'&fecha='+d.fecha,type:'Article',category:i.categoria});
// First production READY for each editorial cut. Source dates are independent.
const publicationTimes=new Map();
const cuts=JSON.parse(readFileSync(new URL('./timon-publicaciones.json',import.meta.url),'utf8'));
function checkPublication(d){
 if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}T\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(d)||!iso(d)||new Date(d).toISOString()!==d.replace(/(\d\d)Z$/,(v,sec)=>d.includes('.')?v:sec+'.000Z'))throw Error('Invalid publication time '+d);
 return d;
}
for(const {readyAt,ids,commit,deployment,pr} of cuts){
 if(!Number.isInteger(pr)||!/^dpl_\w+$/.test(deployment)||!/^[a-f0-9]{40}$/.test(commit)||!Array.isArray(ids)||!ids.length)throw Error('Invalid publication evidence');
 for(const id of ids){
  if(publicationTimes.has(id))throw Error('Duplicate publication '+id);
  publicationTimes.set(id,checkPublication(readyAt));
 }
}
// La fecha de archivo es editorial. Usarla solo si el enlace es inequívoco.
const archivedDates=new Map();
for(const week of data('historial'))for(const item of week.entradas){
 if(!safe(item.url)||!iso(item.fecha))continue;
 archivedDates.set(item.url,archivedDates.has(item.url)?null:item.fecha);
}
for(const [a] of news.matchAll(/<article\b[^>]*>[\s\S]*?<\/article>/gi)){
 const id=a.match(/<article[^>]*\bid="([^"]+)"/)?.[1];
 if(!id)continue;
 // Optional verified editorial timestamp, UTC, distinct from the original source date.
 const explicit=a.slice(0,a.indexOf('>')).match(/\sdata-published-at="([^"]*)"/);
 if(explicit){
  if(publicationTimes.has(id)&&publicationTimes.get(id)!==explicit[1])throw Error('Conflicting publication '+id);
  publicationTimes.set(id,checkPublication(explicit[1]));
 }
 const part=re=>clean(a.match(re)?.[1]);
 const articleSource=part(/href="(https:[^"]+)"/);
 const publishedAt=publicationTimes.get(id)??archivedDates.get(articleSource);
 const photo=a.match(/(?:src|poster)="((?:fuentes|medios)\/[\w.-]+\.(?:png|webp|jpg|jpeg))"/i)?.[1];
 if(photo&&!coverMap['noticia:'+id])coverMap['noticia:'+id]={path:photo};
 add('noticias',id,part(/<h2[^>]*>(.*?)<\/h2>/s),part(/class="news-intro"[^>]*>(.*?)<\/div>/s),[part(/class="news-full"[^>]*>(.*?)<\/div>/s)],articleSource,publishedAt??part(/datetime="([^"]+)"/),'noticia:'+id,{query:'tipo=noticia&id='+id,type:'NewsArticle'});
 publicationTimes.delete(id);
}
if(publicationTimes.size)throw Error('Unknown publication '+[...publicationTimes.keys()].join(','));
// Las fichas compartidas deben funcionar incluso sin JavaScript.
function skillEvidence(i,p,download,art){
 const m=i.estudio||{};
 const parts=[];
 if(download){
  parts.push(`<div class="tf-actions"><a class="jj-get" download href="${esc(p.zip)}">Descargar ZIP</a></div>
  <p>Guarda el ZIP en tu equipo o elige una carpeta sincronizada de tu cuenta. Descomprime el archivo, revisa SKILL.md y la licencia antes de importarlo en una aplicación compatible.</p>
  <details><summary>Verificar SHA-256</summary><code>${esc(p.sha256)}</code></details>`);
 }else{
  parts.push(link(safe(i.source),'Fuente oficial')+' · '+link('/skills#'+i.id,'Ver instalación en la biblioteca'));
 }
 if(i.platforms?.length)parts.push('<p><strong>Compatible con </strong>'+esc(i.platforms.join(' · '))+'</p>');
 if(i.distribution)parts.push('<p>'+esc(i.distribution)+'</p>');
 if(download&&/\bnpx\b/.test(i.requirements||''))parts.push('<p>El comando de la fuente puede instalar otra versión. Usa el ZIP para obtener exactamente la revisión indicada.</p>');
 const original=i.id==='constraint-driven-development'?'control-pruebas.svg':m.imagen;
 const example=art&&original?'<img loading="lazy" src="medios/'+esc(original)+'" alt="Ejemplo documentado de '+esc(i.name)+'">':'';
 const proof=[i.scope,m.alcance,i.review].filter(Boolean);
 const checks=(i.checks||[]).map(([text,ok])=>'<li><strong>'+(ok?'Cumplió':'No cumplió')+'</strong> · '+esc(text)+'</li>');
 if(proof.length||checks.length||example){
  parts.push('<details class="tf-proof"><summary>Alcance y evidencia'+(checks.length?' · '+checks.length+' controles':'')+'</summary>'+
   example+[...new Set(proof)].map(text=>'<p>'+esc(text)+'</p>').join('')+(checks.length?'<ul>'+checks.join('')+'</ul>':'')+'</details>');
 }
 const videos=(m.clips||[]).map(([key,label])=>{
  if(!/^[\w-]+$/.test(key)||!existsSync(join(src,'medios',key+'.mp4')))throw Error('Clip faltante '+i.id);
  return `<figure><figcaption>${esc(label)}</figcaption><video controls playsinline preload="none" aria-label="${esc(label)}" src="medios/${key}.mp4"></video></figure>`;
 });
 for(const [id,label] of m.tutoriales||[]){
  if(/^[\w-]{11}$/.test(id))videos.push('<p>'+link('https://www.youtube.com/watch?v='+id,label+' ↗')+'</p>');
 }
 if(videos.length)parts.push('<details class="tf-videos"><summary>Ver videos y tutoriales</summary>'+videos.join('')+'</details>');
 if(art)parts.push('<small>Portada creada con IA para Timón Face. La evidencia de uso se presenta por separado.</small>');
 return parts.join('');
}
for(const i of [...data('biblioteca'),...data('diseno')]){
 const p=pkg.get(i.id),zip=p?.zip;
 const canDownload=/^(?:descargas\/|\/jj-skills\/)[\w.-]+\.zip$/.test(zip)&&/^[a-f0-9]{64}$/i.test(p.sha256);
 let image=host+base+'medios/'+i.estudio?.imagen;
 const art='medios/portada-'+i.id+'.webp';
 const hasArt=existsSync(join(src,art));
 if(hasArt)image=host+base+art;
 else if(!i.estudio?.imagen){
  image=host+'/timon-static/skills/'+i.id+'.svg';
  const title=i.name.slice(0,48);
  write('skills/'+i.id+'.svg',`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 480" width="1200" height="480"><rect width="1200" height="480" fill="#132640"/><g font-family="sans-serif" x="60"><text x="60" y="115" fill="#beff42" font-size="38">TIMÓN FACE / SKILLS</text><text x="60" y="265" font-size="${Math.min(80,Math.floor(1700/title.length))}" fill="white">${esc(title)}</text><text x="60" y="385" fill="#ccdffc" font-size="32">${esc(i.author)}</text></g></svg>`);
 }
 add('skills',i.id,i.name,i.desc||i.purpose,[i.task||i.example,i.how||i.requirements,p?.licencia||i.license,p?.version&&'Versión '+p.version],i.source,i.date,null,{image,extra:skillEvidence(i,p,canDownload,hasArt)});
}

const org={'@type':'Organization','@id':host+'/#org',name,url:host+'/',logo:host+brand+'logo.png',slogan:'Inteligencia sin anestesIA'};
const website={'@type':'WebSite','@id':host+'/#site',name,url:host+'/',publisher:{'@id':org['@id']},inLanguage:'es-MX'};
function iso(d){return /^\d{4}-\d\d-\d\d(?:T.*)?$/.test(d)&&Number.isFinite(Date.parse(d))?d:undefined}
function render(html,p){
 const {path,title,desc,cat,query,type='WebPage',image=host+brand+'social.png',noindex}=p;
 const url=host+path,t=path==='/'?title:title+' | '+name;
 const trail=[['Inicio','/']];
 if(cat)trail.push([groups[cat],cat==='revision'?'/archivo':'/'+cat]);
 if(path!=='/')trail.push([title,path]);
 const schema={'@context':'https://schema.org','@graph':[org,website,{'@type':type,url,name:title,description:desc,image,headline:type.endsWith('Article')?title:undefined,author:type.endsWith('Article')?{'@id':org['@id']}:undefined,datePublished:iso(p.date),dateModified:iso(p.updated)>=iso(p.date)?p.updated:undefined,inLanguage:'es-MX',publisher:{'@id':org['@id']}},{'@type':'BreadcrumbList',itemListElement:trail.map(([name,path],i)=>({'@type':'ListItem',position:i+1,name,item:host+path}))}]};
 const icons=assistants.filter(([id])=>id!=='huggingface').map(([id])=>base+'guia-ia/'+id+'.svg');
 const preload=[brand+'logo.png',...icons,brand+'mapache.webp'].map((href,i)=>'<link rel="preload" as="image" href="'+esc(href)+'"'+(i===0?' fetchpriority="high"':'')+'>').join('');
 const head=`<base href="${base}">${preload}<title>${esc(t)}</title><meta name="description" content="${esc(desc)}"><meta name="robots" content="${noindex?'noindex,follow':'index,follow,max-image-preview:large'}">${noindex?'':'<link rel="canonical" href="'+url+'">'}
 <meta property="og:site_name" content="Timón Face"><meta property="og:locale" content="es_MX"><meta property="og:type" content="${type.endsWith('Article')?'article':'website'}"><meta property="og:url" content="${url}"><meta property="og:title" content="${esc(t)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${esc(image)}"><meta name="twitter:card" content="summary_large_image">
 <link rel="icon" href="${brand}favicon.ico"><link rel="icon" type="image/svg+xml" href="${brand}favicon.svg"><link rel="apple-touch-icon" href="${brand}apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest">
 <script type="application/ld+json">${JSON.stringify(schema).replaceAll('<','\\u003c')}</script>`;
 html=html.replace(/reader-visual\.js\?v=[\w-]+/g,'reader-visual.js?v=visible-20270102');
 html=html.replace(/<base\b[^>]*>|<title>.*?<\/title>|<meta [^>]*(?:name|property)="(?:robots|description|og:[^"]+|twitter:[^"]+)"[^>]*>|<link [^>]*rel="(?:canonical|icon|apple-touch-icon|manifest)"[^>]*>|<script [^>]*application\/ld\+json[^>]*>.*?<\/script>/gis,'')
 .replace(/<meta charset="utf-8"\s*\/?>/gi,'').replace(/<head>/i,()=>'<head><meta charset="utf-8">'+head)
 .replace(/<html\b/i,()=>query?'<html data-jj-query="'+esc(query)+'"':'<html')
 .replace(/<script\b[^>]*src="(?:\/comunicacion-jj\/)?(compartir|obtener|edicion|reader-detail|signal-desk|cabecera-jj)\.js[^"]*"[^>]*><\/script>/gi,(_,s)=>s==='reader-detail'&&!query&&path!=='/ficha'?'':'<script defer src="/timon-static/'+(s==='reader-detail'?'ficha':s)+'.js"></script>')
 .replace('</head>',`<link rel="stylesheet" href="/timon-static/list.css"><link rel="stylesheet" href="${brand}brand.css"><script defer src="${brand}brand.js"></script><script defer src="/timon-static/nav.js"></script></head>`);
 if(p.body!==undefined){
 if(!query && cat) html=html.replace(/<a [^>]*id="back"[^>]*>/, '<a id="back" href="/'+cat+'">');
 const content=`<div class="tf-content"><h1>${esc(title)}</h1>${iso(p.date)?'<time datetime="'+esc(p.date)+'">'+esc(p.date.slice(0,10))+'</time>':''}<p>${esc(desc)}</p>${p.image?'<img width="768" src="'+esc(image.startsWith(host+'/')?image.slice(host.length):image)+'" alt="'+esc(title)+'">':''}${p.extra||''}${p.body}</div>`;
 html=html.replace(/(<article id="detail-content"[^>]*>).*?<\/article>/s,(_,a)=>a+content+'</article>').replace(/<noscript>.*?<\/noscript>/gs,'');
 }
 const links=pages.filter(i=>path==='/'+i.cat||path==='/archivo'&&i.cat==='revision'||path==='/agentes'&&i.category==='Agentes'||path==='/modelos'&&/\bmodelo(s)?\b/i.test(i.title+' '+i.desc));
 const nav=`<details class="tf-index" ${['/agentes','/modelos'].includes(path)?'open':''}><summary>Explorar Timón Face${links.length?' · '+links.length+' fichas':''}</summary><p>${[['/','Inicio'],['/herramientas','Herramientas'],['/noticias','Noticias'],['/agentes','Agentes'],['/modelos','Modelos'],['/skills','Skills'],['/cursos','Cursos'],['/archivo','Archivo'],['/directorio','Directorio'],['/tops','Tops'],['/lectura','Lectura']].map(i=>link(...i)).join(' · ')}</p><ul>${links.map(i=>'<li>'+link(i.path,i.title)+'</li>').join('')}</ul></details>`;
 html=html.replace('</main>',()=>nav+'</main>');
 if(Object.hasOwn(routes,path))throw Error('Duplicate URL '+path);
 if(!noindex)routes[path]=iso(p.updated)>=iso(p.date)?p.updated:iso(p.date)||null;
 write((path==='/'?'index':path.slice(1))+'.html',html);
}
const template=read('ficha.html');
for(const p of pages)render(template,p);
for(const file of readdirSync(src).filter(f=>/^[\w-]+\.html$/.test(f)&&!f.startsWith('google'))){
 const html=read(file),path=file==='index.html'?'/':file==='curso.html'?'/cursos':'/'+file.slice(0,-5);
 const title=path==='/'?'Timón Face | Herramientas, noticias y agentes de inteligencia artificial':clean(html.match(/<title>(.*?)<\/title>/is)?.[1]).split('|')[0].trim();
 const desc=path==='/'?'Descubre las mejores herramientas, agentes, modelos, skills y noticias de inteligencia artificial. Aprende, descarga y aprovecha la IA antes que los demás.':clean(html.match(/name="description"\s+content="([^"]+)"/i)?.[1])||title;
 render(html,{path,title,desc,noindex:path==='/ficha'});
}
for(const path of ['/agentes','/modelos'])render(template,{path,title:groups[path.slice(1)]+' de inteligencia artificial',desc:path==='/agentes'?'Compara agentes para coordinar tareas, investigar y automatizar procesos.':'Consulta modelos y herramientas que los utilizan, con ejemplos, requisitos y límites.',body:''});
render(template,{path:'/404',title:'Página no encontrada',desc:'Revisa el enlace o vuelve al inicio de Timón Face.',image:host+brand+'mapache.webp',body:link('/','Volver al inicio'),noindex:true});
write('routes.json',JSON.stringify(routes));
const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';
write('sitemap.xml',xml+'>'+Object.entries(routes).map(([path,d])=>`<url><loc>${host+path}</loc>${d?'<lastmod>'+esc(d)+'</lastmod>':''}</url>`).join('\n')+'</urlset>');
// A missing timestamp must not silently drop the next radar batch.
// Keep the previous date-only path when there is no better publication evidence.
const now=Date.now();
const recent=pages.filter(i=>i.type==='NewsArticle'&&Date.parse(i.date)<=now&&now-Date.parse(i.date)<172800000)
 .sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).slice(0,1000);
write('sitemap-news.xml',xml+' xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">'+recent.map(i=>`<url><loc>${host+i.path}</loc><news:news><news:publication><news:name>Timón Face</news:name><news:language>es</news:language></news:publication><news:publication_date>${esc(i.date)}</news:publication_date><news:title>${esc(i.title)}</news:title></news:news></url>`).join('\n')+'</urlset>');
write('robots.txt','User-agent: *\nAllow: /\nSitemap: '+host+'/sitemap.xml\n'+(recent.length?'Sitemap: '+host+'/sitemap-news.xml\n':''));
console.log('Timón Face:',Object.keys(routes).length,'URLs,',pages.length,'fichas,',recent.length,'noticias recientes');
if (!process.argv[2]) writeFileSync("timon-paths.json", JSON.stringify(routes));
write("cba8e8c1212b48ce9a5cb417356d4f52.txt","cba8e8c1212b48ce9a5cb417356d4f52");




