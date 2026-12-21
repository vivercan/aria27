"use client";
import {browserSupportsWebAuthn,platformAuthenticatorIsAvailable,startAuthentication,startRegistration,type PublicKeyCredentialCreationOptionsJSON,type PublicKeyCredentialRequestOptionsJSON} from "@simplewebauthn/browser";
import {auroraRequest} from "./client";
export async function auroraPasskeyAvailable(){try{return browserSupportsWebAuthn()&&await platformAuthenticatorIsAvailable();}catch{return false;}}
function explain(error:unknown):never {const e=error as Error;if(e.name==="NotAllowedError")throw new Error("Verificación cancelada. Puedes seguir con tu contraseña.");if(e.name==="InvalidStateError")throw new Error("Este dispositivo ya tiene una llave. Revisa los accesos registrados.");throw e;}
export async function registerAuroraPasskey(password:string,device_name:string){
 const p=await auroraRequest<{options:PublicKeyCredentialCreationOptionsJSON;id:string}>("/api/aurora/passkeys/register",{method:"POST",body:JSON.stringify({step:"options",password})});
 try{const response=await startRegistration({optionsJSON:p.options});await auroraRequest("/api/aurora/passkeys/register",{method:"POST",body:JSON.stringify({step:"verify",id:p.id,response,device_name})});}catch(e){explain(e);}
}
export async function enterWithAuroraPasskey(){
 const p=await auroraRequest<{options:PublicKeyCredentialRequestOptionsJSON;id:string}>("/api/aurora/passkeys/authenticate",{method:"POST",body:JSON.stringify({step:"options"})});
 try{const response=await startAuthentication({optionsJSON:p.options});await auroraRequest("/api/aurora/passkeys/authenticate",{method:"POST",body:JSON.stringify({step:"verify",id:p.id,response})});}catch(e){explain(e);}
}
