import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import routes from "./timon-paths.json";

const official = "https://timonface.com";
const migrate = false;
function magazine(request: NextRequest) {
  const u = request.nextUrl;
  const host = u.hostname.toLowerCase();
  const own = host === "timonface.com" || host === "www.timonface.com";
  const p = u.pathname;
  const old = p === "/comunicacion-jj" || p.startsWith("/comunicacion-jj/");
  const internal = p.startsWith("/timon-static/");
  const asset = /^\/timon-static\/(?:[\w-]+\.(?:css|js)|news-source\.txt|skills\/[\w-]+\.svg)$/.test(p);
  const target = new URL(official);
  target.search = u.search;
  if (old && (own || (migrate && host === "aria.jjcrm27.com"))) {
    const file = p.slice("/comunicacion-jj".length).replace(/^\//,"").replace(/\.html$/,"");
    const q = target.searchParams;
    const id = q.get("id");
    const type = q.get("tipo");
    let route = !file || file === "index" ? "/" : file === "curso" ? "/cursos" : "/"+file;
    if (file === "ficha" && id && /^[\w-]+$/.test(id)) {
      if (type === "noticia") route = "/noticias/"+id;
      if (type === "herramienta") route = "/herramientas/"+id;
      if (type === "revision") route = "/revision/"+id+"-"+q.get("fecha");
      if (Object.hasOwn(routes,route)) for(const k of ["tipo","id","fecha"]) q.delete(k);
      else route = "/ficha";
    }
    if (Object.hasOwn(routes,route) || route === "/ficha") {
      target.pathname = route;
      return NextResponse.redirect(target,301);
    }
  }
  if (!own) {
    if (internal && !asset && process.env.VERCEL_ENV !== "preview") return new NextResponse(null,{status:404});
    return null;
  }
  if (host !== "timonface.com") {
    target.pathname = p;
    return NextResponse.redirect(target,301);
  }
  if (asset || /^\/jj-skills\/[\w./-]+\.zip$/.test(p) ||
    /^\/comunicacion-jj\/[^?]+?\.(?:css|js|json|svg|png|ico|webp|jpe?g|gif|avif|mp4|webm|vtt|pdf|zip|woff2?|txt|csv|mp3)$/i.test(p)) return NextResponse.next();
  const dest = new URL(request.url);
  const page = Object.hasOwn(routes,p) || p === "/ficha";
  const file = /^\/(?:robots\.txt|sitemap(?:-news)?\.xml|manifest\.webmanifest|[a-f0-9]{32}\.txt)$/.test(p);
  const icon = ["/favicon.ico","/apple-touch-icon.png"].includes(p);
  dest.pathname = icon ? "/comunicacion-jj/brand"+p : "/timon-static"+(file ? p : page ? (p === "/" ? "/index" : p)+".html" : "/404.html");
  const res = NextResponse.rewrite(dest,{ status: page || file || icon ? 200 : 404 });
  res.headers.set("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; media-src 'self'; manifest-src 'self'; connect-src 'self' https://files.pythonhosted.org/packages/ https://raw.githubusercontent.com/vivercan/aria27/senal-catalogo/; frame-src https://www.youtube-nocookie.com; frame-ancestors 'none'; base-uri 'self'; form-action 'none'; object-src 'none'; upgrade-insecure-requests");
  return res;
}

export function middleware(request: NextRequest) {
  const result = magazine(request);
  if (result) return result;
  const path = request.nextUrl.pathname;
  if (request.nextUrl.hostname === "aurora.jjcrm27.com" && path === "/" && request.nextUrl.searchParams.get("login") !== "1") {
    return NextResponse.rewrite(new URL("/aurora-rh", request.url));
  }

  // Capturar /d{uuid} sin slash - viene de WhatsApp Meta
  if (path.startsWith("/d") && path.length > 3 && !path.startsWith("/dashboard")) {
    const token = path.substring(2);
    const cleanToken = token.replace(/^\//, "");
    return NextResponse.redirect(new URL("/api/requisicion/approve-purchase?token=" + cleanToken, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/d:path*", "/comunicacion-jj/:path*", "/timon-static/:path*",
    {source:"/:path*",has:[{type:"host",value:"(www\\.)?timonface\\.com"}]}],
};
