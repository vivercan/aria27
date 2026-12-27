import {describe,it,expect,vi,beforeEach} from "vitest";
import {NextRequest,NextResponse} from "next/server";
import {schemas,overtime,csvCell} from "@/lib/aurora/schema";
vi.mock("@/lib/aurora/access",()=>({AURORA_SESSION_COOKIE:"__Host-aurora_session",verifyAuroraSession:vi.fn()}));
vi.mock("@/lib/rate-limit",()=>({checkRateLimit:()=>({allowed:true}),rateLimitResponse:()=>NextResponse.json({error:"limit"},{status:429})}));
import {verifyAuroraSession} from "@/lib/aurora/access";
import {requireAurora,auroraOriginAllowed} from "@/lib/aurora/server";
const auth=vi.mocked(verifyAuroraSession);
describe("AURORA: validación de expedientes",()=>{
 it("no permite asignar identidad ni metadatos desde el cliente",()=>{expect(schemas.candidates.safeParse({full_name:"Caso de prueba",created_by:"otro"}).success).toBe(false);});
 it("acepta una vacante sin datos ficticios adicionales",()=>{const r=schemas.vacancies.parse({title:"Operador"});expect(r.status).toBe("abierta");expect(r.requirements).toBe("");});
 it("rechaza estudios sin autorización documentada",()=>{expect(schemas.evaluations.safeParse({candidate_id:"00000000-0000-4000-8000-000000000001",type:"socioeconomico",responsible:"RH"}).success).toBe(false);});
 it("exige instrumento y evidencia para completar psicometría",()=>{const b={candidate_id:"00000000-0000-4000-8000-000000000001",type:"psicometrico",responsible:"RH",status:"completado",consent_date:"2026-12-20",consent_reference:"Documento firmado"};expect(schemas.evaluations.safeParse(b).success).toBe(false);expect(schemas.evaluations.safeParse({...b,instrument:"Instrumento registrado",completed_on:"2026-12-20",findings:"Informe aportado por profesional",source_reference:"Folio de informe"}).success).toBe(true);});
 it("rechaza un resultado anterior a la autorización",()=>{expect(schemas.evaluations.safeParse({candidate_id:"00000000-0000-4000-8000-000000000001",type:"buro_laboral",responsible:"RH",consent_date:"2026-12-20",consent_reference:"Constancia",completed_on:"2026-12-19"}).success).toBe(false);});
 it("no acepta fechas ni horas inválidas",()=>{expect(schemas.time_entries.safeParse({person_id:"00000000-0000-4000-8000-000000000001",work_date:"2026-02-30",start_time:"25:90"}).success).toBe(false);});
 it("conserva las horas sobre el límite y señala el exceso",()=>{expect(overtime(2027,100,10)).toEqual({double:9,triple:1,total:2100,exceeded:false});expect(overtime(2027,100,14)).toEqual({double:9,triple:5,total:3300,exceeded:true});expect(overtime(2030,100,12).total).toBe(2400);expect(()=>overtime(2026,100,10)).toThrow();});
 it("exporta CSV sin activar fórmulas de hojas de cálculo",()=>{expect(csvCell('=1+1')).toBe('"\'=1+1"');expect(csvCell('A,"B"')).toBe('"A,""B"""');});
});
describe("AURORA: acceso exclusivo de Aurora",()=>{
 beforeEach(()=>{vi.clearAllMocks();auth.mockResolvedValue({email:"Aurora",workspace_id:"90000000-0000-4000-8000-000000000001",account_id:null,role:"aurora",name:"Aurora"});});
 it("requiere sesión, no acepta un correo enviado por el cliente",async()=>{auth.mockResolvedValue(null);const r=await requireAurora(new NextRequest("https://aria.jjcrm27.com/api/aurora/candidates",{headers:{"x-user-email":"qa@example.invalid"}}));expect(r.ok).toBe(false);if(!r.ok)expect(r.res.status).toBe(401);});
 it("no acepta cookies de ARIA como sesión de Aurora",async()=>{auth.mockResolvedValue(null);const r=await requireAurora(new NextRequest("https://aria.jjcrm27.com/api/aurora/documents",{headers:{cookie:"__Host-aria_session=sesion_de_aria"}}));expect(r.ok).toBe(false);expect(auth).toHaveBeenCalledWith(undefined);});
 it("permite el dominio dedicado y bloquea otros orígenes",async()=>{expect(auroraOriginAllowed("https://aurora.jjcrm27.com")).toBe(true);expect(auroraOriginAllowed("https://aurora.jjcrm27.com.evil.example")).toBe(false);const r=await requireAurora(new NextRequest("https://aurora.jjcrm27.com/api/aurora/candidates",{method:"POST",headers:{origin:"https://untrusted.example"}}));expect(r.ok).toBe(false);});
 it("permite guardar con sesión y origen legítimos",async()=>{const r=await requireAurora(new NextRequest("https://aurora.jjcrm27.com/api/aurora/candidates",{method:"POST",headers:{origin:"https://aurora.jjcrm27.com"}}));expect(r.ok).toBe(true);});
});
