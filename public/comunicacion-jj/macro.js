(()=>{
const root=document.querySelector('.jj-macro');
if(!root)return;
const frame=root.querySelector('.jj-photo'),photo=frame.querySelector('img'),buttons=root.querySelectorAll('[data-position]'),note=root.querySelector('output');
function select(b){
 const p=Number(b.dataset.position);
 frame.style.setProperty('--spot',p+'%');
 frame.classList.toggle('closeup',p!==0);
 buttons.forEach(t=>t.setAttribute('aria-pressed',String(b===t)));
 note.textContent=b.dataset.tip;
}
buttons.forEach(b=>b.onclick=()=>select(b));
const dialog=root.querySelector('dialog'),expand=root.querySelector('.jj-expand');
expand.onclick=()=>{dialog.showModal();dialog.querySelector('button').focus()};
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
dialog.addEventListener('close',()=>expand.focus());
photo.addEventListener('error',()=>{frame.hidden=true;expand.hidden=true;buttons.forEach(b=>b.hidden=true)});
})();