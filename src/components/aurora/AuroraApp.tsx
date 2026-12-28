"use client";

import Image from "next/image";
import {useCallback,useEffect,useLayoutEffect,useRef,useState,useId, type FormEvent} from "react";
import {Home,Users,Newspaper,CircleAlert,ScanFace,BriefcaseBusiness,ClipboardCheck,Clock,FolderOpen,BookOpen,Calculator,MessageCircle,Search,Plus,Download,X,LogOut,ArrowUpRight,FileText,RefreshCw,FilePenLine,History,Settings, type LucideIcon} from "lucide-react";
import {fields,titles,singular,labels,descriptions} from "@/lib/aurora/fields";
import {RESOURCES,schemas,csvCell,overtime,type Resource} from "@/lib/aurora/schema";
import {overtimeDocument} from "@/lib/aurora/labor";
import {SOURCES} from "@/lib/aurora/sources";
import AuroraLogin from "./AuroraLogin";
import AuroraHome from "./AuroraHome";
import AuroraHealth from "./AuroraHealth";
import AuroraOperations, {AuroraAttention, AuroraCandidateBoard, AuroraDuplicates} from "./AuroraOperations";
import AuroraDocumentVersions from "./AuroraDocumentVersions";
import {useAuroraDraft, useUnsavedGuard, confirmAuroraNavigation} from "./useAuroraDraft";
import {saveAuroraRecord} from "@/lib/aurora/save-record";
import {keepDialogFocus} from "@/lib/aurora/dialog-focus";
import {parseLegalLink} from "@/lib/aurora/legal-workbench";
import AuroraNatureVideo from "./AuroraNatureVideo";
import AuroraAccounts from "./AuroraAccounts";
import AuroraCvImport from "./AuroraCvImport";
import AuroraSourcing from "./AuroraSourcing";
import AuroraConnections from "./AuroraConnections";
import AuroraSettings, {type WorkspaceResponse} from "./AuroraSettings";
import AuroraTemplates from "./AuroraTemplates";
import AuroraProtocol from "./AuroraProtocol";
import AuroraCaptureFields, { initialCaptureValues, type CaptureRow } from "./AuroraCaptureFields";
import { socioeconomicLines } from "@/lib/aurora/socioeconomic";
import AuroraKnowledge from "./AuroraKnowledge";
import AuroraBiometrics from "./AuroraBiometrics";
import {AuroraInstallButton,AuroraInstallGuide,useAuroraPwa} from "./AuroraPwa";
import {emptyWorkspace,type WorkspaceSettings} from "@/lib/aurora/workspace";
const DEFAULT_WORKSPACE=emptyWorkspace();

type Row={id:string;created_at:string;updated_at:string;[key:string]:unknown};
type Page=Resource|"home"|"library"|"calculator"|"chat"|"documents"|"templates"|"settings"|"updates"|"biometrics"|"sourcing"|"operations";
type User={name:string;email:string;role:string;individual?:boolean};
type Bundle={items:Row[];total:number;next:number|null};
type Chat={id:string;question:string;answer:string;sources:{id:string;title:string;url:string}[];created_at:string};
const navigation:{id:Page;label:string;icon:LucideIcon}[]=[{id:"home",label:"Inicio",icon:Home},{id:"candidates",label:"Candidatos",icon:Search},{id:"sourcing",label:"Búsqueda externa",icon:Search},{id:"operations",label:"Agenda y seguimiento",icon:Clock},{id:"vacancies",label:"Vacantes",icon:BriefcaseBusiness},{id:"evaluations",label:"Evaluaciones",icon:ClipboardCheck},{id:"people",label:"Personas",icon:Users},{id:"time_entries",label:"Jornadas",icon:Clock},{id:"cases",label:"Casos",icon:FolderOpen},{id:"biometrics",label:"Biométricos",icon:ScanFace},{id:"documents",label:"Documentos",icon:FileText},{id:"templates",label:"Machotes y formatos",icon:FilePenLine},{id:"library",label:"Biblioteca legal",icon:BookOpen},{id:"updates",label:"Consejo y novedades",icon:Newspaper},{id:"calculator",label:"Calculadora",icon:Calculator},{id:"chat",label:"Aurora",icon:MessageCircle},{id:"settings",label:"Configuración",icon:Settings}];
const emptyData=()=>Object.fromEntries([...RESOURCES,"documents"].map(r=>[r,{items:[],total:0,next:null}])) as unknown as Record<Resource|"documents",Bundle>;
const str=(v:unknown)=>String(v??"");
const dateLabel=(v:unknown)=>{if(!v)return "Sin fecha";const d=new Date(str(v).length===10?str(v)+"T12:00:00":str(v));return Number.isNaN(d.getTime())?"Sin fecha":new Intl.DateTimeFormat("es-MX",{dateStyle:"medium",timeZone:"America/Mexico_City"}).format(d);};
const money=(v:number)=>new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN"}).format(v);
const label=(v:unknown)=>labels[str(v)]||str(v);

async function request<T>(url:string,options:RequestInit={}):Promise<T>{
 const r=await fetch(url,{...options,credentials:"same-origin",cache:"no-store",headers:options.body instanceof FormData?options.headers:{"content-type":"application/json",...options.headers}});
 const data=await r.json().catch(()=>({error:"No se recibió una respuesta válida"}));
 if(!r.ok)throw new Error(data.error||`No se pudo completar la operación (${r.status})`);
 return data as T;
}
function Badge({value}:{value:unknown}){const v=str(value);return <span className={"aur-status "+(["completado","activo","contratado","resuelto","aclarado","cubierta"].includes(v)?"ok":["pendiente","en_revision","por_aclarar","entrevista","evaluacion"].includes(v)?"wait":"")}>{label(value)||"Sin estado"}</span>;}
function Modal({title,onClose,children}:{title:string;onClose:()=>void;children:React.ReactNode}){
 const ref=useRef<HTMLDialogElement>(null),heading=useId();
 useLayoutEffect(()=>{
  const trigger=document.activeElement as HTMLElement|null,dialog=ref.current;
  // React's autoFocus runs while the dialog is hidden. Focus the first usable
  // field only after the native modal opens; draft renders must not move it again.
  dialog?.showModal();
  dialog?.querySelector<HTMLElement>('input:not([type="hidden"]):not(:disabled),select:not(:disabled),textarea:not(:disabled)')?.focus({preventScroll:true});
  // showModal retains native background inertness. Tab boundaries wrap below.
  return()=>{dialog?.close();if(trigger?.isConnected)trigger.focus({preventScroll:true});};
 },[]);
 return <dialog className="aur-dialog" aria-labelledby={heading} ref={ref} onKeyDown={e=>keepDialogFocus(e,e.currentTarget)} onCancel={e=>{e.preventDefault();onClose();}}><div className="aur-dialog-head"><h2 id={heading}>{title}</h2><button className="aur-icon-btn" aria-label="Cerrar" onClick={onClose}><X size={20}/></button></div><div className="aur-dialog-body">{children}</div></dialog>;
}

