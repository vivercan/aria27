"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff, Fingerprint, ScanFace } from "lucide-react";

import {auroraPasskeyAvailable,enterWithAuroraPasskey} from "@/lib/aurora/passkeys-client";
import {ARIA_CHECKIN_URL} from "@/lib/aurora/biometrics";
export default function AuroraLogin({ onSuccess }: { onSuccess: () => Promise<void> }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [available,setAvailable]=useState(false);
  useEffect(()=>{void auroraPasskeyAvailable().then(setAvailable);},[]);
  const enterWithKey=async()=>{setBusy(true);setError("");try{await enterWithAuroraPasskey();await onSuccess();}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/aurora/auth", { method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "No se pudo iniciar sesión");
      setPassword("");
      await onSuccess();
    } catch (err) { setError(err instanceof Error ? err.message : "No se pudo conectar. Intenta nuevamente."); }
    finally { setBusy(false); }
  };
  return <form className="aur-access-form" onSubmit={submit} aria-busy={busy}>
    <label className="aur-field">Usuario<input autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required maxLength={120} value={username} onChange={e => setUsername(e.target.value)} disabled={busy} placeholder="Tu usuario" /></label>
    <label className="aur-field">Contraseña<span className="aur-password-field"><input type={visible ? "text" : "password"} autoComplete="current-password" required maxLength={256} value={password} onChange={e => setPassword(e.target.value)} disabled={busy} placeholder="Tu contraseña" /><button type="button" className="aur-password-toggle" aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"} onClick={() => setVisible(v => !v)}>{visible ? <EyeOff size={20} /> : <Eye size={20} />}</button></span></label>
    {error && <div className="aur-banner error" role="alert">{error}</div>}
    <button type="submit" className="aur-primary blue" disabled={busy}>{busy ? "Entrando…" : "Entrar a Aurora"}</button>
    {available&&<button type="button" className="aur-outline aur-login-bio" disabled={busy} onClick={()=>void enterWithKey()}><Fingerprint size={20}/>Entrar con huella o rostro</button>}
    <button type="button" className="aur-outline" disabled={busy} onClick={async()=>{setBusy(true);setMessage("");try{const r=await fetch("/api/aurora/recovery",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"request"})});const data=await r.json();setMessage(data.message||data.error);}catch{setMessage("No se pudo solicitar el enlace. Intenta más tarde.");}finally{setBusy(false);}}}>Recuperar acceso por correo</button>
    {message&&<p role="status">{message}</p>}
    <a className="aur-outline aur-login-bio" href={ARIA_CHECKIN_URL} target="_blank" rel="noopener noreferrer"><ScanFace size={20}/>Checar asistencia en ARIA ↗</a>
  </form>;
}
