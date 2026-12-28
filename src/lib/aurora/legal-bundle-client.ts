import {zipSync,strToU8} from "fflate";
import {auroraRequest} from "./client";
import {boundedBytes,verifyBytes,BUNDLE_LIMIT,PDF_LIMIT} from "./legal-workbench";
export type BundleManifest={items:{id:string;title:string;source_url:string;fetched_at:string;content_hash:string;review_status:string;filename:string;download_url:string}[];max_total_bytes:number;max_file_bytes:number};
/** No partial package: a missing, oversized or changed original aborts the entire export. */
export async function downloadLegalBundle(ids:string[],progress:(message:string)=>void,signal:AbortSignal){
 const manifest=await auroraRequest<BundleManifest>("/api/aurora/legal/bundle",{method:"POST",body:JSON.stringify({ids}),signal});
 const files:Record<string,Uint8Array>={};let size=0;
 for(const [index,item] of manifest.items.entries()){
  if(signal.aborted)throw new Error("Descarga cancelada");progress(`Comprobando original ${index+1} de ${manifest.items.length}: ${item.title}`);
  if(!/^\/api\/aurora\/legal\/download\?kind=document&id=[a-f0-9-]{36}$/.test(item.download_url))throw new Error("Referencia de descarga inválida");
  if(!/^[a-z0-9_]+\.(pdf|html|docx)$/i.test(item.filename))throw new Error("Nombre de archivo inválido");
  const bytes=await boundedBytes(await fetch(item.download_url,{credentials:"same-origin",cache:"no-store",signal}),Math.min(PDF_LIMIT,manifest.max_file_bytes,BUNDLE_LIMIT-size,manifest.max_total_bytes-size));
  await verifyBytes(bytes,item.content_hash);size+=bytes.length;files[`originales/${String(index+1).padStart(2,"0")}_${item.filename}`]=bytes;
 }
 if(signal.aborted)throw new Error("Descarga cancelada");
 files["INDICE.json"]=strToU8(JSON.stringify({exported_at:new Date().toISOString(),files:manifest.items.map((item,index)=>({id:item.id,title:item.title,source_url:item.source_url,fetched_at:item.fetched_at,content_hash:item.content_hash,review_status:item.review_status,filename:`originales/${String(index+1).padStart(2,"0")}_${item.filename}`}))},null,2));
 files["LEEME.txt"]=strToU8("AURORA RH · Originales archivados\nTodas las huellas SHA-256 se comprobaron antes de generar este ZIP.\nLos documentos conservan su estado de revisión. La copia no acredita vigencia jurídica.\nLos HTML se conservan como originales; Aurora no los ejecuta dentro del visor.\n");
 progress("Preparando ZIP…");const archive=zipSync(files,{level:0});
 const url=URL.createObjectURL(new Blob([archive as Uint8Array<ArrayBuffer>],{type:"application/zip"})),a=document.createElement("a");
 a.href=url;a.download="AURORA_biblioteca_"+new Date().toISOString().slice(0,10)+".zip";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 return {documents:manifest.items.length,bytes:size};
}
