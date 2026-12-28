"use client";
import AuroraPdfViewer from "./AuroraPdfViewer";
import {useUnsavedGuard} from "./useAuroraDraft";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Download, FilePenLine, FileText, Plus, Save, Search } from "lucide-react";
import { auroraRequest } from "@/lib/aurora/client";
import { TEMPLATE_BASES } from "@/lib/aurora/template-bases";
import { OFFICIAL_FORMS } from "@/lib/aurora/official-forms";
import { combineTemplates, isCatalogTemplate, type OfficialTemplate } from "@/lib/aurora/legal-catalog";
import { jurisdictions, type Jurisdiction } from "@/lib/aurora/jurisdictions";
import { missingTemplateFields, renderTemplate, templateCategories, templateFields, workspaceVariables, type TemplateRecord, type TemplateValues, type WorkspaceSettings } from "@/lib/aurora/workspace";

type Person = { id: string; [key: string]: unknown };
const valuesOf = (item: TemplateRecord): TemplateValues => ({ name: item.name, jurisdiction: item.jurisdiction || "MX", category: item.category, body: item.body, notes: item.notes, source_url: item.source_url, review_status: item.review_status, reviewed_by: item.reviewed_by, reviewed_on: item.reviewed_on, active: item.active, base_key: item.base_key });
const blank: TemplateValues = { name: "", jurisdiction: "MX", category: "personalizado", body: "", notes: "", source_url: "", review_status: "borrador", reviewed_by: "", reviewed_on: null, active: true, base_key: "" };
const fieldNames: Record<string, string> = { "empresa.nombre": "Empresa o razón social", "empresa.rfc": "RFC de la empresa", "empresa.domicilio": "Domicilio de la empresa", "empresa.ciudad": "Ciudad", "empresa.estado": "Estado", "empresa.representante": "Representante", "rh.nombre": "Responsable de RH", "rh.correo": "Correo de RH", "rh.telefono": "Teléfono de RH", "persona.nombre": "Nombre de la persona", "persona.puesto": "Puesto", "persona.area": "Área", "persona.ingreso": "Fecha de ingreso", "persona.correo": "Correo de la persona", "persona.telefono": "Teléfono de la persona" };
const fieldName = (key: string) => fieldNames[key] || key.replace(/[_.]/g, " ").replace(/^./, c => c.toUpperCase());

