// Las reseñas siguen viviendo en compartir.js. También se pueden compartir como enlaces directos.
(() => {
  "use strict";
  const header = document.querySelector("body > header");
  const brand = header?.querySelector(".timon-brand, .brand");
  if (!brand || document.getElementById("jj-mast")) return;
  const base = "/comunicacion-jj";
  const guide = document.getElementById("jj-guide");
  const discover = document.getElementById("jj-discover");
  const actions = document.getElementById("jj-actions") || document.createElement("div");
  const mast = document.createElement("div");
  mast.id = "jj-mast";
  const shortcuts = document.createElement("div");
  shortcuts.id = "jj-shortcuts";
  shortcuts.setAttribute("role", "navigation");
  shortcuts.setAttribute("aria-label", "Guías por asistente de IA");
  const link = (href, label) => {
    const a = document.createElement("a");
    a.href = href;
    a.textContent = label;
    return a;
  };
  const platforms = [
    ["chatgpt","ChatGPT"], ["gemini","Gemini"], ["claude","Claude"],
    ["deepseek","DeepSeek"], ["perplexity","Perplexity"], ["copilot","Copilot 365","Microsoft 365 Copilot"],
    ["notebooklm","Notebook","Gemini Notebook"], ["huggingface","Hugging Face"],
    ["mistral","Mistral Vibe"], ["firefly","Firefly","Adobe Firefly"],
    ["grok","Grok"], ["meta","Meta AI"], ["elevenlabs","ElevenLabs"], ["gamma","Gamma"]
  ];
  // Derivar selecciones de la guía activa por logo, sin depender del orden editorial.
  const entries = new Map(platforms.map(([id, short, name]) => [id, {short, name: name || short}]));
  const choices = new Map();
  for (const button of guide?.querySelectorAll("#jj-ais button") || []) {
    const id = button.querySelector("img")?.src.split("/").pop().split(".")[0];
    if (!id || !/^[a-z0-9-]+$/.test(id)) continue;
    const name = button.querySelector("span")?.firstChild?.textContent || id;
    if (!entries.has(id)) entries.set(id, {short: name, name});
    choices.set(id, button);
  }
  for (const [id, {short, name}] of entries) {
    const a = link(base + "?guia=" + id, "");
    a.setAttribute("aria-label", "Guía de " + name);
    a.title = "Guía de " + name;
    const image = new Image(26, 26);
    image.src = base + "/guia-ia/" + id + ".svg";
    image.alt = "";
    const label = document.createElement("span");
    label.textContent = short;
    a.append(image, label);
    shortcuts.append(a);
    if (discover && choices.has(id)) {
      a.setAttribute("aria-haspopup", "dialog");
      a.addEventListener("click", event => {
        if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || event.button !== 0) return;
        event.preventDefault();
        discover.click();
        choices.get(id).click();
        guide.scrollTop = 0;
      });
    }
  }
  actions.classList.add("jj-mast-actions");
  if (discover) {
    discover.textContent = "Guía de IA";
    const directory = link(base + "/directorio.html", "Directorio");
    directory.title = "Directorio de herramientas y prácticas";
    actions.append(directory);
  } else {
    header.classList.add("jj-practice-head");
    actions.append(link(base + "/lectura.html", "Lectura diaria"), link(base + "?guia=chatgpt", "Guía de IA"));
    const practice = header.querySelector('a[href="directorio.html#guias"]');
    if (practice) practice.textContent = "Prácticas";
  }
  header.prepend(mast);
  mast.append(brand, shortcuts, actions);
})();
