document.querySelectorAll('.exercise').forEach(section=>{
const out=section.querySelector('output');
section.querySelectorAll('button').forEach(b=>b.onclick=()=>{
section.querySelectorAll('button').forEach(t=>t.setAttribute('aria-pressed',String(t===b)));
out.textContent=(b.dataset.ok==='true'?'Correcto. ':'Revisa tu respuesta. ')+section.dataset.why;
})
});