export default function AuroraTemplates({ settings, people, onDocumentsChanged, onSettings, initialCollection = "" }: { initialCollection?:string; settings: WorkspaceSettings; people: Person[]; onDocumentsChanged: () => void; onSettings: () => void }) {
  const [items, setItems] = useState<TemplateRecord[]>([]), [next, setNext] = useState<number | null>(null);
  const [included, setIncluded] = useState<TemplateRecord[]>(TEMPLATE_BASES);
  const [archivedOfficial, setArchivedOfficial] = useState<OfficialTemplate[]>([]);
  const [catalogError, setCatalogError] = useState("");
  const [jurisdiction, setJurisdiction] = useState("");
  const [collection,setCollection]=useState(initialCollection);
  const [q, setQ] = useState(""), [category, setCategory] = useState("");
  const [error, setError] = useState(""), [loading, setLoading] = useState(false);
  const [view, setView] = useState<{ mode: "edit" | "use"; item?: TemplateRecord } | null>(null);
  const load = async (offset = 0) => {
    setLoading(true); setError("");
    try { const result = await auroraRequest<{ items: TemplateRecord[]; next: number | null; included?: TemplateRecord[]; official?: OfficialTemplate[]; catalog_error?: string }>("/api/aurora/templates?offset=" + offset); setItems(old => offset ? [...old, ...result.items.filter(item => !old.some(i => i.id === item.id))] : result.items); setNext(result.next); if (!offset) { setIncluded(result.included || TEMPLATE_BASES); setArchivedOfficial(result.official || []); setCatalogError(result.catalog_error || ""); } }
    catch (err) { setError((err as Error).message); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const save = async (values: TemplateValues, original?: TemplateRecord) => {
    const existing = original && !isCatalogTemplate(original.id);
    const response = await auroraRequest<{ item: TemplateRecord }>("/api/aurora/templates" + (existing ? "/" + original!.id : ""), { method: existing ? "PATCH" : "POST", body: JSON.stringify(existing ? { values, updated_at: original!.updated_at } : values) });
    setItems(old => [response.item, ...old.filter(i => i.id !== response.item.id)]); setView(null);
  };
  if (view?.mode === "edit") return <TemplateEditor key={view.item?.id || "new"} item={view.item} onBack={() => setView(null)} onSave={save} />;
  if (view?.mode === "use" && view.item) return <TemplateUse key={view.item.id} item={view.item} settings={settings} people={people} onBack={() => setView(null)} onDocumentsChanged={onDocumentsChanged} onSettings={onSettings} />;
  const catalog = combineTemplates(items, included);
  const filtered = catalog.filter(item => (!collection || (collection==="biometricos"?/biom[eé]tric|huella|arco/i.test(item.name):collection==="contratos"?/contrato|convenio|salari/i.test(item.name):item.category===collection)) && (!jurisdiction || item.jurisdiction === jurisdiction || item.jurisdiction === "MX") && (!category || item.category === category) && (item.name + " " + item.notes).toLocaleLowerCase("es").includes(q.toLocaleLowerCase("es")));
  const official = OFFICIAL_FORMS.filter(item => !collection && (!category || item.category === category) && (item.name + " " + item.agency + " " + item.note).toLocaleLowerCase("es").includes(q.toLocaleLowerCase("es")));
  return <>
    <div className="aur-page-head"><div><div className="aur-eyebrow">MACHOTES Y FORMATOS</div><h1>Dale forma al acuerdo.</h1><p>Encuentra, completa y descarga contratos y formatos de personal en PDF y Word.</p></div><button className="aur-primary blue" onClick={() => setView({ mode: "edit" })}><Plus size={17} />Crear formato</button></div>
    {error && <div className="aur-banner error" role="alert">{error}<button onClick={() => load()}>Reintentar</button></div>}
    {catalogError && <div className="aur-banner" role="status">{catalogError}</div>}
    <div className="aur-format-collections">{[["","Todos los machotes","green"],["contratos","Contratos y convenios","mint"],["contratacion","Reclutamiento e ingreso","coral"],["personal","Personal y vacaciones","gold"],["separacion","Renuncia y separación","rose"],["biometricos","Biométricos y privacidad","violet"]].map(([id,title,tone])=><button className={"aur-collection tone-"+tone+(collection===id?" selected":"")} key={id} aria-pressed={collection===id} onClick={()=>{setCollection(id);setCategory("");setQ("");}}><FileText size={25}/><strong>{title}</strong></button>)}</div>
    <div className="aur-toolbar"><label className="aur-search"><Search size={18} /><input aria-label="Buscar formato" placeholder="Renuncia, contrato, vacaciones…" value={q} onChange={e => {setQ(e.target.value);setCollection("");}} /></label><select className="aur-select" aria-label="Tipo de formato" value={category} onChange={e => setCategory(e.target.value)}><option value="">Todos los tipos</option>{Object.entries(templateCategories).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select><select className="aur-select" aria-label="Estado de aplicación" value={jurisdiction} onChange={e=>setJurisdiction(e.target.value)}><option value="">Todos los estados</option>{Object.entries(jurisdictions).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></div>
    <p className="aur-formats-note"><strong>{included.length} machotes incluidos</strong> · {filtered.length} en esta vista · PDF y Word. Borradores adaptables; revisa su alcance antes de firmar.</p>
    <div className="aur-templates-grid aur-machotes-grid">{filtered.map(item => <article className="aur-template-card" key={item.id}><div className="aur-template-kind"><FileText size={20} /><span>{templateCategories[item.category]}</span><span className="aur-status">{!item.active ? "Archivado" : item.review_status === "revisado" ? "Revisado por tu equipo" : "Borrador"}</span></div><h2>{item.name}</h2><small>{jurisdictions[item.jurisdiction || "MX"]}</small><details className="aur-template-scope"><summary>Alcance y condiciones de uso</summary><p>{item.notes}</p>{item.source_url&&<a href={item.source_url} target="_blank" rel="noopener noreferrer">Fuente de referencia ↗</a>}</details><div className="aur-actions"><button className="aur-primary" disabled={!item.active} onClick={() => setView({ mode: "use", item })}>Usar machote</button><button className="aur-outline" onClick={() => setView({ mode: "edit", item })}><FilePenLine size={15} />{isCatalogTemplate(item.id) ? "Personalizar" : "Editar"}</button></div></article>)}</div>
    {!!archivedOfficial.length && <><h2 className="aur-knowledge-title">Originales oficiales archivados</h2><p className="aur-footnote">Copias con huella SHA-256. No revisadas por abogado; consulta las notas de cada versión.</p><div className="aur-templates-grid">{archivedOfficial.filter(item => !collection && (!category || item.category === category) && (item.name + " " + item.notes).toLocaleLowerCase("es").includes(q.toLocaleLowerCase("es"))).map(item => <article className="aur-template-card" key={item.id}><h2>{item.name}</h2><p>{item.notes}</p><small>Descarga de fuente: {item.fetched_at.slice(0, 10)}</small><details><summary>Huella del original</summary><p>{item.content_hash}</p></details><div className="aur-actions"><a className="aur-primary" href={"/api/aurora/legal/download?kind=template&id=" + item.id}>Descargar original</a><a className="aur-outline" href={item.source_url} target="_blank" rel="noopener noreferrer">Fuente oficial ↗</a></div></article>)}</div></>}
    {!!official.length && <><h2 className="aur-knowledge-title">Formatos y trámites de la autoridad</h2><p className="aur-footnote">Fuentes revisadas el 20 de diciembre de 2026. Conservan el formato original; no se convierten a Word si la autoridad no lo ofrece.</p><div className="aur-templates-grid">{official.map(item=><article className="aur-template-card" key={item.name}><small>{item.agency} · FUENTE OFICIAL · MÉXICO</small><h2>{item.name}</h2><p>{item.note}</p><div className="aur-actions">{item.pdf&&<a className="aur-primary" href={item.pdf} target="_blank" rel="noopener noreferrer">{item.agency==="STPS"?"Guía PDF ↗":"PDF oficial ↗"}</a>}<a className="aur-outline" href={item.source} target="_blank" rel="noopener noreferrer">Trámite y requisitos ↗</a></div></article>)}</div></>}
    {!filtered.length && !official.length && <div className="aur-empty"><p>No hay formatos con esa búsqueda.</p><button className="aur-secondary" onClick={() => { setQ(""); setCategory(""); setCollection(""); setJurisdiction(""); }}>Ver todos</button></div>}
    {next !== null && <button className="aur-secondary" disabled={loading} onClick={() => load(next)}>Cargar más formatos</button>}
  </>;
}

function TemplateEditor({ item, onBack, onSave }: { item?: TemplateRecord; onBack: () => void; onSave: (values: TemplateValues, original?: TemplateRecord) => Promise<void> }) {
  const [values, setValues] = useState<TemplateValues>(item ? valuesOf(item) : { ...blank });
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const canClose=useUnsavedGuard(JSON.stringify(values)!==JSON.stringify(item?valuesOf(item):blank));
  const back=()=>{if(!busy&&canClose())onBack();};
  const set = (key: keyof TemplateValues, value: string | boolean | null) => setValues(old => ({ ...old, [key]: value, ...(["body", "name", "notes", "source_url", "jurisdiction"].includes(key) ? { review_status: "borrador" as const, reviewed_by: "", reviewed_on: null } : {}) }));
  const submit = async (event: FormEvent) => { event.preventDefault(); setBusy(true); setError(""); try { await onSave(values, item); } catch (err) { setError((err as Error).message); } finally { setBusy(false); } };
  return <><button className="aur-outline" onClick={back} disabled={busy}><ArrowLeft size={15} />Volver a formatos</button><div className="aur-page-head aur-format-title"><h1>{item ? "Editar formato" : "Crear formato"}</h1></div>{error && <div className="aur-banner error" role="alert">{error}</div>}<form onSubmit={submit} className="aur-panel">
    <div className="aur-form-grid"><label className="aur-field">Nombre del formato<input value={values.name} onChange={e => set("name", e.target.value)} required maxLength={200} /></label><label className="aur-field">Tipo<select value={values.category} onChange={e => set("category", e.target.value)}>{Object.entries(templateCategories).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
      <label className="aur-field">Estado o alcance<select value={values.jurisdiction} onChange={e=>set("jurisdiction",e.target.value as Jurisdiction)}>{Object.entries(jurisdictions).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select><small>Define el ámbito; no modifica las cláusulas automáticamente.</small></label><label className="aur-field wide">Contenido de la plantilla<textarea className="aur-template-editor" value={values.body} onChange={e => set("body", e.target.value)} required maxLength={40000} rows={16} /><small>Escribe un campo entre dobles llaves, por ejemplo {"{{empresa.nombre}}"} o {"{{fecha_efectiva}}"}. Al completar el formato aparecerá una casilla para cada campo.</small></label>
      <div className="aur-field wide"><span>Agregar un campo al final</span><div className="aur-variable-chips">{["empresa.nombre", "empresa.representante", "persona.nombre", "persona.puesto", "persona.ingreso", "fecha"].map(key => <button key={key} type="button" onClick={() => set("body", values.body + " {{" + key + "}}")}>{fieldName(key)}</button>)}</div></div>
      <label className="aur-field wide">Indicaciones y alcance<textarea value={values.notes} onChange={e => set("notes", e.target.value)} maxLength={3000} rows={3} /></label><label className="aur-field wide">Fuente o referencia (opcional)<input type="url" placeholder="https://" value={values.source_url} onChange={e => set("source_url", e.target.value)} /></label>
      <label className="aur-field">Estado de revisión<select value={values.review_status} onChange={e => set("review_status", e.target.value)}><option value="borrador">Borrador</option><option value="revisado">Revisado por mi equipo</option></select></label><label className="aur-field">Disponibilidad<select value={String(values.active)} onChange={e => set("active", e.target.value === "true")}><option value="true">Disponible para usar</option><option value="false">Archivado</option></select></label>
      {values.review_status === "revisado" && <><label className="aur-field">Nombre de quien revisó<input value={values.reviewed_by} onChange={e => set("reviewed_by", e.target.value)} required /></label><label className="aur-field">Fecha de revisión<input type="date" value={values.reviewed_on || ""} onChange={e => set("reviewed_on", e.target.value)} required /></label></>}
    </div><div className="aur-form-footer"><button type="button" className="aur-outline" disabled={busy} onClick={back}>Cancelar</button><button className="aur-primary blue" disabled={busy}><Save size={16} />{busy ? "Guardando…" : "Guardar plantilla"}</button></div>
  </form></>;
}

function TemplateUse({ item, settings, people, onBack, onDocumentsChanged, onSettings }: { item: TemplateRecord; settings: WorkspaceSettings; people: Person[]; onBack: () => void; onDocumentsChanged: () => void; onSettings: () => void }) {
  const [values, setValues] = useState<Record<string, string>>(() => workspaceVariables(settings));
  const [personId, setPersonId] = useState("");
  const [initialCapture]=useState(()=>JSON.stringify(workspaceVariables(settings)));
  const canClose=useUnsavedGuard(JSON.stringify(values)!==initialCapture);
  const back=()=>{if(canClose())onBack();};
  const [preview,setPreview]=useState<Blob|null>(null);
  const [message, setMessage] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const fields = templateFields(item.body), missing = missingTemplateFields(item.body, values), body = renderTemplate(item.body, values);
  const draft = item.review_status !== "revisado" || missing.length > 0;
  const fileName = item.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "_").slice(0,90) || "Formato_Aurora";
  const generate = async (format: "pdf" | "docx") => {
    const response = await fetch("/api/aurora/templates/export", {method:"POST",credentials:"same-origin",cache:"no-store",headers:{"content-type":"application/json"},body:JSON.stringify({id:item.id,updated_at:item.updated_at,values,format})});
    if(!response.ok) throw new Error((await response.json()).error || "No se pudo generar el documento");
    return response.blob();
  };
  const download = async (format: "pdf" | "docx") => {setBusy(true);setError("");try{const blob=await generate(format);const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=fileName+"."+format;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setMessage("Documento descargado en "+(format==="pdf"?"PDF":"Word editable")+".");}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
  const previewPdf=async()=>{setBusy(true);setError("");try{setPreview(await generate("pdf"));}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
  const saveDocument = async () => {
    setBusy(true); setError(""); setMessage("");
    try {
      const form = new FormData(); form.set("file", new File([await generate("pdf")], fileName + ".pdf", { type: "application/pdf" }));
      form.set("category", ("Formato: " + item.name).slice(0,100)); if (personId) form.set("person_id", personId);
      await auroraRequest("/api/aurora/documents", { method: "POST", body: form }); onDocumentsChanged(); setMessage(personId ? "Documento guardado y vinculado a la persona." : "Documento guardado en Documentos.");
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  return <><button className="aur-outline" onClick={back}><ArrowLeft size={15} />Volver a formatos</button><div className="aur-page-head aur-format-title"><div><h1>{item.name}</h1><p>Completa los campos, revisa el documento y descárgalo.</p></div></div>
    <p className="aur-form-note">{item.notes} {item.source_url && <a href={item.source_url} target="_blank" rel="noopener noreferrer">Consultar referencia ↗</a>}</p>
    {message && <div className="aur-banner success" role="status">{message}</div>}{error && <div className="aur-banner error" role="alert">{error}</div>}
    <div className="aur-format-workbench"><section className="aur-panel"><h2>1. Completar datos</h2><label className="aur-field">Tomar datos de una persona<select value={personId} onChange={e => { const id = e.target.value; setPreview(null);setPersonId(id); setValues(old => ({ ...old, ...workspaceVariables(settings, people.find(p => p.id === id)) })); }}><option value="">Capturar manualmente</option>{people.map(person => <option key={person.id} value={person.id}>{String(person.full_name)}</option>)}</select></label><button className="aur-outline" onClick={onSettings}>Configurar datos de empresa</button><div className="aur-format-inputs">{fields.map(key => <label className="aur-field" key={key}>{fieldName(key)}<textarea rows={2} maxLength={5000} value={values[key] || ""} onChange={e => {setPreview(null);setValues(old => ({ ...old, [key]: e.target.value }));}} placeholder="Completa este dato" /></label>)}</div></section>
      <section className="aur-panel aur-format-preview"><h2>2. Revisar documento</h2><p className="aur-formats-note">{missing.length ? `Faltan ${missing.length} campos por completar.` : "Todos los campos están completos."} {draft ? "Se exportará como borrador." : "Plantilla revisada por tu equipo."}</p><pre>{body}</pre>{preview&&<AuroraPdfViewer blob={preview} title={item.name} onClose={()=>setPreview(null)}/>}<div className="aur-actions"><button className="aur-outline" disabled={busy} onClick={previewPdf}>Vista previa PDF paginada</button><button className="aur-primary blue" disabled={busy} onClick={()=>download("pdf")}><Download size={16} />Descargar PDF</button><button className="aur-secondary" disabled={busy} onClick={()=>download("docx")}><Download size={16} />Descargar Word</button><button className="aur-secondary" disabled={busy} onClick={saveDocument}><Save size={16} />{busy ? "Guardando…" : "Guardar en Documentos"}</button></div><p className="aur-footnote">Las descargas conservan el ámbito y la revisión. En Documentos se guarda una copia PDF privada.</p></section>
    </div></>;
}
