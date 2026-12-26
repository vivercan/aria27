"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Smartphone, X } from "lucide-react";
import { installationPlatform, watchAuroraUpdates } from "@/lib/aurora/pwa";

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
export function useAuroraPwa() {
  const prompt = useRef<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [guide, setGuide] = useState(false);
  const [platform, setPlatform] = useState<"ios" | "android" | "desktop">("desktop");
  const [status, setStatus] = useState("");
  useEffect(() => {
    const display = window.matchMedia("(display-mode: standalone)");
    const isInstalled = () => setInstalled(display.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    const available = (event: Event) => { event.preventDefault(); prompt.current = event as InstallPrompt; };
    const completed = () => { prompt.current = null; setInstalled(true); setGuide(false); };
    isInstalled();
    setPlatform(installationPlatform(navigator.userAgent, navigator.maxTouchPoints));
    window.addEventListener("beforeinstallprompt", available);
    window.addEventListener("appinstalled", completed);
    display.addEventListener("change", isInstalled);
    let registration: ServiceWorkerRegistration | undefined;
    let stopped = false;
    const updateWorker = () => {
      if (navigator.onLine && document.visibilityState === "visible") void registration?.update().catch(() => {});
    };
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/aurora-rh/sw.js", { scope: "/aurora-rh", updateViaCache: "none" })
        .then(value => { if (!stopped) { registration = value; updateWorker(); } }).catch(() => {});
    }
    document.addEventListener("visibilitychange", updateWorker);
    window.addEventListener("online", updateWorker);
    const stopUpdates = watchAuroraUpdates({ currentVersion: process.env.NEXT_PUBLIC_BUILD || "dev", notify: setStatus });
    return () => {
      stopped = true;
      stopUpdates();
      window.removeEventListener("beforeinstallprompt", available);
      window.removeEventListener("appinstalled", completed);
      display.removeEventListener("change", isInstalled);
      document.removeEventListener("visibilitychange", updateWorker);
      window.removeEventListener("online", updateWorker);
    };
  }, []);
  const install = async () => {
    if (busy || installed) return;
    const event = prompt.current;
    if (!event) { setGuide(true); return; }
    prompt.current = null;
    setBusy(true);
    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (choice.outcome === "accepted") { setInstalled(true); setGuide(false); }
    } catch { setGuide(true); }
    finally { setBusy(false); }
  };
  return { installed, busy, guide, platform, status, install, closeGuide: () => setGuide(false) };
}

type Pwa = ReturnType<typeof useAuroraPwa>;
export function AuroraInstallButton({ pwa }: { pwa: Pwa }) {
  if (pwa.installed) return <span className="aur-installed"><Smartphone size={16} />App instalada</span>;
  return <button type="button" className="aur-outline aur-install-button" onClick={() => void pwa.install()} disabled={pwa.busy}>
    <Download size={17} />{pwa.busy ? "Abriendo…" : "Instalar Aurora"}
  </button>;
}

export function AuroraInstallGuide({ pwa }: { pwa: Pwa }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (pwa.guide) dialog.current?.showModal();
    else dialog.current?.close();
  }, [pwa.guide]);
  return <>
    <dialog className="aur-dialog aur-install-guide" ref={dialog} aria-labelledby="aur-install-title" onCancel={pwa.closeGuide} onClose={pwa.closeGuide}>
      <div className="aur-dialog-head"><h2 id="aur-install-title">Aurora, a un toque</h2><button type="button" className="aur-icon-btn" aria-label="Cerrar instrucciones de instalación" onClick={pwa.closeGuide}><X size={20} /></button></div>
      <div className="aur-dialog-body">
        <p>Agrega el colibrí a tu pantalla de inicio y abre Aurora como una app.</p>
        {pwa.platform === "ios" ? <ol><li>Abre esta página en Safari.</li><li>Toca <strong>Compartir</strong> y después <strong>Agregar a pantalla de inicio</strong>.</li><li>Si aparece, activa <strong>Abrir como app web</strong> y toca <strong>Agregar</strong>.</li></ol>
          : pwa.platform === "android" ? <ol><li>Abre esta página en Chrome o Samsung Internet.</li><li>Abre el menú del navegador.</li><li>Elige <strong>Instalar aplicación</strong> o <strong>Agregar a pantalla de inicio</strong> y confirma.</li></ol>
          : <ol><li>Abre esta página en Chrome o Edge.</li><li>Busca el icono de instalación en la barra de direcciones o la opción <strong>Instalar esta página como una aplicación</strong> en el menú.</li><li>Confirma la instalación.</li></ol>}
        <p className="aur-footnote">Si abriste el enlace dentro de otra app, ábrelo primero en tu navegador. La opción disponible depende de tu dispositivo.</p>
        <div className="aur-install-update"><strong>Siempre a la última.</strong><p>Con conexión, las mejoras publicadas llegan al abrir Aurora. Si ya estás trabajando, la actualización espera mientras hay una captura pendiente. No necesitas reinstalarla.</p></div>
        <button type="button" className="aur-primary" onClick={pwa.closeGuide}>Entendido</button>
      </div>
    </dialog>
    {pwa.status && <div className="aur-update-status" role="status">{pwa.status}</div>}
  </>;
}
