import { z } from "zod";
export const leadSchema = z.object({
  full_name: z.string().trim().min(1).max(200), professional_title: z.string().trim().max(200).default(""), location: z.string().trim().max(150).default(""),
  source_url: z.url().max(2000).refine(v => { const u = new URL(v); return u.protocol === "https:" && !u.username && !u.password; }, "Usa la URL HTTPS del perfil profesional público"),
}).strict();
export function professionalSearch(role: string, location: string, skills: string) {
  const clean = (v: string) => v.replace(/["\r\n]/g, " ").trim().slice(0, 150);
  const query = ['site:linkedin.com/in', clean(role), clean(location), clean(skills)].filter(Boolean).join(" ");
  return { google: "https://www.google.com/search?q=" + encodeURIComponent(query), bing: "https://www.bing.com/search?q=" + encodeURIComponent(query) };
}
