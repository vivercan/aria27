import { createHash } from "node:crypto";
import { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse, type RegistrationResponseJSON, type AuthenticationResponseJSON, type AuthenticatorTransport } from "@simplewebauthn/server";
import { isoBase64URL, isoUint8Array } from "@simplewebauthn/server/helpers";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import { auroraOriginAllowed } from "./server";
export const PASSKEY_COOKIE="__Host-aurora_passkey_challenge";
export const passkeyDigest=(value:string)=>createHash("sha256").update(value).digest("hex");
export const passkeyVersion=()=>passkeyDigest(process.env.AURORA_ACCESS_PASSWORD_HASH||"");
export function passkeyOrigin(origin:string){if(!auroraOriginAllowed(origin))throw new Error("Origen no autorizado");const url=new URL(origin);return {origin:url.origin,rpID:url.hostname};}
export function passkeyCookie(id:string){return `${PASSKEY_COOKIE}=${id}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${id?300:0}`;}
export function challengeMatches(id:string,browserId:string|undefined){return /^[0-9a-f-]{36}$/i.test(id)&&id===browserId;}
async function challenge(challenge:string,purpose:"register"|"authenticate",origin:string,session?:string){
 const db=getSupabaseAdmin();const {rpID}=passkeyOrigin(origin);
 const cleanup=await db.from("aurora_passkey_challenges").delete().lt("expires_at",new Date(Date.now()-3600000).toISOString());if(cleanup.error)throw new Error("No se pudo preparar el acceso");
 const {data,error}=await db.from("aurora_passkey_challenges").insert({challenge,purpose,origin,rp_id:rpID,credential_version:passkeyVersion(),session_hash:session?passkeyDigest(session):null}).select("id").single();
 if(error||!data)throw new Error("No se pudo preparar el acceso");return data.id as string;
}
async function consume(id:string,browserId:string|undefined,purpose:"register"|"authenticate",origin:string,session?:string){
 if(!challengeMatches(id,browserId))throw new Error("Vuelve a iniciar la verificación en este dispositivo.");
 const {rpID}=passkeyOrigin(origin);
 let query=getSupabaseAdmin().from("aurora_passkey_challenges").update({used_at:new Date().toISOString()}).eq("id",id).eq("purpose",purpose).eq("origin",origin).eq("rp_id",rpID).eq("credential_version",passkeyVersion()).is("used_at",null).gt("expires_at",new Date().toISOString());
 query=session?query.eq("session_hash",passkeyDigest(session)):query.is("session_hash",null);
 const {data,error}=await query.select("challenge").maybeSingle();if(error||!data)throw new Error("La verificación venció o ya fue utilizada. Intenta otra vez.");return data.challenge as string;
}
export async function auroraRegistrationOptions(origin:string,session:string){
 const {rpID}=passkeyOrigin(origin);
 const {data,error}=await getSupabaseAdmin().from("aurora_passkeys").select("credential_id,transports").eq("rp_id",rpID).eq("credential_version",passkeyVersion()).is("revoked_at",null);
 if(error)throw new Error("No se pudieron consultar tus llaves de acceso");
 const options=await generateRegistrationOptions({rpName:"Aurora RH",rpID,userName:"Aurora",userDisplayName:"Aurora",userID:isoUint8Array.fromUTF8String("aurora-workspace"),attestationType:"none",excludeCredentials:(data||[]).map(k=>({id:k.credential_id,transports:k.transports as AuthenticatorTransport[]})),authenticatorSelection:{residentKey:"required",userVerification:"required",authenticatorAttachment:"platform"}});
 return {options,id:await challenge(options.challenge,"register",origin,session)};
}
export async function auroraRegister(origin:string,session:string,id:string,browserId:string|undefined,response:RegistrationResponseJSON,deviceName:string){
 const expectedChallenge=await consume(id,browserId,"register",origin,session);const {rpID}=passkeyOrigin(origin);
 const v=await verifyRegistrationResponse({response,expectedChallenge,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:true});
 if(!v.verified||!v.registrationInfo)throw new Error("No se pudo verificar este dispositivo");
 const credential=v.registrationInfo.credential;
 const {error}=await getSupabaseAdmin().from("aurora_passkeys").insert({credential_id:credential.id,public_key:isoBase64URL.fromBuffer(credential.publicKey),counter:credential.counter,transports:credential.transports||[],rp_id:rpID,credential_version:passkeyVersion(),device_name:deviceName});
 if(error)throw new Error("No se pudo guardar la llave de acceso. Puede estar registrada.");
}
export async function auroraAuthenticationOptions(origin:string){const {rpID}=passkeyOrigin(origin);const options=await generateAuthenticationOptions({rpID,userVerification:"required",allowCredentials:[]});return {options,id:await challenge(options.challenge,"authenticate",origin)};}
export async function auroraAuthenticate(origin:string,id:string,browserId:string|undefined,response:AuthenticationResponseJSON){
 const expectedChallenge=await consume(id,browserId,"authenticate",origin);const {rpID}=passkeyOrigin(origin);const db=getSupabaseAdmin();
 const {data:key,error}=await db.from("aurora_passkeys").select("id,credential_id,public_key,counter,transports").eq("credential_id",response.id).eq("rp_id",rpID).eq("credential_version",passkeyVersion()).is("revoked_at",null).maybeSingle();
 if(error||!key)throw new Error("Esta llave no está activa en Aurora. Entra con tu contraseña.");
 const userHandle=response.response.userHandle;
 if(userHandle&&userHandle!==isoBase64URL.fromBuffer(isoUint8Array.fromUTF8String("aurora-workspace")))throw new Error("La llave no corresponde a esta cuenta");
 const v=await verifyAuthenticationResponse({response,expectedChallenge,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:true,credential:{id:key.credential_id,publicKey:isoBase64URL.toBuffer(key.public_key),counter:Number(key.counter),transports:key.transports as AuthenticatorTransport[]}});
 if(!v.verified)throw new Error("No se pudo verificar el acceso");
 const {data:updated,error:updateError}=await db.from("aurora_passkeys").update({counter:v.authenticationInfo.newCounter,last_used_at:new Date().toISOString()}).eq("id",key.id).eq("counter",key.counter).eq("credential_version",passkeyVersion()).is("revoked_at",null).select("id").maybeSingle();
 if(updateError||!updated)throw new Error("El acceso cambió durante la verificación. Intenta otra vez.");
}
