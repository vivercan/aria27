import {NextRequest} from "next/server";
import {z} from "zod";
import {auroraOriginAllowed,json} from "@/lib/aurora/server";
import {auroraAccessConfigured,AURORA_SESSION_COOKIE,takeAuroraLoginAttempt,createAuroraSession,revokeAuroraSession,auroraSessionCookie} from "@/lib/aurora/access";
import {getClientIdentifier} from "@/lib/rate-limit";
import {PASSKEY_COOKIE,auroraAuthenticationOptions,auroraAuthenticate,passkeyCookie} from "@/lib/aurora/passkeys";
export const runtime="nodejs";export const dynamic="force-dynamic";
const payload=z.discriminatedUnion("step",[z.object({step:z.literal("options")}).strict(),z.object({step:z.literal("verify"),id:z.uuid(),response:z.object({id:z.string().min(1).max(2048)}).passthrough()}).strict()]);
export async function POST(req:NextRequest){
 const origin=req.headers.get("origin")||"";if(!auroraOriginAllowed(origin))return json({error:"Origen no autorizado"},403);if(!auroraAccessConfigured())return json({error:"Acceso no disponible"},503);
 try{
 if(!(await takeAuroraLoginAttempt(getClientIdentifier(req)))||!(await takeAuroraLoginAttempt("",true)))return json({error:"Demasiados intentos. Intenta más tarde."},429);
 const raw=await req.text();if(raw.length>20000)return json({error:"Solicitud demasiado grande"},413);const p=payload.safeParse(JSON.parse(raw));if(!p.success)return json({error:"Solicitud no válida"},400);
 if(p.data.step==="options"){const result=await auroraAuthenticationOptions(origin);const res=json(result);res.headers.set("Set-Cookie",passkeyCookie(result.id));return res;}
 await auroraAuthenticate(origin,p.data.id,req.cookies.get(PASSKEY_COOKIE)?.value,p.data.response as never);
 await revokeAuroraSession(req.cookies.get(AURORA_SESSION_COOKIE)?.value);const token=await createAuroraSession();const res=json({ok:true});res.headers.append("Set-Cookie",auroraSessionCookie(token));res.headers.append("Set-Cookie",passkeyCookie(""));return res;
 }catch{return json({error:"No se pudo verificar esta llave. Puedes entrar con tu contraseña."},401);}
}
