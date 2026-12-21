import {NextRequest} from "next/server";
import {z} from "zod";
import {requireAurora,json} from "@/lib/aurora/server";
import {AURORA_SESSION_COOKIE,takeAuroraLoginAttempt,verifyAuroraPassword} from "@/lib/aurora/access";
import {getClientIdentifier} from "@/lib/rate-limit";
import {PASSKEY_COOKIE,auroraRegistrationOptions,auroraRegister,passkeyCookie} from "@/lib/aurora/passkeys";
export const runtime="nodejs";export const dynamic="force-dynamic";
const payload=z.discriminatedUnion("step",[z.object({step:z.literal("options"),password:z.string().min(1).max(256)}).strict(),z.object({step:z.literal("verify"),id:z.uuid(),response:z.record(z.string(),z.unknown()),device_name:z.string().trim().min(1).max(80)}).strict()]);
export async function POST(req:NextRequest){
 const auth=await requireAurora(req);if(!auth.ok)return auth.res;
 try{
 const raw=await req.text();if(raw.length>20000)return json({error:"Solicitud demasiado grande"},413);const p=payload.safeParse(JSON.parse(raw));if(!p.success)return json({error:"Revisa los datos del dispositivo"},400);
 const origin=req.headers.get("origin")!;const session=req.cookies.get(AURORA_SESSION_COOKIE)!.value;
 if(p.data.step==="options"){
  if(!(await takeAuroraLoginAttempt(getClientIdentifier(req))))return json({error:"Demasiados intentos. Intenta más tarde."},429);
  if(!(await verifyAuroraPassword(p.data.password)))return json({error:"Confirma la contraseña de Aurora"},401);
  const result=await auroraRegistrationOptions(origin,session);const res=json(result);res.headers.set("Set-Cookie",passkeyCookie(result.id));return res;
 }
 await auroraRegister(origin,session,p.data.id,req.cookies.get(PASSKEY_COOKIE)?.value,p.data.response as never,p.data.device_name);
 const res=json({ok:true});res.headers.set("Set-Cookie",passkeyCookie(""));return res;
 }catch{return json({error:"No se pudo registrar el dispositivo. Vuelve a iniciar la verificación."},400);}
}
