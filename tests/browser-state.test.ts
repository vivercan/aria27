import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { readBrowserStorage, writeBrowserStorage, subscribeBrowserStorage, useBrowserStorage } from "@/lib/browser-state";

class MemoryStorage implements Storage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  clear() { this.values.clear(); }
  getItem(key: string) { return this.values.get(key) ?? null; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string) { this.values.delete(key); }
  setItem(key: string, value: string) { this.values.set(key, value); }
}

let browser: EventTarget & { localStorage: MemoryStorage; sessionStorage: MemoryStorage };
beforeEach(() => {
  browser = Object.assign(new EventTarget(), { localStorage: new MemoryStorage(), sessionStorage: new MemoryStorage() });
  vi.stubGlobal("window", browser);
});
afterEach(() => { vi.unstubAllGlobals(); });

function storageEvent(key: string | null, area: Storage) {
  return Object.assign(new Event("storage"), { key, storageArea: area });
}

describe("browser preferences", () => {
  it("uses the server fallback even when client storage has another value", () => {
    browser.localStorage.setItem("theme-ssr", "light");
    function Preference() { const [value] = useBrowserStorage("theme-ssr", "dark"); return createElement("span", null, value); }
    expect(renderToString(createElement(Preference))).toBe("<span>dark</span>");
  });

  it("notifies same-tab subscribers only for the selected storage and key", () => {
    const changed = vi.fn();
    const unsubscribe = subscribeBrowserStorage("theme-update", "local", changed);
    writeBrowserStorage("other", "value");
    writeBrowserStorage("theme-update", "session", "session");
    expect(changed).not.toHaveBeenCalled();
    writeBrowserStorage("theme-update", "light");
    expect(changed).toHaveBeenCalledTimes(1);
    expect(readBrowserStorage("theme-update")).toBe("light");
    unsubscribe();
    writeBrowserStorage("theme-update", "dark");
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("refreshes another tab's changes, clear events, and legacy writes on focus", () => {
    const changed = vi.fn();
    const unsubscribe = subscribeBrowserStorage("cross-tab", "local", changed);
    browser.dispatchEvent(storageEvent("cross-tab", browser.sessionStorage));
    expect(changed).not.toHaveBeenCalled();
    browser.localStorage.setItem("cross-tab", "new");
    browser.dispatchEvent(storageEvent("cross-tab", browser.localStorage));
    expect(readBrowserStorage("cross-tab")).toBe("new");
    browser.localStorage.clear();
    browser.dispatchEvent(storageEvent(null, browser.localStorage));
    browser.dispatchEvent(new Event("focus"));
    expect(changed).toHaveBeenCalledTimes(3);
    expect(readBrowserStorage("cross-tab")).toBeNull();
    unsubscribe();
  });

  it("keeps a usable preference when persistence fails and later recovers", () => {
    const set = vi.spyOn(browser.localStorage, "setItem").mockImplementation(() => { throw new Error("Quota exceeded"); });
    writeBrowserStorage("quota-case", "light");
    expect(readBrowserStorage("quota-case")).toBe("light");
    set.mockRestore();
    writeBrowserStorage("quota-case", "dark");
    expect(browser.localStorage.getItem("quota-case")).toBe("dark");
    expect(readBrowserStorage("quota-case")).toBe("dark");
    writeBrowserStorage("quota-case", null);
    expect(readBrowserStorage("quota-case")).toBeNull();
  });

  it("does not crash when the browser refuses storage access", () => {
    Object.defineProperty(browser, "localStorage", { get() { throw new Error("Blocked"); } });
    expect(readBrowserStorage("blocked-case")).toBeNull();
    expect(() => writeBrowserStorage("blocked-case", "grande")).not.toThrow();
    expect(readBrowserStorage("blocked-case")).toBe("grande");
    writeBrowserStorage("blocked-case", null);
    expect(readBrowserStorage("blocked-case")).toBeNull();
  });

  it("does not require window during server execution", () => {
    vi.stubGlobal("window", undefined);
    expect(readBrowserStorage("server-only")).toBeNull();
    expect(() => writeBrowserStorage("server-only", "value")).not.toThrow();
  });
});
