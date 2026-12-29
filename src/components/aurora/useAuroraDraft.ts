"use client";
import { useEffect, useRef, useState } from "react";
import { sameFields } from "@/lib/aurora/save-record";
import { auroraRequest } from "@/lib/aurora/client";
import type { PrivateDraft } from "@/lib/aurora/drafts";
import type { Resource } from "@/lib/aurora/schema";

const unsavedCaptures = new Set<symbol>();
const leaveMessage = "Hay cambios sin guardar en el registro. ¿Salir de esta captura? Se conservará únicamente lo que ya se haya confirmado en el servidor.";
export function confirmAuroraNavigation() { return !unsavedCaptures.size || window.confirm(leaveMessage); }
export function useUnsavedGuard(dirty: boolean) {
  const token = useRef(Symbol("aurora-capture"));
  useEffect(() => {
    if (!dirty) return;
    const id = token.current; unsavedCaptures.add(id);
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn); return () => { unsavedCaptures.delete(id); window.removeEventListener("beforeunload", warn); };
  }, [dirty]);
  return () => !dirty || window.confirm(leaveMessage);
}

export function useAuroraDraft(resource: Resource, row: { id: string; updated_at: string } | undefined, values: Record<string, unknown>, onRecover: (values: Record<string, unknown>) => void, readOnly: boolean) {
  const recordId=row?.id, recordVersion=row?.updated_at;
  const initial = useRef(JSON.stringify(values)), revision = useRef(0), requestId = useRef(crypto.randomUUID());
  const [lookupRevision,setLookupRevision]=useState(0);
  const [ready, setReady] = useState(false), [recovery, setRecovery] = useState<PrivateDraft | null>(null), [message, setMessage] = useState("");
  const saved = useRef(""), writing = useRef<Promise<void> | null>(null), mounted = useRef(true), suspended = useRef(false), latest = useRef(values);
  latest.current = values;
  const dirty = JSON.stringify(values) !== initial.current;
  useEffect(() => {
    mounted.current = true;
    if (readOnly) return;
    let alive = true;
    auroraRequest<{ item: PrivateDraft | null }>(`/api/aurora/drafts?resource=${resource}${recordId ? "&record_id=" + recordId : ""}`).then(({ item }) => {
      if (!alive) return;
      if (item) { revision.current = item.revision; if (!item.cleared_at) { requestId.current = item.request_id; setRecovery(item); } }
      setReady(true);
    }).catch(e => { if (alive) setMessage("No se pudo consultar el borrador: " + e.message); });
    return () => { alive = false; mounted.current = false; };
  }, [resource, recordId, readOnly, lookupRevision]); // record contents are intentionally captured when the editor opens
  const envelope = (action: "save" | "clear", payload = latest.current) => ({ action, resource, record_id: recordId || null, record_version: recordVersion || null, request_id: requestId.current, revision: revision.current, payload });
  const persist = async () => {
    if (!ready || recovery || suspended.current || readOnly) return;
    if (writing.current) await writing.current;
    const capture = JSON.stringify(latest.current);
    if (capture === saved.current || capture === initial.current || suspended.current) return;
    const task = (async () => {
      if (mounted.current) setMessage("Guardando borrador privado…");
      try {
        const result = await auroraRequest<{ item: PrivateDraft }>("/api/aurora/drafts", { method: "POST", body: JSON.stringify(envelope("save", JSON.parse(capture))) });
        revision.current = result.item.revision; saved.current = capture;
        if (mounted.current) setMessage("Borrador privado guardado en el servidor · " + new Date(result.item.saved_at).toLocaleTimeString("es-MX"));
      } catch (error) {
        try {
          const checked=await auroraRequest<{item:PrivateDraft|null}>(`/api/aurora/drafts?resource=${resource}${recordId?"&record_id="+recordId:""}`);
          if(checked.item&&!checked.item.cleared_at&&checked.item.request_id===requestId.current&&sameFields(checked.item.payload,JSON.parse(capture))){revision.current=checked.item.revision;saved.current=capture;if(mounted.current)setMessage("Borrador privado confirmado en el servidor después de la interrupción.");return;}
        }catch{}
        if (mounted.current) setMessage("Borrador sin confirmar: " + (error as Error).message);
      }
    })();
    writing.current = task; await task; if (writing.current === task) writing.current = null;
  };
  useEffect(() => {
    if (!dirty || !ready || recovery || readOnly) return;
    const timer = setTimeout(() => { void persist(); }, 1400); return () => clearTimeout(timer);
    // persist reads current values and serializes overlapping saves through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, dirty, ready, recovery, readOnly]);
  const clear = async () => {
    suspended.current = true;
    try {
      if (writing.current) await writing.current;
      if (revision.current) {
        const clearingRevision = revision.current;
        try {
          const result = await auroraRequest<{ item: { revision: number } }>("/api/aurora/drafts", { method: "POST", body: JSON.stringify(envelope("clear", {})) });
          if (result.item) revision.current = result.item.revision;
        } catch (error) {
          // A lost response may still have cleared the private draft. Confirm
          // that exact revision before allowing the editor to discard it.
          let confirmed: PrivateDraft | null = null;
          try {
            const checked = await auroraRequest<{ item: PrivateDraft | null }>(`/api/aurora/drafts?resource=${resource}${recordId ? "&record_id=" + recordId : ""}`);
            confirmed = checked.item;
          } catch { /* Keep the status uncertain when readback also fails. */ }
          if (!confirmed?.cleared_at || confirmed.revision !== clearingRevision + 1 || Object.keys(confirmed.payload).length) throw error;
          revision.current = confirmed.revision;
        }
      }
      initial.current = JSON.stringify(latest.current); setRecovery(null); setMessage("");
    } catch (error) {
      // A failed discard must not disable later recovery and autosaving.
      suspended.current = false;
      throw error;
    }
  };
  const recover = () => {
    if (!recovery) return;
    if (row && recovery.record_version && recovery.record_version !== row.updated_at) {
      setMessage("El registro cambió desde ese borrador. Revísalo contra los datos actuales antes de guardar.");
    }
    saved.current = JSON.stringify(recovery.payload); onRecover(recovery.payload); setRecovery(null);
  };
  const discard = async () => { const before=initial.current;try { await clear();initial.current=before;saved.current="";requestId.current = crypto.randomUUID(); suspended.current = false;setMessage("Borrador anterior descartado. La captura actual se conserva."); } catch (e) { setMessage((e as Error).message); } };
  return { dirty, ready, retry:()=>setLookupRevision(v=>v+1), message, recovery, recover, discard, clear, requestId: requestId.current, canClose: useUnsavedGuard(dirty) };
}
