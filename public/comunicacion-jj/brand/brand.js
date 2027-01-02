(() => {
  const base = new URL('.', document.currentScript.src);
  function mark() {
    const home = document.querySelector('#jj-mast > a:is(.brand,.timon-brand),header a.timon-brand,header a.brand');
    if (!home || document.getElementById('tf-avatar')) return;
    const avatar = new Image(52, 52);
    avatar.id = 'tf-avatar';
    avatar.alt = '';
    avatar.src = new URL('logo.png', base);
    home.prepend(avatar);
    const signature = document.createElement('div');
    signature.id = 'tf-signature';
    const mascot = new Image(84, 143);
    mascot.alt = 'Mapache de Timón Face';
    mascot.loading = 'lazy';
    mascot.src = new URL('mapache.webp', base);
    const back = document.createElement('a');
    back.href = base.hostname === 'timonface.com' ? '/' : new URL('../', base);
    back.textContent = 'Volver al inicio';
    signature.append(mascot, back);
    const footer = document.querySelector('body > footer');
    if (footer) footer.before(signature);
    else document.body.append(signature);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mark, {once:true});
  else mark();
})();
