"use client";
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
  return <main style={{ minHeight: "100dvh", background: "#101512", color: "#f4fff7", padding: "10vh 24px", fontFamily: "system-ui" }}><div style={{ maxWidth: 460, margin: "auto" }}><h1>Aurora RH</h1><h2>Recupera tu espacio.</h2><p>Continúa para verificar el enlace. Caduca en diez minutos y se utiliza una sola vez.</p>{message && <p role="status">{message}</p>}{!done && <button disabled={busy} onClick={() => void redeem()} style={{ padding: "14px 30px", background: "#1ed760", color: "#06180c", border: 0, borderRadius: 30, fontWeight: 700 }}>{busy ? "Verificando…" : "Continuar"}</button>}<p><a style={{ color: "#96f7b9" }} href="/aurora-rh">Volver a Aurora</a></p></div></main>;
}
