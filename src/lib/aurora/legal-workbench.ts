import { z } from "zod";

export const workbenchQuery = z.object({
 mode:z.enum(["bootstrap","overview","coverage","versions","compare","pages","quality","reviews"]).default("bootstrap"),
 id:z.uuid().optional(),other:z.uuid().optional(),offset:z.coerce.number().int().min(0).max(100000).default(0),
 page:z.coerce.number().int().min(1).max(10000).optional(),block:z.coerce.number().int().min(0).max(10000).default(0),
 source_filter:z.enum(["all","attention","overdue","extraction","quality","retry"]).default("all"),
}).strict().superRefine((v,c)=>{
 if(["versions","compare","pages","quality"].includes(v.mode)&&!v.id)c.addIssue({code:"custom",message:"Falta el documento"});
 if(v.mode==="compare"&&(!v.other||v.other===v.id))c.addIssue({code:"custom",message:"Elige dos versiones distintas"});
});
export const favoriteInput=z.object({document_id:z.uuid(),favorite:z.boolean()}).strict();
export const reviewInput=z.object({document_id:z.uuid(),assigned_account_id:z.uuid().nullable().default(null),
 responsible:z.string().trim().max(200).default(""),status:z.enum(["pendiente","en_revision","listo_para_dictamen"]),
 notes:z.string().trim().max(4000).default(""),updated_at:z.string().datetime({offset:true}).nullable().default(null),
}).strict().superRefine((v,c)=>{if(v.status!=="pendiente"&&!v.responsible)c.addIssue({code:"custom",message:"Indica un responsable"});});
export const bundleInput=z.object({ids:z.array(z.uuid()).min(1).max(10).refine(v=>new Set(v).size===v.length,"No repitas documentos")}).strict();
export const COMPARE_BLOCK=60000;
export const PDF_LIMIT=52*1024*1024;
export const BUNDLE_LIMIT=100*1024*1024;
/** Navigation hints only; the page text remains the literal extraction. */
export function documentHeadings(text:string){return text.split(/\r?\n/).map(x=>x.trim()).filter(x=>x.length>=5&&x.length<=110&&(/^(cap[ií]tulo|secci[oó]n|apartado|[IVX]+[.) ]|\d+(?:\.\d+)*[.) ])/i.test(x)||x===x.toLocaleUpperCase("es")&&/[A-ZÁÉÍÓÚÑ]{4}/.test(x))).slice(0,8);}
export type DiffPart={kind:"same"|"removed"|"added";text:string};
const lines=(s:string)=>s.match(/[^\n]*\n|[^\n]+$/g)||[];
/** Exact line diff, with a bounded LCS and explicit block pagination in the API. */
export function literalDiff(before:string,after:string):DiffPart[]{
 const a=lines(before),b=lines(after),out:DiffPart[]=[];
 const emit=(kind:DiffPart["kind"],text:string)=>{if(!text)return;const previous=out.at(-1);if(previous?.kind===kind)previous.text+=text;else out.push({kind,text});};
 let first=0;while(first<a.length&&first<b.length&&a[first]===b[first]){emit("same",a[first]);first++;}
 let ae=a.length,be=b.length;while(ae>first&&be>first&&a[ae-1]===b[be-1]){ae--;be--;}
 const left=a.slice(first,ae),right=b.slice(first,be);
 if(left.length*right.length<=90000){
  const matrix=Array.from({length:left.length+1},()=>new Uint16Array(right.length+1));
  for(let i=left.length-1;i>=0;i--)for(let j=right.length-1;j>=0;j--)matrix[i][j]=left[i]===right[j]?matrix[i+1][j+1]+1:Math.max(matrix[i+1][j],matrix[i][j+1]);
  let i=0,j=0;while(i<left.length||j<right.length){
   if(i<left.length&&j<right.length&&left[i]===right[j]){emit("same",left[i]);i++;j++;}
   else if(i<left.length&&(j===right.length||matrix[i+1][j]>=matrix[i][j+1]))emit("removed",left[i++]);else emit("added",right[j++]);
  }
 }else{
  // Linear bounded fallback: keep unique anchors in their original order.
  const index=new Map<string,number>();for(let j=0;j<right.length;j++)index.set(right[j],index.has(right[j])?-1:j);
  let from=0;for(const line of left){const j=index.get(line);if(j!==undefined&&j>=from){emit("added",right.slice(from,j).join(""));emit("same",line);from=j+1;}else emit("removed",line);}
  emit("added",right.slice(from).join(""));
 }
 emit("same",a.slice(ae).join(""));return out;
}
export function highlightedParts(text:string,query="",marked=false):{text:string;hit:boolean}[]{
 if(marked&&text.includes("⟦")){
  const split=text.split(/(⟦[\s\S]*?⟧)/g);return split.filter(Boolean).map(v=>({text:v.startsWith("⟦")&&v.endsWith("⟧")?v.slice(1,-1):v,hit:v.startsWith("⟦")&&v.endsWith("⟧")}));
 }
 const words=[...new Set(query.match(/[\p{L}\p{N}-]{2,}/gu)||[])].slice(0,15).sort((a,b)=>b.length-a.length);
 if(!words.length)return [{text,hit:false}];
 const escaped=words.map(w=>w.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"));
 const regex=new RegExp("("+escaped.join("|")+")","giu");
 return text.split(regex).filter(Boolean).map(v=>({text:v,hit:words.some(w=>v.toLocaleLowerCase("es")===w.toLocaleLowerCase("es"))}));
}
export function legalLink(mode:"document"|"article",id:string,page?:number){
 const params=new URLSearchParams({legal:mode,id});if(page)params.set("page",String(page));return "/aurora-rh?"+params;
}
export function parseLegalLink(search:string){
 const p=new URLSearchParams(search),mode=p.get("legal"),id=z.uuid().safeParse(p.get("id"));
 if((mode!=="document"&&mode!=="article")||!id.success)return null;
 const page=z.coerce.number().int().min(1).max(10000).safeParse(p.get("page")||1);
 return {mode,id:id.data,page:page.success?page.data:1} as {mode:"document"|"article";id:string;page:number};
}
export function safeArchiveName(title:string,id:string,extension:string){return title.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/gi,"_").slice(0,80)+"_"+id.slice(0,8)+"."+extension;}
export async function boundedBytes(response:Response,maxBytes:number){
 if(!response.ok)throw new Error("No se pudo recuperar el archivo ("+response.status+")");
 const length=Number(response.headers.get("Content-Length")||0);if(length>maxBytes)throw new Error("El archivo supera el límite de esta operación");
 if(!response.body)throw new Error("La descarga no contiene datos");
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>maxBytes){await reader.cancel();throw new Error("El archivo supera el límite de esta operación");}chunks.push(part.value);}}finally{reader.releaseLock();}
 const result=new Uint8Array(size);let offset=0;for(const c of chunks){result.set(c,offset);offset+=c.length;}return result;
}
export async function verifyBytes(bytes:Uint8Array,expected:string){
 const hash=await crypto.subtle.digest("SHA-256",bytes as Uint8Array<ArrayBuffer>);
 const actual=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("");
 if(actual!==expected)throw new Error("El archivo descargado no coincide con su huella archivada");
}
