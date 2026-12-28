"use client";
import {useEffect,useRef,useState} from "react";
import type {PDFDocumentProxy,RenderTask} from "pdfjs-dist";
import {boundedBytes,PDF_LIMIT,verifyBytes} from "@/lib/aurora/legal-workbench";

type Props={url?:string;blob?:Blob;expectedHash?:string;title:string;initialPage?:number;onClose?:()=>void};
/** Canvas and plain text only: PDF scripts, links, attachments and XFA are not activated. */
export default function AuroraPdfViewer({url,blob,expectedHash,title,initialPage=1,onClose}:Props){
 const [pdf,setPdf]=useState<PDFDocumentProxy|null>(null),[page,setPage]=useState(initialPage),[error,setError]=useState(""),[loading,setLoading]=useState(true),[text,setText]=useState(""),[width,setWidth]=useState(700);
 const canvas=useRef<HTMLCanvasElement>(null),container=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const element=container.current;if(!element)return;const measure=()=>setWidth(Math.max(240,Math.min(1000,element.clientWidth-12)));
  measure();const observer=new ResizeObserver(measure);observer.observe(element);return()=>observer.disconnect();
 },[]);
 useEffect(()=>{
  const controller=new AbortController();let task:ReturnType<typeof import("pdfjs-dist")["getDocument"]>|undefined;
  setPdf(null);setLoading(true);setError("");setText("");
  void(async()=>{try{
   if(!url&&!blob)throw new Error("No se indicó un PDF");
   if(blob&&blob.size>PDF_LIMIT)throw new Error("El visor admite PDF de hasta 52 MB");
   const bytes=blob?new Uint8Array(await blob.arrayBuffer()):await boundedBytes(await fetch(url!,{signal:controller.signal,credentials:"same-origin",cache:"no-store"}),PDF_LIMIT);
   if(controller.signal.aborted)return;
   if(new TextDecoder("ascii").decode(bytes.subarray(0,5))!=="%PDF-")throw new Error("El original no es un PDF compatible. Puedes descargarlo desde su ficha.");
   if(expectedHash)await verifyBytes(bytes,expectedHash);
   const pdfjs=await import("pdfjs-dist");if(controller.signal.aborted)return;
   const base=new URL("/aurora-rh/document-tools/",window.location.origin).href;
   pdfjs.GlobalWorkerOptions.workerSrc=base+"pdf.worker.min.mjs";
   task=pdfjs.getDocument({data:bytes,cMapUrl:base+"cmaps/",cMapPacked:true,standardFontDataUrl:base+"standard_fonts/",wasmUrl:base+"wasm/",enableXfa:false,maxImageSize:8_000_000});
   const document=await task.promise;if(controller.signal.aborted){await task.destroy();return;}
   setPage(Math.max(1,Math.min(initialPage,document.numPages)));setPdf(document);
  }catch(e){if(!controller.signal.aborted)setError((e as Error).message);}finally{if(!controller.signal.aborted)setLoading(false);}})();
  return()=>{controller.abort();void task?.destroy();};
 },[url,blob,expectedHash,initialPage]);
 useEffect(()=>{
  if(!pdf||!canvas.current)return;let stopped=false,render:RenderTask|undefined;setLoading(true);setError("");setText("");
  void(async()=>{try{
   const current=await pdf.getPage(page);if(stopped)return;
   const original=current.getViewport({scale:1}),scale=Math.min(width/original.width,2,Math.sqrt(4_000_000/(original.width*original.height)));
   const viewport=current.getViewport({scale}),element=canvas.current!;element.width=Math.ceil(viewport.width);element.height=Math.ceil(viewport.height);
   render=current.render({canvas:element,viewport});await render.promise;
   const words=await current.getTextContent();if(!stopped)setText(words.items.map(item=>"str"in item?item.str+(item.hasEOL?"\n":" "):"").join("").slice(0,50000));
   current.cleanup();
  }catch(e){if(!stopped&&(e as Error).name!=="RenderingCancelledException")setError("No se pudo representar esta página. Descarga el original para consultarla.");}finally{if(!stopped)setLoading(false);}})();
  return()=>{stopped=true;render?.cancel();};
 },[pdf,page,width]);
 return <section className="aur-panel" aria-label={"Visor PDF: "+title} data-no-actualizar="">
  <div className="aur-actions"><h3 style={{margin:0,flex:1}}>{title}</h3>{onClose&&<button className="aur-outline" onClick={onClose}>Cerrar visor</button>}</div>
  {pdf&&<div className="aur-actions" style={{marginBlock:12,flexWrap:"wrap"}}><button className="aur-outline" disabled={page<=1} onClick={()=>setPage(n=>n-1)}>Página anterior</button><label className="aur-field" style={{maxWidth:150}}>Página<input aria-label="Página del PDF" type="number" min={1} max={pdf.numPages} value={page} onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=1&&n<=pdf.numPages)setPage(n);}}/></label><span>de {pdf.numPages}</span><button className="aur-outline" disabled={page>=pdf.numPages} onClick={()=>setPage(n=>n+1)}>Página siguiente</button></div>}
  {loading&&<p role="status">Preparando página…</p>}{error&&<p role="alert" className="aur-banner error">{error}</p>}
  <div ref={container} style={{width:"100%",overflowX:"auto",minHeight:80}}>{pdf&&<canvas ref={canvas} role="img" aria-label={"Página "+page+" de "+pdf.numPages} style={{display:"block",maxWidth:"100%",height:"auto",background:"white",marginInline:"auto"}}/>}</div>
  {pdf&&<details><summary>Texto accesible de esta página</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",fontFamily:"inherit"}}>{text||"Esta página puede ser una imagen sin texto digital. Consulta la extracción OCR en la ficha cuando esté disponible."}</pre></details>}
 </section>;
}
