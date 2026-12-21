export default function AuroraEntryLink() {
  return <a href="/aurora-rh" aria-label="Abrir Aurora Recursos Humanos · Ingenio con alas"
    className="flex items-center gap-2.5 rounded-full transition-all hover:brightness-95 hover:scale-[1.03]"
    style={{ padding: "8px 18px 8px 12px", background: "#ffffff", border: "1px solid rgba(255,255,255,0.9)", textDecoration: "none", boxShadow: "0 12px 30px rgba(0,0,0,0.35)", color: "#0b1f3a", minHeight: 46 }}>
    <img src="/aurora-rh/colibri.png" alt="" width={41} height={36} style={{ objectFit: "contain", flexShrink: 0 }} />
    <span style={{ display: "block", lineHeight: 1.15 }}>
      <span style={{ display: "block", fontSize: 14, fontWeight: 800 }}>Aurora <span style={{ color: "#245eb0" }}>Recursos</span></span>
      <span style={{ display: "block", marginTop: 4, fontSize: 8, fontWeight: 700, letterSpacing: "0.15em", color: "#47627e" }}>INGENIO CON ALAS</span>
    </span>
  </a>;
}
