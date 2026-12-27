"use client";
import { useEffect, useState, type FormEvent } from "react";
import { auroraRequest } from "@/lib/aurora/client";
export default function ActivateAuroraAccount() {
  const [token, setToken] = useState(""), [password, setPassword] = useState(""), [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false), [done, setDone] = useState(false), [error, setError] = useState("");
  useEffect(() => { const value=window.location.hash.slice(1); if(value){setToken(value); window.history.replaceState(null, "", window.location.pathname);} }, []);
  async function save(event: FormEvent) {
    event.preventDefault(); if (password !== repeat) { setError("Las contraseñas no coinciden"); return; }
    setBusy(true); setError("");
    try { await auroraRequest("/api/aurora/accounts/activate", { method: "POST", body: JSON.stringify({ token, password }) }); setPassword(""); setRepeat(""); setToken(""); setDone(true); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <main className="aurora"><section className="aur-panel" style={{ maxWidth: 520, margin: "8vh auto", height: "fit-content", padding: 28 }}><h1>Activa tu cuenta</h1>{done ? <><p>Tu contraseña quedó guardada. Entra con el usuario que te proporcionó tu administrador.</p><a className="aur-primary" href="/aurora-rh">Entrar a Aurora</a></> : <form onSubmit={save}><p>{token ? "El enlace se usa una sola vez." : "Abre el enlace de activación que te proporcionó el administrador."} Elige una contraseña de al menos 12 caracteres.</p><label className="aur-field">Nueva contraseña<input type="password" autoComplete="new-password" required minLength={12} maxLength={256} value={password} onChange={e => setPassword(e.target.value)} /></label><label className="aur-field">Repite la contraseña<input type="password" autoComplete="new-password" required minLength={12} maxLength={256} value={repeat} onChange={e => setRepeat(e.target.value)} /></label>{error && <p role="alert">{error}</p>}<button className="aur-primary" disabled={busy || !token}>{busy ? "Guardando…" : "Activar cuenta"}</button></form>}</section></main>;
}
