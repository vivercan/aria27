export async function auroraRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, { ...options, credentials: "same-origin", cache: "no-store", headers: options.body instanceof FormData ? options.headers : { "content-type": "application/json", ...options.headers } });
  const data = await response.json().catch(() => ({ error: "No se recibió una respuesta válida" }));
  if (!response.ok) throw new Error(data.error || `No se pudo completar la operación (${response.status})`);
  return data as T;
}
