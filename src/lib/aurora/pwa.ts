/** Aurora updates only at a safe boundary; no private records are cached offline. */
export function canRefreshAurora(doc: Document): boolean {
  if (doc.visibilityState !== "visible") return false;
  if (doc.querySelector('.aurora[data-no-actualizar], .aurora [data-no-actualizar], .aurora dialog[open], .aurora [aria-busy="true"]')) return false;
  const active = doc.activeElement as HTMLElement | null;
  if (active && (/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName) || active.isContentEditable)) return false;
  // Includes autofilled credentials and drafts after focus leaves the field.
  return !Array.from(doc.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    '.aurora input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), .aurora textarea',
  )).some(field => field.value.length > 0);
}

type UpdateOptions = {
  currentVersion: string;
  notify: (message: string) => void;
  reload?: () => void;
};

export function watchAuroraUpdates({ currentVersion, notify, reload = () => window.location.reload() }: UpdateOptions) {
  if (!currentVersion || currentVersion === "dev") return () => {};
  let stopped = false, checking = false, reloading = false;
  let lastCheck = 0, pending = "";
  const dirty = new Set<Element>();
  const rememberDraft = (event: Event) => {
    const target = event.target as Element | null;
    if (target?.closest?.(".aurora")) dirty.add(target.closest("form") || target);
  };
  const resetDraft = (event: Event) => { if (event.target instanceof Element) dirty.delete(event.target); };
  const hasDraft = () => {
    for (const element of dirty) if (!element.isConnected) dirty.delete(element);
    return dirty.size > 0;
  };
  const check = async () => {
    if (stopped || checking || reloading || !navigator.onLine || document.visibilityState !== "visible") return;
    checking = true;
    try {
      if (!pending && Date.now() - lastCheck >= 5000) {
        lastCheck = Date.now();
        const response = await fetch("/api/version", { cache: "no-store", credentials: "omit" });
        if (!response.ok) return;
        const body: { v?: unknown } = await response.json();
        if (typeof body.v === "string" && body.v !== "dev" && body.v !== currentVersion && /^[a-f0-9]{40}$/.test(body.v)) pending = body.v;
      }
      if (stopped || !pending) return;
      if (hasDraft() || !canRefreshAurora(document)) {
        notify("Hay una actualización. Se aplicará al terminar tu captura o al volver a abrir Aurora.");
        return;
      }
      // A failed/stale deployment must never cause repeated reloads. If storage
      // is unavailable, leave the running page intact; next launch uses network.
      try {
        if (sessionStorage.getItem("aurora:last-update") === pending) return;
        sessionStorage.setItem("aurora:last-update", pending);
      } catch { return; }
      reloading = true;
      notify("Actualizando Aurora…");
      reload();
    } catch { /* Offline or an unavailable version endpoint never interrupts work. */ }
    finally { checking = false; }
  };
  document.addEventListener("input", rememberDraft);
  document.addEventListener("change", rememberDraft);
  document.addEventListener("reset", resetDraft);
  document.addEventListener("visibilitychange", check);
  window.addEventListener("focus", check);
  window.addEventListener("online", check);
  const interval = window.setInterval(check, 60000);
  void check();
  return () => {
    stopped = true;
    window.clearInterval(interval);
    document.removeEventListener("input", rememberDraft);
    document.removeEventListener("change", rememberDraft);
    document.removeEventListener("reset", resetDraft);
    document.removeEventListener("visibilitychange", check);
    window.removeEventListener("focus", check);
    window.removeEventListener("online", check);
  };
}

export function installationPlatform(userAgent: string, touchPoints = 0): "ios" | "android" | "desktop" {
  if (/iPad|iPhone|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && touchPoints > 1)) return "ios";
  return /Android/i.test(userAgent) ? "android" : "desktop";
}
