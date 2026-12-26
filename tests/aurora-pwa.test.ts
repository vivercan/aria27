import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canRefreshAurora, installationPlatform, watchAuroraUpdates } from "@/lib/aurora/pwa";

const oldVersion = "a".repeat(40), newVersion = "b".repeat(40);
class DraftElement {
  isConnected = true;
  closest() { return this; }
}
function browserFixture() {
  const doc = Object.assign(new EventTarget(), {
    visibilityState: "visible", blocked: false,
    activeElement: { tagName: "BODY", isContentEditable: false },
    fields: [] as { value: string }[],
    querySelector() { return this.blocked ? {} : null; },
    querySelectorAll() { return this.fields; },
  });
  const win = Object.assign(new EventTarget(), { setInterval, clearInterval });
  const store = new Map<string, string>();
  const storage = { getItem: (key: string) => store.get(key) || null, setItem: (key: string, value: string) => { store.set(key, value); } };
  const network = { onLine: true };
  vi.stubGlobal("document", doc); vi.stubGlobal("window", win);
  vi.stubGlobal("navigator", network); vi.stubGlobal("sessionStorage", storage);
  vi.stubGlobal("Element", DraftElement);
  const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ v: newVersion }) });
  vi.stubGlobal("fetch", fetcher);
  const reload = vi.fn(), notify = vi.fn();
  const start = (currentVersion = oldVersion) => watchAuroraUpdates({ currentVersion, reload, notify });
  const flush = async () => { await vi.advanceTimersByTimeAsync(0); };
  return { doc, win, storage, network, fetcher, reload, notify, start, flush };
}
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-26T08:00:00Z")); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("Aurora: actualizaciones sin perder capturas", () => {
  it("aplica una nueva versión publicada en una pantalla libre, sin reinstalar", async () => {
    const f = browserFixture(); const stop = f.start(); await f.flush();
    expect(f.fetcher).toHaveBeenCalledWith("/api/version", { cache: "no-store", credentials: "omit" });
    expect(f.reload).toHaveBeenCalledTimes(1);
    f.win.dispatchEvent(new Event("focus")); await f.flush();
    expect(f.reload).toHaveBeenCalledTimes(1); stop();
  });
  it("no recarga la versión actual ni una respuesta inválida", async () => {
    for (const v of [oldVersion, "dev", "", "not-a-deployment", 3]) {
      const f = browserFixture(); f.fetcher.mockResolvedValue({ ok: true, json: async () => ({ v }) });
      const stop = f.start(); await f.flush(); expect(f.reload).not.toHaveBeenCalled(); stop();
    }
  });
  it("espera a cerrar una ficha o terminar una operación", async () => {
    const f = browserFixture(); f.doc.blocked = true; const stop = f.start(); await f.flush();
    expect(f.reload).not.toHaveBeenCalled(); expect(f.notify).toHaveBeenCalledWith(expect.stringContaining("captura"));
    f.doc.blocked = false; f.win.dispatchEvent(new Event("focus")); await f.flush();
    expect(f.reload).toHaveBeenCalledTimes(1); stop();
  });
  it("conserva campos autocompletados incluso sin foco", () => {
    const f = browserFixture(); f.doc.fields = [{ value: "Usuario guardado" }];
    expect(canRefreshAurora(f.doc as unknown as Document)).toBe(false);
  });
  it("no pierde un borrador después de salir del campo; espera a cerrar el formulario", async () => {
    const f = browserFixture(); f.doc.blocked = true;
    const stop = f.start(); await f.flush();
    const form = new DraftElement(); const event = new Event("input");
    Object.defineProperty(event, "target", { value: form }); f.doc.dispatchEvent(event);
    f.doc.blocked = false; f.win.dispatchEvent(new Event("focus")); await f.flush();
    expect(f.reload).not.toHaveBeenCalled();
    form.isConnected = false; f.win.dispatchEvent(new Event("focus")); await f.flush();
    expect(f.reload).toHaveBeenCalledTimes(1); stop();
  });
  it("espera mientras se escribe, aunque el campo todavía esté vacío", () => {
    const f = browserFixture();
    for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) {
      f.doc.activeElement.tagName = tagName;
      expect(canRefreshAurora(f.doc as unknown as Document)).toBe(false);
    }
  });
  it("comprueba al recuperar conexión y nunca recarga sin red", async () => {
    const f = browserFixture(); f.network.onLine = false; const stop = f.start(); await f.flush();
    expect(f.fetcher).not.toHaveBeenCalled();
    f.network.onLine = true; f.win.dispatchEvent(new Event("online")); await f.flush();
    expect(f.reload).toHaveBeenCalledTimes(1); stop();
  });
  it("comprueba al volver a la app y no actualiza una pantalla oculta", async () => {
    const f = browserFixture(); f.doc.visibilityState = "hidden"; const stop = f.start(); await f.flush();
    expect(f.reload).not.toHaveBeenCalled();
    f.doc.visibilityState = "visible"; f.doc.dispatchEvent(new Event("visibilitychange")); await f.flush();
    expect(f.reload).toHaveBeenCalledTimes(1); stop();
  });
  it("evita bucles cuando el navegador sigue sirviendo una versión antigua", async () => {
    const f = browserFixture(); f.storage.setItem("aurora:last-update", newVersion);
    const stop = f.start(); await f.flush(); expect(f.reload).not.toHaveBeenCalled(); stop();
  });
  it("mantiene abierta la página cuando el almacenamiento está bloqueado", async () => {
    const f = browserFixture(); vi.stubGlobal("sessionStorage", { getItem() { throw new Error("blocked"); } });
    const stop = f.start(); await f.flush(); expect(f.reload).not.toHaveBeenCalled(); stop();
  });
  it("un error del servidor no interrumpe el trabajo y vuelve a comprobar después", async () => {
    const f = browserFixture(); f.fetcher.mockRejectedValueOnce(new Error("network"));
    const stop = f.start(); await f.flush(); expect(f.reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60000); expect(f.reload).toHaveBeenCalledTimes(1); stop();
  });
  it("descarta respuestas tardías después de desmontar", async () => {
    const f = browserFixture(); let resolve!: (value: unknown) => void;
    f.fetcher.mockImplementation(() => new Promise(done => { resolve = done; }));
    const stop = f.start(); stop();
    resolve({ ok: true, json: async () => ({ v: newVersion }) }); await f.flush();
    expect(f.reload).not.toHaveBeenCalled();
  });
  it("no consulta versiones en desarrollo", async () => {
    const f = browserFixture(); const stop = f.start("dev"); await f.flush();
    expect(f.fetcher).not.toHaveBeenCalled(); stop();
  });
});

describe("Aurora: instrucciones de instalación", () => {
  it("reconoce iPhone e iPad, incluido iPad con agente de escritorio", () => {
    expect(installationPlatform("iPhone Safari")).toBe("ios");
    expect(installationPlatform("iPad")).toBe("ios");
    expect(installationPlatform("Macintosh", 5)).toBe("ios");
  });
  it("distingue Android y escritorio", () => {
    expect(installationPlatform("Linux Android Samsung Chrome")).toBe("android");
    expect(installationPlatform("Windows Edg")).toBe("desktop");
    expect(installationPlatform("Macintosh", 0)).toBe("desktop");
  });
});
