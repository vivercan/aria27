"use client";
import Image from "next/image";
import { useState } from "react";
import { auroraRequest } from "@/lib/aurora/client";
export default function AuroraRecoveryPage() {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [done, setDone] = useState(false);
  async function redeem() {
    setBusy(true); setMessage("");
    try {
      const token = new URLSearchParams(window.location.hash.slice(1)).get("token") || "";
      const result = await auroraRequest<{ purpose: string }>("/api/aurora/recovery", { method: "POST", body: JSON.stringify({ action: "redeem", token }) });
      window.history.replaceState(null, "", window.location.pathname);
      if (result.purpose === "recover") window.location.replace("/aurora-rh");
      else { setDone(true); setMessage("Correo de recuperación verificado. Ya puedes volver a Aurora."); }
    } catch (e) { setMessage((e as Error).message); }
    finally { setBusy(false); }
  }
  return <div className="aurora aur-recovery-layout">
    <header className="aur-top"><a className="aur-brand" href="/aurora-rh" aria-label="AURORA RH · Ingenio con alas"><Image unoptimized src="/aurora-rh/colibri.png" width={49} height={43} alt=""/><span className="aur-brand-copy">AURORA <small>RH</small><em>INGENIO CON ALAS</em></span></a></header>
    <main className="aur-recovery-main"><section className="aur-panel">
      <div><div className="aur-eyebrow">ACCESO A TU ESPACIO</div><h1>Recupera tu espacio.</h1></div>
      <p>Continúa para verificar el enlace. Caduca en diez minutos y se utiliza una sola vez.</p>
      {message && <p className="aur-form-note" role="status">{message}</p>}
      <div className="aur-actions">{!done && <button className="aur-primary" disabled={busy} onClick={() => void redeem()}>{busy ? "Verificando…" : "Continuar"}</button>}<a className="aur-outline" href="/aurora-rh">Volver a Aurora</a></div>
    </section></main>
  </div>;
}