export default function AuroraApp({initialPage="home"}:{initialPage?:"home"|"biometrics"}={}){
 const [user,setUser]=useState<User|null>(null),[authState,setAuthState]=useState<"loading"|"login"|"ready"|"blocked">("loading"),[ai,setAi]=useState(false);
 const [page,setPage]=useState<Page>(initialPage),[data,setData]=useState(emptyData),[loading,setLoading]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [importCv,setImportCv]=useState(false),[showBoard,setShowBoard]=useState(false);
 const [documentDetail,setDocumentDetail]=useState<Row|null>(null),[uploadVersion,setUploadVersion]=useState<Row|null>(null);
 const [templateCollection,setTemplateCollection]=useState("");
 const [globalQuery,setGlobalQuery]=useState("");
 const [q,setQ]=useState(""),[stage,setStage]=useState(""),[candidateFilter,setCandidateFilter]=useState("");
 const [editor,setEditor]=useState<{resource:Resource;row?:Row;initial?:Record<string,unknown>}|null>(null),[upload,setUpload]=useState(false);
 const [uploadStudy,setUploadStudy]=useState<Row|null>(null);
 const [chat,setChat]=useState<Chat[]>([]),[question,setQuestion]=useState(""),[answering,setAnswering]=useState(false);
 const [protocolCandidate,setProtocolCandidate]=useState<Row|null>(null),[protocolRevision,setProtocolRevision]=useState(0);
 const pwa=useAuroraPwa();
 const [workspace,setWorkspace]=useState<WorkspaceResponse|null>(null);
 const loadWorkspace=useCallback(async()=>{try{setWorkspace(await request<WorkspaceResponse>("/api/aurora/settings"));}catch(e){setError((e as Error).message);}},[]);
 const lastQuery=useRef({q:"",stage:""});
 const resourceVersions=useRef<Record<string,number>>({});
 const studyCandidate=useRef("");
 const pendingTimeEntry=useRef(false);
 const [calcYear,setCalcYear]=useState(2027),[calcRate,setCalcRate]=useState(""),[calcHours,setCalcHours]=useState(""),[calcResult,setCalcResult]=useState<ReturnType<typeof overtime>|null>(null);

 const loadResource=useCallback(async(resource:Resource|"documents",offset=0,query="",status="")=>{
  const version=(resourceVersions.current[resource]||0)+1;resourceVersions.current[resource]=version;
  const params=new URLSearchParams({offset:String(offset)});if(query)params.set("q",query);if(status)params.set("stage",status);
  if(resource==="evaluations"&&studyCandidate.current)params.set("candidate_id",studyCandidate.current);
  const b=await request<Bundle>(`/api/aurora/${resource}?${params}`);
  if(resourceVersions.current[resource]!==version)return;
  setData(old=>({...old,[resource]:{...b,items:offset?[...old[resource].items,...b.items.filter(item=>!old[resource].items.some(oldItem=>oldItem.id===item.id))]:b.items}}));
 },[]);
 const reload=useCallback(async()=>{
  setLoading(true);setError("");
  const results=await Promise.allSettled([...RESOURCES,"documents" as const].map(r=>loadResource(r)));
  const failed=results.find(r=>r.status==="rejected");
  if(failed?.status==="rejected")setError(failed.reason instanceof Error?failed.reason.message:"No se pudo cargar el espacio");
  setLoading(false);
 },[loadResource]);
 useEffect(()=>{let alive=true;fetch("/api/aurora/session",{credentials:"same-origin",cache:"no-store"}).then(async r=>{
  const body=await r.json();if(!alive)return;
  if(r.status===401){setAuthState("login");return;}
  if(!r.ok){setAuthState("blocked");setError(body.error||"No fue posible validar el acceso");return;}
  setUser(body.user);setAi(body.ai);setAuthState("ready");
 }).catch(()=>{if(alive){setAuthState("blocked");setError("No se pudo conectar con Aurora. Recarga e intenta nuevamente.");}});return()=>{alive=false;};},[]);
 useEffect(()=>{if(authState==="ready"){void reload();void loadWorkspace();if(parseLegalLink(location.search))setPage("library");}},[authState,reload,loadWorkspace]);
 useEffect(()=>{if(page==="chat"&&user)request<{items:Chat[]}>("/api/aurora/chat").then(r=>setChat(r.items)).catch(e=>setError(e.message));},[page,user]);
 useEffect(()=>{studyCandidate.current=candidateFilter;if(page==="evaluations"&&user)void loadResource("evaluations").catch(e=>setError(e.message));},[candidateFilter,page,user,loadResource]);

 const navigate=(next:Page)=>{if(next!==page&&!confirmAuroraNavigation())return;if(next==="biometrics"&&user?.individual)return;if(next==="settings"&&!["aurora","admin"].includes(user?.role||"")){setError("La configuración requiere permiso de administrador");return;}setTemplateCollection("");setProtocolCandidate(null);setPage(next);setQ("");setStage("");setCandidateFilter("");lastQuery.current={q:"",stage:""};if(next==="home")void reload();else if(RESOURCES.includes(next as Resource))void loadResource(next as Resource).catch(e=>setError(e.message));};
 const showMessage=(message:string)=>{setNotice(message);setError("");};
 const nameOf=(resource:Resource,id:unknown)=>{const r=data[resource].items.find(x=>x.id===id);return r?str(r.full_name||r.title||label(r.type)):id?"Registro relacionado":"Sin asignar";};
 const rowTitle=(r:Resource,row:CaptureRow)=>r==="evaluations"?`${label(row.type)} · ${nameOf("candidates",row.candidate_id)}`:r==="time_entries"?nameOf("people",row.person_id):str(row.full_name||row.title);
 const searchCurrent=async(e?:FormEvent)=>{e?.preventDefault();if(!RESOURCES.includes(page as Resource))return;setLoading(true);setError("");lastQuery.current={q,stage};try{await loadResource(page as Resource,0,q,stage);}catch(e){setError((e as Error).message);}finally{setLoading(false);}};
 const searchCandidates=async(e:FormEvent)=>{e.preventDefault();if(!confirmAuroraNavigation())return;const term=globalQuery.trim();setProtocolCandidate(null);setPage("candidates");setQ(term);setStage("");setCandidateFilter("");setLoading(true);setError("");lastQuery.current={q:term,stage:""};try{await loadResource("candidates",0,term,"");}catch(err){setError((err as Error).message);}finally{setLoading(false);}};
 const save=async(resource:Resource,values:Record<string,unknown>,row?:Row,requestId=crypto.randomUUID(),afterPersist?:()=>Promise<void>)=>{
  if(user?.role==="viewer")throw new Error("Tu cuenta permite consultar y descargar");
  const payload=schemas[resource].safeParse(values);if(!payload.success)throw new Error(payload.error.issues.map(i=>`${i.path.join(".")}: ${i.message}`).join(" · "));
  const saved=await saveAuroraRecord<Row>(resource,payload.data,requestId,row);
  let draftNotice="";try{await afterPersist?.();}catch{draftNotice=". El borrador privado no se pudo limpiar; al recuperarlo se comprobará el mismo registro.";}
  if(resource==="people"&&pendingTimeEntry.current&&!row)setData(old=>({...old,people:{...old.people,items:[saved.item,...old.people.items],total:old.people.total+1}}));
  if(resource==="candidates"&&protocolCandidate?.id===saved.item.id)setProtocolCandidate(saved.item);
  setEditor(null);setProtocolRevision(v=>v+1);showMessage((saved.recovered?"Guardado confirmado después de comprobar el servidor":row?"Cambios guardados":"Registro guardado")+draftNotice);await loadResource(resource,0,lastQuery.current.q,lastQuery.current.stage).catch(e=>setError(e.message));
  if(resource==="cases"&&!row){setProtocolCandidate(null);setPage("cases");}
  if(resource==="people"&&pendingTimeEntry.current&&!row){pendingTimeEntry.current=false;setEditor({resource:"time_entries",initial:{person_id:saved.item.id}});setNotice("Persona guardada. Ahora registra su jornada.");}
 };
 const newCase=()=>user?.role==="viewer"?setError("Tu cuenta permite consultar y descargar"):setEditor({resource:"cases",initial:{category:"incidencia"}});
 const newTime=()=>{if(!data.people.items.length){pendingTimeEntry.current=true;showMessage("Primero agrega a la persona. Después registramos su jornada.");setEditor({resource:"people"});}else setEditor({resource:"time_entries"});};
 const exportRows=(resource:Resource)=>{
  try {
  const rows=resource==="evaluations"&&candidateFilter?data[resource].items.filter(r=>r.candidate_id===candidateFilter):data[resource].items;
  const cols=fields[resource];const csv="\ufeff"+[cols.map(f=>csvCell(f.label)).join(","),...rows.map(r=>cols.map(f=>csvCell(f.type==="socioeconomic"?socioeconomicLines(r[f.key]).join("\n"):f.relation?nameOf(f.relation,r[f.key]):r[f.key])).join(","))].join("\r\n");
  const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download=`AURORA_${resource}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);showMessage(`Se exportaron ${rows.length} registros cargados`);
  } catch (error) { setError((error as Error).message); }
 };
 const sendQuestion=async(e?:FormEvent,text?:string)=>{e?.preventDefault();const ask=(text??question).trim();if(ask.length<3||answering)return;setAnswering(true);setError("");try{const r=await request<{item:Chat}>("/api/aurora/chat",{method:"POST",body:JSON.stringify({question:ask})});setChat(old=>[...old,r.item]);setQuestion("");}catch(e){setError((e as Error).message);}finally{setAnswering(false);}};
 const openDocument=async(id:string)=>{try{const r=await request<{url:string}>("/api/aurora/documents?id="+id);const a=document.createElement("a");a.href=r.url;a.rel="noopener noreferrer";a.click();}catch(e){setError((e as Error).message);}};
 const openAttention=async(kind:string,id:string)=>{
  if(kind==="agenda"||!id){navigate("operations");return;}
  if(!confirmAuroraNavigation())return;
  try{if(kind==="document"){const result=await request<{item:Row}>("/api/aurora/documents?id="+id+"&metadata=1");setPage("documents");setDocumentDetail(result.item);return;}
   const resource=({candidate:"candidates",case:"cases",evaluation:"evaluations"} as const)[kind as "candidate"|"case"|"evaluation"];
   if(resource){const result=await request<{item:Row}>(`/api/aurora/${resource}?id=${id}`);setPage(resource);setEditor({resource,row:result.item});}
  }catch(e){setError((e as Error).message);}
 };
 const installApp=pwa.install;
 const logout=async()=>{if(!confirmAuroraNavigation())return;try{await request("/api/aurora/auth",{method:"DELETE"});setUser(null);setData(emptyData());setWorkspace(null);setChat([]);setPage("home");setEditor(null);setUpload(false);setProtocolCandidate(null);setError("");setNotice("");setAuthState("login");}catch(e){setError((e as Error).message);}};

 const enterAurora=async()=>{const body=await request<{user:User;ai:boolean}>("/api/aurora/session");setUser(body.user);setAi(body.ai);setError("");setAuthState("ready");};
 if(authState!=="ready")return <div className="aurora aur-login-layout">
  <header className="aur-top"><Brand/><span className="aur-entry-header-note">Tu espacio de Recursos Humanos</span><AuroraInstallButton pwa={pwa}/></header>
  <main className="aur-auth">
   <section className="aur-entry-story" aria-labelledby="aur-entry-title">
    <AuroraNatureVideo kind="hummingbird"/>
    <div className="aur-entry-shade" aria-hidden="true"/>
    <div className="aur-entry-copy">
    <div className="aur-eyebrow">PERSONAS · TIEMPO · RESPALDO</div>
    <h1 id="aur-entry-title">El talento<br/><span>toma vuelo.</span></h1>
    <p className="aur-entry-description">La decisión toma forma.<br/> Del primer contacto al último acuerdo.</p>
    <div className="aur-entry-topics" aria-label="Tu espacio de Recursos Humanos">
     <div><Search size={22}/><span>Talento<small>Hay puestos por cubrir.<br/>Y talento por descubrir.</small></span></div>
     <div><Clock size={22}/><span>Tiempo<small>Que el tiempo cuente.<br/>Sin perder la cuenta.</small></span></div>
     <div><FolderOpen size={22}/><span>Respaldo<small>Menos papeles sueltos.<br/>Más asuntos en regla.</small></span></div>
    </div>
    </div>
   </section>
   <section className="aur-entry-access" aria-labelledby="aur-access-title">
    <div className="aur-eyebrow">BIENVENIDO A AURORA</div><h2 id="aur-access-title">Dale entrada<br/> a un mejor día.</h2>
    <p className="aur-entry-access-intro">Ingresa a tu espacio de Recursos Humanos.</p>
    {authState==="loading"?<p role="status">Validando tu sesión…</p>:<>{error&&<div className="aur-banner error" role="alert">{error}</div>}<AuroraLogin onSuccess={enterAurora}/>{authState==="blocked"&&<button className="aur-outline" onClick={()=>location.reload()}><RefreshCw size={16}/>Reintentar conexión</button>}</>}
    <p className="aur-entry-device-note">Tu oficina cambia de pantalla. Tú sigues al mando.<br/><span>Instala Aurora una vez; las mejoras llegan al abrirla con conexión.</span></p>
   </section>
  </main><AuroraInstallGuide pwa={pwa}/>
 </div>;

 const exportCalculation=async(format:"pdf"|"docx")=>{try{const response=await fetch("/api/aurora/labor/export",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({values:{year:calcYear,rate:Number(calcRate),hours:Number(calcHours)},format})});if(!response.ok)throw new Error((await response.json()).error||"No se pudo exportar");const url=URL.createObjectURL(await response.blob()),a=document.createElement("a");a.href=url;a.download=`AURORA_tiempo_extraordinario.${format}`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){setError((e as Error).message);}};
 const current=RESOURCES.includes(page as Resource)?page as Resource:null;
 const rows=current?data[current].items.filter(r=>current!=="evaluations"||!candidateFilter||r.candidate_id===candidateFilter):[];
 return <div className="aurora" data-no-actualizar={importCv||loading||answering||editor||upload||protocolCandidate||question||calcRate||calcHours||["settings","biometrics","templates"].includes(page)?"":undefined}><header className="aur-top"><Brand/><button className="aur-header-home" aria-label="Ir a Inicio" onClick={()=>navigate("home")}><Home size={23}/></button><form className="aur-global-search" onSubmit={searchCandidates}><Search size={21}/><input aria-label="Buscar candidatos desde cualquier sección" placeholder="¿A quién estás buscando?" value={globalQuery} onChange={e=>setGlobalQuery(e.target.value)} maxLength={200}/><button aria-label="Buscar candidatos" disabled={loading}><ArrowUpRight size={18}/></button></form><div className="aur-top-spacer"/><button className="aur-outline aur-quick-case" onClick={newCase}><CircleAlert size={16}/>Nuevo caso</button><a className="aur-outline" href="https://aria.jjcrm27.com/dashboard/domenica">ARIA27 · Doménica<ArrowUpRight size={14}/></a><AuroraInstallButton pwa={pwa}/><div className="aur-account"><span className="aur-user-name">{user?.name}</span><span className="aur-avatar">{user?.name.slice(0,2).toUpperCase()}</span></div><select aria-label="Secciones" className="aur-mobile-select" value={page} onChange={e=>navigate(e.target.value as Page)}>{navigation.filter(n=>!(user?.individual&&n.id==="biometrics")&&!(n.id==="settings"&&!["aurora","admin"].includes(user?.role||""))).map(n=><option key={n.id} value={n.id}>{n.label}</option>)}</select></header>
 <div className="aur-layout"><aside className="aur-side"><button className={"aur-pinned-home "+(page==="home"?"active":"")} onClick={()=>navigate("home")} aria-current={page==="home"?"page":undefined}><Home size={21}/>Inicio</button><div className="aur-side-label">TU BIBLIOTECA DE RH</div><nav className="aur-nav" aria-label="Navegación principal">{navigation.filter(n=>n.id!=="home"&&!(user?.individual&&n.id==="biometrics")&&!(n.id==="settings"&&!["aurora","admin"].includes(user?.role||""))).map(n=><button key={n.id} className={page===n.id?"active":""} onClick={()=>navigate(n.id)} aria-current={page===n.id?"page":undefined}><span className={"aur-nav-art nav-"+n.id}><n.icon size={19}/></span><span>{n.label}</span></button>)}</nav><div className="aur-side-footer"><button className="aur-outline" onClick={logout}><LogOut size={16}/>Cerrar sesión</button></div></aside>
 <main className={"aur-main"+(page==="home"?" aur-home-main":"")}><div className="aur-content">{user?.role==="viewer"&&<p className="aur-footnote">Acceso de consulta: puedes revisar y descargar. La captura requiere permiso de Editor.</p>}{error&&<div className="aur-banner error" role="alert">{error}<button aria-label="Cerrar aviso" onClick={()=>setError("")}><X size={18}/></button></div>}{notice&&<div className="aur-banner success" role="status">{notice}<button aria-label="Cerrar mensaje" onClick={()=>setNotice("")}><X size={18}/></button></div>}
 {page==="home"&&<AuroraHome name={user?.name.split(" ")[0]||"Aurora"} date={dateLabel(new Date().toISOString())} loading={loading} totals={{candidates:data.candidates.total,vacancies:data.vacancies.total,people:data.people.total,cases:data.cases.total}} onNavigate={navigate} onNewVacancy={()=>setEditor({resource:"vacancies"})} onNewPerson={()=>setEditor({resource:"people"})} onNewCase={newCase} onNewTime={newTime} onReload={reload} attention={<AuroraAttention compact onOpen={openAttention} revision={protocolRevision}/>} health={<AuroraHealth/>}/>}
 {page==="operations"&&<AuroraOperations readOnly={user?.role==="viewer"} candidates={data.candidates.items} onOpen={openAttention} onChanged={reload}/>}
 {current&&!protocolCandidate&&<><div className="aur-page-head"><div><div className="aur-eyebrow">TU ESPACIO · AURORA RH</div><h1>{titles[current]}</h1><p>{descriptions[current]}</p></div><div className="aur-actions">{current==="candidates"&&user?.role!=="viewer"&&<button className="aur-secondary" onClick={()=>setImportCv(true)}>Cargar CV y leer datos</button>}{current==="candidates"&&<a className="aur-outline" href="/aurora-rh/practica" target="_blank" rel="noopener noreferrer">Practicar con datos ficticios</a>}<button className="aur-secondary" onClick={()=>exportRows(current)} disabled={!rows.length}><Download size={16}/>Exportar</button><button className="aur-primary blue" disabled={user?.role==="viewer"} onClick={()=>setEditor({resource:current,initial:current==="evaluations"&&candidateFilter?{candidate_id:candidateFilter}:undefined})}><Plus size={17}/>Nuevo {singular[current]}</button></div></div>
 {["candidates","vacancies","people","cases"].includes(current)&&<form className="aur-toolbar" onSubmit={searchCurrent}><div className="aur-search"><Search size={19}/><input aria-label="Buscar registros" placeholder={current==="candidates"?"Nombre, puesto, habilidades o ciudad…":"Buscar por nombre o asunto…"} value={q} onChange={e=>setQ(e.target.value)}/><button disabled={loading}>Buscar</button></div>{current==="candidates"&&<select className="aur-select" aria-label="Etapa del candidato" value={stage} onChange={e=>{const s=e.target.value;setStage(s);lastQuery.current={q,stage:s};void loadResource("candidates",0,q,s).catch(x=>setError(x.message));}}><option value="">Todas las etapas</option>{fields.candidates.find(f=>f.key==="stage")?.options?.map(s=><option key={s} value={s}>{label(s)}</option>)}</select>}</form>}
 {current==="evaluations"&&<><div className="aur-toolbar"><select className="aur-select" aria-label="Filtrar estudios por candidato" value={candidateFilter} onChange={e=>setCandidateFilter(e.target.value)}><option value="">Todos los candidatos cargados</option>{data.candidates.items.map(c=><option key={c.id} value={c.id}>{str(c.full_name)}</option>)}</select></div><p className="aur-form-note">Socioeconómico, psicométricos, referencias y buró laboral. Registra la autorización y el resultado aportado por el responsable. Las consultas externas requieren un proveedor configurado.</p></>}
 {loading?<div className="aur-loading" role="status">Cargando registros…</div>:rows.length?<><div className="aur-table-wrap"><table className="aur-table"><thead><tr><th>{current==="time_entries"?"Persona":"Registro"}</th><th>{current==="candidates"?"Perfil / vacante":current==="time_entries"?"Jornada":"Contexto"}</th><th>Estado</th><th>Actualizado</th><th><span className="sr-only">Abrir</span></th></tr></thead><tbody>{rows.map(row=><tr key={row.id}><td><button className="aur-record" onClick={()=>setEditor({resource:current,row})}>{rowTitle(current,row)}</button><small>{current==="candidates"||current==="people"?str(row.email||row.phone):current==="evaluations"?str(row.responsible):current==="time_entries"?dateLabel(row.work_date):str(row.department||row.responsible)}</small></td><td>{current==="candidates"?<>{str(row.desired_role)||"Puesto por definir"}<small>{nameOf("vacancies",row.vacancy_id)}</small></>:current==="time_entries"?`${str(row.start_time)} — ${str(row.end_time)||"Sin salida"}`:current==="people"?str(row.position):current==="evaluations"?str(row.instrument||row.provider)||"Por programar":current==="vacancies"?str(row.location)||"Sin ubicación":label(row.category)}</td><td><Badge value={row.stage||row.status}/></td><td>{dateLabel(row.updated_at)}</td><td><button className="aur-icon-btn" aria-label={"Abrir "+rowTitle(current,row)} onClick={()=>setEditor({resource:current,row})}><ArrowUpRight size={17}/></button></td></tr>)}</tbody></table></div><div className="aur-list-footer"><span>{rows.length} registros cargados · {data[current].total} encontrados</span>{data[current].next!==null&&<button className="aur-secondary" onClick={()=>loadResource(current,data[current].next!,lastQuery.current.q,lastQuery.current.stage).catch(e=>setError(e.message))}>Cargar más</button>}</div></>:<Empty title={q||stage?"Sin coincidencias":"Tu espacio está listo"} text={q||stage?"Prueba otro término o una etapa diferente.":`Agrega el primer registro de ${titles[current].toLowerCase()} para comenzar.`} action={()=>setEditor({resource:current})} button={"Agregar "+singular[current]}/>}
 {current==="candidates"&&<><button className="aur-secondary" aria-expanded={showBoard} onClick={()=>setShowBoard(v=>!v)}>{showBoard?"Ocultar tablero":"Ver tablero por etapa y vacante"}</button>{showBoard&&<AuroraCandidateBoard candidates={rows} vacancies={data.vacancies.items} documents={data.documents.items} total={data.candidates.total} readOnly={user?.role==="viewer"} onSaved={async()=>{await loadResource("candidates",0,lastQuery.current.q,lastQuery.current.stage);setProtocolRevision(v=>v+1);}} onOpen={r=>setEditor({resource:"candidates",row:r as Row})}/>}</>}
 {current==="candidates"&&<div className="aur-callout"><h3>Tu cartera de talento</h3><p>La búsqueda consulta los candidatos registrados por nombre, puesto, ubicación, experiencia y habilidades. En Búsqueda externa puedes localizar perfiles profesionales públicos y documentar su incorporación al proceso.</p></div>}
 {current==="time_entries"&&<button className="aur-secondary" onClick={()=>navigate("biometrics")}><ScanFace size={18}/>Biométricos y checador de ARIA</button>}{current==="time_entries"&&<p className="aur-footnote">Registro administrativo de jornada. Las correcciones requieren motivo y conservan el registro anterior. Aún no se conecta a un reloj físico ni certifica cumplimiento del registro electrónico por sí solo.</p>}</>}
 {protocolCandidate&&<AuroraProtocol key={protocolCandidate.id+":"+protocolRevision} candidateId={protocolCandidate.id} settings={workspace?.settings||DEFAULT_WORKSPACE} onBack={()=>setProtocolCandidate(null)} onEdit={()=>setEditor({resource:"candidates",row:protocolCandidate})} onStudy={row=>setEditor({resource:"evaluations",row:row as Row|undefined,initial:{candidate_id:protocolCandidate.id}})} onUpload={study=>{setUploadStudy(study as Row||null);setUpload(true);}} onDocument={openDocument} onSettings={()=>navigate("settings")}/>}
 {page==="documents"&&<><div className="aur-page-head"><div><div className="aur-eyebrow">RESPALDO DOCUMENTAL</div><h1>Todo, en su expediente.</h1><p>CV, autorizaciones, informes y documentos del equipo.</p></div><button className="aur-primary blue" disabled={user?.role==="viewer"} onClick={()=>{setUploadVersion(null);setUpload(true);}}><Plus size={18}/>Subir documento</button></div>{documentDetail&&<AuroraDocumentVersions key={documentDetail.id+documentDetail.updated_at} document={documentDetail} readOnly={user?.role==="viewer"} onOpen={openDocument} onNewVersion={r=>{setUploadVersion(r as Row);setUpload(true);}} onSaved={async()=>{await loadResource("documents");const updated=await request<{item:Row}>("/api/aurora/documents?id="+documentDetail.id+"&metadata=1");setDocumentDetail(updated.item);setProtocolRevision(v=>v+1);}}/>}{data.documents.items.length?data.documents.items.map(d=><div className="aur-doc-row" key={d.id}><FileText size={27}/><div><h3>{str(d.name)}</h3><small>{d.candidate_id?nameOf("candidates",d.candidate_id):d.person_id?nameOf("people",d.person_id):d.evaluation_id?"Informe de evaluación":"Biblioteca de documentos"} · {dateLabel(d.created_at)} · {Math.ceil(Number(d.size_bytes)/1024)} KB</small></div><button className="aur-secondary" onClick={()=>openDocument(d.id)}>Descargar</button><button className="aur-outline" onClick={()=>setDocumentDetail(d)}>Versiones y vencimiento</button></div>):<Empty title="Cada documento, en su lugar" text="Sube un archivo y vincúlalo a una persona, candidato o evaluación." action={()=>setUpload(true)} button="Subir documento"/>}{data.documents.next!==null&&<button className="aur-secondary" onClick={()=>loadResource("documents",data.documents.next!).catch(e=>setError(e.message))}>Cargar más</button>}<p className="aur-footnote">Archivos privados. PDF, JPG, PNG, TXT y DOCX, hasta 4 MB por archivo.</p></>}
 {(page==="library"||page==="updates")&&<AuroraKnowledge mode={page} onTemplates={()=>navigate("templates")}/>}
 {page==="calculator"&&<><div className="aur-page-head"><div><div className="aur-eyebrow">TIEMPO EXTRAORDINARIO</div><h1>Cada hora, explicada.</h1><p>Desglose por tramos y año de aplicación.</p></div></div><div className="aur-calc"><form className="aur-panel" onSubmit={e=>{e.preventDefault();try{setCalcResult(overtime(calcYear,Number(calcRate),Number(calcHours)));setError("");}catch(x){setError((x as Error).message);}}}><h3>Datos del cálculo</h3><label className="aur-field">Año<select value={calcYear} onChange={e=>{setCalcYear(Number(e.target.value));setCalcResult(null);}}>{[2027,2028,2029,2030].map(y=><option key={y}>{y}</option>)}</select></label><label className="aur-field">Salario ordinario por hora · MXN<input type="number" min="0.01" step="0.01" required value={calcRate} onChange={e=>{setCalcRate(e.target.value);setCalcResult(null);}}/></label><label className="aur-field">Horas extraordinarias de la semana<input type="number" min="0" max="168" step="0.25" required value={calcHours} onChange={e=>{setCalcHours(e.target.value);setCalcResult(null);}}/></label><button className="aur-primary blue">Calcular</button></form><div className="aur-panel"><h3>Resultado</h3>{calcResult?<><div className="aur-eyebrow">IMPORTE ANTES DE IMPUESTOS</div><div className="aur-total">{money(calcResult.total)}</div><p>{calcResult.double} h × {money(Number(calcRate))} × 2</p><p>{calcResult.triple} h × {money(Number(calcRate))} × 3</p><div className="aur-actions"><button className="aur-outline" onClick={()=>void exportCalculation("pdf")}>Descargar PDF</button><button className="aur-outline" onClick={()=>void exportCalculation("docx")}>Descargar Word</button><button className="aur-secondary" disabled={user?.role==="viewer"} onClick={()=>setEditor({resource:"cases",initial:{title:"Revisión de tiempo extraordinario",category:"seguimiento",status:"en_revision",facts:overtimeDocument({year:calcYear,rate:Number(calcRate),hours:Number(calcHours),reference:""}).body}})}>Guardar revisión como caso</button></div>{calcResult.exceeded&&<div className="aur-banner">El excedente supera las cuatro horas del artículo 68. Se conservan todas las horas para revisión.</div>}</>:<p className="aur-muted">Captura los datos para ver el desglose.</p>}<p className="aur-footnote">Marco general. No evalúa distribución diaria, jornada nocturna/mixta, impuestos ni regímenes especiales. El resultado no autoriza exceder los límites.</p><a href={SOURCES[1].url} target="_blank" rel="noopener noreferrer" className="aur-outline">Consultar fundamento</a></div></div></>}
 {page==="chat"&&<div className="aur-chat"><div className="aur-page-head"><div><div className="aur-eyebrow">CONVERSA CON AURORA</div><h1>Una buena pregunta.<br/>Otro punto de vista.</h1><p>Consulta orientación y fundamentos para tu trabajo de RH.</p></div></div><div className="aur-chips">{["¿Qué cambia en la jornada de 2027?","Ayúdame a definir los requisitos de una vacante","¿Cuándo corresponden veinte días por año?"].map(s=><button disabled={answering||!ai} key={s} onClick={()=>sendQuestion(undefined,s)}>{s}</button>)}</div><p className="aur-footnote">Aurora recibe lo que escribes, tu conversación y la biblioteca curada. No consulta expedientes ni realiza estudios de candidatos automáticamente.</p>{!ai&&<div className="aur-banner">La conexión de IA requiere configuración.</div>}<div className="aur-chat-log" aria-live="polite">{chat.map(c=><div key={c.id}><div className="aur-message question"><small>TÚ</small>{c.question}</div><div className="aur-message"><small>AURORA</small>{c.answer}{c.sources.map(s=><a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a>)}</div></div>)}{answering&&<div className="aur-message" role="status">Aurora está preparando la respuesta…</div>}</div><form className="aur-chat-form" onSubmit={sendQuestion}><textarea aria-label="Pregunta a Aurora" value={question} onChange={e=>setQuestion(e.target.value)} placeholder="¿Qué necesitas resolver?" required minLength={3} maxLength={2000}/><button className="aur-primary blue" disabled={answering||!ai}>Consultar</button></form></div>}
 {page==="templates"&&<AuroraTemplates key={templateCollection} initialCollection={templateCollection} settings={workspace?.settings||DEFAULT_WORKSPACE} people={data.people.items} onDocumentsChanged={()=>{void loadResource("documents").catch(e=>setError(e.message));}} onSettings={()=>navigate("settings")}/>}
 {page==="biometrics"&&<AuroraBiometrics settings={workspace?.settings||DEFAULT_WORKSPACE} onTemplates={()=>{setTemplateCollection("biometricos");setPage("templates");}} onTime={newTime} onSettings={()=>navigate("settings")}/>}
 {page==="settings"&&<AuroraSettings value={workspace} onSaved={setWorkspace} onReload={loadWorkspace} onTemplates={()=>navigate("templates")} onInstall={installApp} onLogout={logout}/>}
 {page==="settings"&&["aurora","admin"].includes(user?.role||"")&&<><AuroraAccounts/><AuroraConnections/></>}
 {page==="sourcing"&&<AuroraSourcing readOnly={user?.role==="viewer"} onCandidate={()=>{void loadResource("candidates").catch(e=>setError(e.message));}}/>}
 </div></main></div>
 <nav className="aur-mobile-nav" aria-label="Navegación móvil">{navigation.filter(n=>["home","candidates"].includes(n.id)).map(n=><button key={n.id} className={page===n.id?"active":""} onClick={()=>navigate(n.id)}><n.icon size={22}/>{n.label}</button>)}<button className="aur-mobile-case" onClick={newCase}><CircleAlert size={22}/>Nuevo caso</button><button className={page==="chat"?"active":""} onClick={()=>navigate("chat")}><MessageCircle size={22}/>Aurora</button></nav>
 {editor&&<RecordEditor key={editor.resource+":"+(editor.row?.id||"new")} readOnly={user?.role==="viewer"} resource={editor.resource} row={editor.row} initial={editor.initial} data={data} workspace={workspace?.settings||DEFAULT_WORKSPACE} titleOf={rowTitle} onClose={()=>{pendingTimeEntry.current=false;setEditor(null);}} onSave={save} onStudies={id=>{setEditor(null);setProtocolCandidate(null);setPage("evaluations");setCandidateFilter(id);}} onProtocol={r=>{setEditor(null);setProtocolCandidate(r);setPage("candidates");}} onPerson={r=>setEditor({resource:"people",initial:{full_name:r.full_name,email:r.email,phone:r.phone,position:r.desired_role}})}/>}
 {upload&&<DocumentUpload data={data} candidate={protocolCandidate||undefined} study={uploadStudy||undefined} previous={uploadVersion||undefined} onClose={()=>{setUpload(false);setUploadStudy(null);setUploadVersion(null);}} onDone={async()=>{setUpload(false);setUploadStudy(null);setUploadVersion(null);setDocumentDetail(null);setProtocolRevision(v=>v+1);await loadResource("documents");showMessage("Documento guardado en el expediente");}}/>}
 {importCv&&<AuroraCvImport onClose={()=>setImportCv(false)} onDone={async()=>{await Promise.all([loadResource("candidates"),loadResource("documents")]);showMessage("Candidato y CV guardados en su expediente");}}/>}
 <AuroraInstallGuide pwa={pwa}/>
 </div>;
}

function Brand(){return <a className="aur-brand" href="/aurora-rh" aria-label="AURORA RH · Ingenio con alas"><Image unoptimized src="/aurora-rh/colibri.png" width={49} height={43} alt=""/><span className="aur-brand-copy">AURORA <small>RH</small><em>INGENIO CON ALAS</em></span></a>;}
function Empty({title,text,action,button}:{title:string;text:string;action:()=>void;button:string}){return <div className="aur-empty"><FolderOpen size={35} style={{margin:"auto"}}/><h3>{title}</h3><p>{text}</p><button className="aur-primary" onClick={action}>{button}</button></div>;}

function RecordEditor({readOnly,resource,row,initial,data,workspace,titleOf,onClose,onSave,onStudies,onPerson,onProtocol}:{readOnly:boolean;resource:Resource;row?:Row;initial?:Record<string,unknown>;data:Record<Resource|"documents",Bundle>;workspace:WorkspaceSettings;titleOf:(r:Resource,row:CaptureRow)=>string;onClose:()=>void;onSave:(r:Resource,v:Record<string,unknown>,row?:Row,requestId?:string,afterPersist?:()=>Promise<void>)=>Promise<void>;onStudies:(id:string)=>void;onPerson:(r:Row)=>void;onProtocol:(r:Row)=>void}){
 const [values,setValues]=useState<Record<string,unknown>>(()=>initialCaptureValues(resource,{...initial,...row},workspace));
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[history,setHistory]=useState<Row[]|null>(null);
 const draft=useAuroraDraft(resource,row,values,setValues,readOnly);
 const errorId=useId();
 const close=()=>{if(!busy&&draft.canClose())onClose();};
 const submit=async(e:FormEvent)=>{e.preventDefault();setBusy(true);setError("");try{await onSave(resource,values,row,draft.requestId,draft.clear);}catch(x){setError((x as Error).message);}finally{setBusy(false);}};
 const seeHistory=async()=>{if(!row)return;try{const r=await request<{items:Row[]}>("/api/aurora/history?id="+row.id);setHistory(r.items);}catch(e){setError((e as Error).message);}};
 const quickCase=resource==="cases"&&!row;

 const requiredFields=fields[resource].filter(f=>f.required);
 const otherFields=fields[resource].filter(f=>!f.required);
 return <Modal title={row?titleOf(resource,row):"Nuevo "+singular[resource]} onClose={close}>{row&&<div className="aur-detail-tools"><button type="button" className="aur-outline" onClick={seeHistory}><History size={16}/>Historial</button>{resource==="candidates"&&<><button type="button" className="aur-primary blue" onClick={()=>{if(draft.canClose())onProtocol(row);}}>Protocolo y expediente</button><button type="button" className="aur-secondary" onClick={()=>{if(draft.canClose())onStudies(row.id);}}>Ver estudios</button><button type="button" className="aur-outline" onClick={()=>{if(draft.canClose())onPerson(row);}}>Preparar alta de personal</button></>}</div>}{resource==="evaluations"&&<p className="aur-form-note">Documenta la autorización antes de registrar el estudio. Marca «Completado» únicamente al contar con el resultado, su fuente y fecha de aplicación.</p>}{error&&<div id={errorId} className="aur-banner error" role="alert">{error}</div>}{draft.recovery&&<div className="aur-banner" role="status">Hay un borrador privado de {new Date(draft.recovery.saved_at).toLocaleString("es-MX")}. <button className="aur-secondary" onClick={draft.recover}>Recuperar captura</button><button className="aur-outline" onClick={draft.discard}>Descartar borrador</button></div>}{draft.message&&<p role="status">{draft.message}{!draft.ready&&<button type="button" className="aur-outline" onClick={draft.retry}>Reintentar borrador</button>}</p>}{resource==="candidates"&&<AuroraDuplicates email={str(values.email)} phone={str(values.phone)} exclude={row?.id}/>}{quickCase&&<p className="aur-case-intro">Describe lo que pasó y guarda. Después puedes completar el seguimiento.</p>}<form onSubmit={submit} aria-describedby={error?errorId:undefined}><fieldset disabled={readOnly||busy} style={{border:0,padding:0}}><AuroraCaptureFields resource={resource} values={values} onChange={(key,value)=>setValues(v=>({...v,[key]:value}))} data={data} workspace={workspace} titleOf={titleOf} selectedFields={quickCase?requiredFields:fields[resource]} editing={!!row}/>{quickCase&&<details className="aur-case-more"><summary>Agregar persona, responsable o fecha (opcional)</summary><AuroraCaptureFields resource={resource} values={values} onChange={(key,value)=>setValues(v=>({...v,[key]:value}))} data={data} workspace={workspace} titleOf={titleOf} selectedFields={otherFields} editing={!!row} autoFocus={false}/></details>}<div className="aur-form-footer"><button type="button" className="aur-outline" onClick={close} disabled={busy}>Cancelar</button><button className="aur-primary blue" disabled={busy||!!draft.recovery||(!readOnly&&!draft.ready)}>{busy?"Guardando…":quickCase?"Guardar caso":"Guardar"}</button></div></fieldset></form>{history&&<div className="aur-history"><h3>Historial del registro</h3>{history.length?history.map(h=><div key={h.id}><p>{h.action==="INSERT"?"Alta":"Actualización"} · {dateLabel(h.created_at)}<br/>{str(h.actor)}</p>{!!h.previous_time_entry&&<pre>{JSON.stringify(h.previous_time_entry,null,2)}</pre>}</div>):<p>No hay movimientos registrados.</p>}</div>}</Modal>;
}

function DocumentUpload({data,candidate,study,previous,onClose,onDone}:{candidate?:Row;study?:Row;previous?:Row;data:Record<Resource|"documents",Bundle>;onClose:()=>void;onDone:()=>Promise<void>}){
 const previousTarget=previous?.evaluation_id?"evaluation_id":previous?.candidate_id?"candidate_id":previous?.person_id?"person_id":"";
 const [target,setTarget]=useState(previous?previousTarget:study?"evaluation_id":candidate?"candidate_id":""),[record,setRecord]=useState(previous?str(previous[previousTarget]):study?.id||candidate?.id||""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [requestId]=useState(()=>crypto.randomUUID()),[dirty,setDirty]=useState(false),[locked,setLocked]=useState(false);
 const capture=useRef<FormData|null>(null),canClose=useUnsavedGuard(dirty);
 const close=()=>{if(!busy&&canClose())onClose();};
 const source=target==="candidate_id"?"candidates":target==="person_id"?"people":"evaluations";
 const selectedContext=source==="candidates"?candidate:source==="evaluations"?study:undefined;
 const records=selectedContext&&!data[source].items.some(r=>r.id===selectedContext.id)?[selectedContext,...data[source].items]:data[source].items;
 const submit=async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();setBusy(true);setError("");if(!capture.current){const form=new FormData(e.currentTarget);form.delete("target");form.delete("record");if(target)form.set(target,record);if(previous)form.set("supersedes_id",previous.id);capture.current=form;setLocked(true);}try{await request("/api/aurora/documents",{method:"POST",headers:{"X-Aurora-Request-Id":requestId},body:capture.current});setDirty(false);await onDone();}catch(e){setError((e as Error).message+". Reintenta con la misma captura para comprobar si alcanzó a guardarse.");}finally{setBusy(false);}};
 return <Modal title={previous?"Incorporar nueva versión":"Guardar un documento"} onClose={close}>{error&&<div className="aur-banner error" role="alert">{error}</div>}<form onSubmit={submit} onChange={()=>setDirty(true)}><fieldset disabled={busy||locked} style={{border:0,padding:0}}><div className="aur-form-grid"><label className="aur-field wide">Archivo · hasta 4 MB<input type="file" name="file" required accept=".pdf,.png,.jpg,.jpeg,.txt,.docx"/><small>El original se conserva privado; la descarga requiere acceso al espacio.</small></label><label className="aur-field">Vincular a<select name="target" value={target} disabled={!!previous} onChange={e=>{setTarget(e.target.value);setRecord("");}}><option value="">Biblioteca general</option><option value="candidate_id">Candidato</option><option value="person_id">Persona</option><option value="evaluation_id">Evaluación</option></select></label>{target&&<label className="aur-field">Expediente<select name="record" value={record} required disabled={!!previous} onChange={e=>setRecord(e.target.value)}><option value="">Seleccionar</option>{record&&!records.some(r=>r.id===record)&&<option value={record}>Expediente vinculado</option>}{records.map(r=><option value={r.id} key={r.id}>{str(r.full_name||r.title)||`${label(r.type)} · ${dateLabel(r.created_at)}`}</option>)}</select></label>}<label className="aur-field">Tipo de documento<input name="category" defaultValue={str(previous?.category)||(study?"Informe de estudio":"")} placeholder="CV, autorización, informe, contrato…" maxLength={100}/></label><label className="aur-field">Vencimiento · opcional<input type="date" name="expires_on"/></label></div></fieldset>{previous&&<p>Se conserva el original anterior y su vínculo al expediente.</p>}<div className="aur-form-footer"><button type="button" className="aur-outline" disabled={busy} onClick={close}>Cerrar</button><button className="aur-primary blue" disabled={busy}>{busy?"Guardando…":locked?"Comprobar y reintentar":"Subir y guardar"}</button></div></form></Modal>;
}
