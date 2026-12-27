"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { auroraRequest } from "@/lib/aurora/client";
type Account = { id: string; username: string; name: string; role: string; active: boolean };
type Accounts = { items: Account[]; workspaces: { id: string; name: string }[]; workspace_id: string; platform_owner: boolean };
export default function AuroraAccounts() {
  const [data, setData] = useState<Accounts | null>(null), [workspace, setWorkspace] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [link, setLink] = useState("");
  const load = useCallback(async (id = "") => {
    try { const result = await auroraRequest<Accounts>("/api/aurora/accounts" + (id ? "?workspace_id=" + id : "")); setData(result); setWorkspace(result.workspace_id); }
    catch (err) { setError((err as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function act(payload: Record<string, unknown>) {
    setBusy(true); setError(""); setLink("");
    try {
      const result = await auroraRequest<{ activation_path?: string; workspace_id?: string }>("/api/aurora/accounts", { method: "POST", body: JSON.stringify(payload) });
      if (result.activation_path) setLink(new URL(result.activation_path, window.location.origin).href);
      await load(result.workspace_id || workspace);
      return true;
    } catch (err) { setError((err as Error).message); return false; } finally { setBusy(false); }
  }
  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget, values = new FormData(form);
    if (await act({ action: "invite", workspace_id: workspace, username: values.get("username"), name: values.get("name"), role: values.get("role") })) form.reset();
  }
  return <section className="aur-panel" style={{ marginTop: 20 }}><h2>Usuarios y empresas</h2><p>Cada usuario entra a su empresa con su propia contraseña. Administrador configura; Editor captura; Consulta solo revisa y descarga.</p>
    {error && <p className="aur-banner error" role="alert">{error}</p>}
    {link && <div className="aur-banner" role="status"><p>Enlace de activación, válido durante 24 horas. Compártelo por un canal privado con la persona indicada.</p><input aria-label="Enlace de activación" value={link} readOnly onFocus={e => e.target.select()} /><button type="button" className="aur-outline" onClick={() => void navigator.clipboard.writeText(link).catch(() => setError("Selecciona y copia el enlace"))}>Copiar enlace</button></div>}
    {data && <><label className="aur-field">Empresa<select value={workspace} disabled={busy || !data.platform_owner} onChange={e => { setLink(""); void load(e.target.value); }}>{data.workspaces.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
      <form onSubmit={invite}><div className="aur-form-grid"><label className="aur-field">Nombre<input name="name" required maxLength={200} /></label><label className="aur-field">Usuario o correo<input name="username" required minLength={3} maxLength={120} autoCapitalize="none" pattern="[a-zA-Z0-9][a-zA-Z0-9._@+\-]{2,119}" /></label><label className="aur-field">Permiso<select name="role" defaultValue="editor"><option value="editor">Editor</option><option value="viewer">Consulta</option><option value="admin">Administrador</option></select></label></div><button className="aur-primary" disabled={busy}>Crear usuario y enlace</button></form>
      <div className="aur-table-wrap"><table><thead><tr><th>Usuario</th><th>Permiso</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>{data.items.map(a => <tr key={a.id}><td>{a.name}<small style={{ display: "block" }}>{a.username}</small></td><td><select aria-label={`Permiso de ${a.name}`} value={a.role} disabled={busy} onChange={e => void act({ action: "update", workspace_id: workspace, id: a.id, role: e.target.value, active: a.active })}><option value="admin">Administrador</option><option value="editor">Editor</option><option value="viewer">Consulta</option></select></td><td>{a.active ? "Activo" : "Suspendido"}</td><td><button className="aur-outline" disabled={busy} onClick={() => void act({ action: "update", workspace_id: workspace, id: a.id, role: a.role, active: !a.active })}>{a.active ? "Suspender" : "Activar"}</button><button className="aur-outline" disabled={busy || !a.active} onClick={() => void act({ action: "renew", workspace_id: workspace, id: a.id })}>Renovar enlace</button></td></tr>)}</tbody></table></div>
      {data.platform_owner && <form onSubmit={event => { event.preventDefault(); const name = new FormData(event.currentTarget).get("company_name"); void act({ action: "workspace", name }); }} style={{ marginTop: 24 }}><label className="aur-field">Nueva empresa<input name="company_name" required maxLength={200} /></label><button className="aur-outline" disabled={busy}>Crear empresa vacía</button></form>}
    </>}
  </section>;
}
