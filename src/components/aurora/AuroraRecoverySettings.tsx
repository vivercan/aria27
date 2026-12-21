"use client";
import { useEffect, useState } from "react";
import { auroraRequest } from "@/lib/aurora/client";
type Status = { configured: boolean; contact: { email: string | null; pending_email: string | null; verified_at: string | null } | null };
export default function AuroraRecoverySettings() {
  const [status, setStatus] = useState<Status | null>(null), [email, setEmail] = useState(""), [password, setPassword] = useState("");
  const [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  async function load() { try { setStatus(await auroraRequest<Status>("/api/aurora/recovery")); } catch (e) { setMessage((e as Error).message); } }
  useEffect(() => { void load(); }, []);
  return <details className="aur-panel" style={{ marginTop: 20 }}><summary>Recuperación de acceso por correo</summary><p>Si pierdes el dispositivo, un enlace enviado a tu correo verificado permite volver a entrar. No cambia la contraseña ni activa una nueva huella.</p><p>{status?.configured ? "Envío habilitado; falta verificar la dirección si aún no aparece confirmada." : "Envío pendiente de habilitación y prueba."}</p>{status?.contact?.email && <p>Verificado: {status.contact.email}</p>}{status?.contact?.pending_email && <p>Por confirmar: {status.contact.pending_email}</p>}{message && <p role="status">{message}</p>}
    <form onSubmit={async e => { e.preventDefault(); setBusy(true); setMessage(""); try { const r = await auroraRequest<{ message: string }>("/api/aurora/recovery", { method: "POST", body: JSON.stringify({ action: "configure", email, password }) }); setMessage(r.message); await load(); } catch (err) { setMessage((err as Error).message); } finally { setPassword(""); setBusy(false); } }}><div className="aur-form-grid"><label className="aur-field">Correo de recuperación<input type="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} /></label><label className="aur-field">Contraseña actual<input type="password" required autoComplete="current-password" maxLength={256} value={password} onChange={e => setPassword(e.target.value)} /></label></div><button className="aur-secondary" disabled={busy || !status?.configured}>{busy ? "Enviando…" : "Verificar correo"}</button></form></details>;
}
