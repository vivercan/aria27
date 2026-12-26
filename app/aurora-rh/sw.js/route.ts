export const dynamic = "force-dynamic";
export function GET() {
  const version = (process.env.VERCEL_GIT_COMMIT_SHA || "dev").replace(/[^a-z0-9]/gi, "");
  return new Response(`// Aurora ${version}: online-only, never cache private HR records.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  if(event.request.mode==='navigate') event.respondWith(
    fetch(event.request,{cache:'no-store'}).catch(()=>new Response(
      '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Aurora sin conexión</title><body style="font-family:system-ui;background:#171b1d;color:#f4f1e9;padding:40px"><h1>AURORA RH</h1><p>Necesitas conexión para consultar y guardar tus expedientes.</p><button onclick="location.reload()">Reintentar</button></body></html>',
      {headers:{'Content-Type':'text/html; charset=utf-8'}}
    ))
  );
});`, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store", "Service-Worker-Allowed": "/aurora-rh" } });
}
