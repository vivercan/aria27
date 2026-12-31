// node scripts/timon-filas.cjs — requiere @playwright/test y Chromium
async function run() {
const { chromium } = await import('playwright');
const fs = await import('node:fs');
const path = await import('node:path');
const { default: assert } = await import('node:assert/strict');
const root = path.resolve(__dirname, '../public');
const sections = {
  index: '#entries .edition-group, #entries:not(.all-editions)',
  noticias: '#titulares', herramientas: '#lista .grid',
  skills: '#skills', archivo: '#semanas .week', lectura: '#feed .grid'
};

async function checkGuide(page,width) {
  const guide = page.locator('#jj-guide');
  const mode = n => guide.locator('.jj-modes button').nth(n).click();
  if(width<=700){
    await page.locator('#jj-phone-tools').getByRole('button',{name:'Guía IA',exact:true}).click();
  }else await page.locator('#jj-discover').click();
  await guide.waitFor({state:'visible'});
  await mode(1);
  const cards = guide.locator('.jj-match section');
  assert.equal(await cards.count(),13);
  assert.equal(await cards.locator('img[src*="huggingface"]').count(),0);
  assert.equal(await guide.locator('.jj-review').isVisible(),false);
  for(const [task,money,level,count] of [['desarrollo','free','dev',1],['desarrollo','free','start',0],['equipo','paid','start',1],['imagen','free','start',2]]){
    await guide.locator('#jj-task').selectOption(task);
    await guide.locator('#jj-money').selectOption(money);
    await guide.locator('#jj-level').selectOption(level);
    assert.equal(await cards.count(),count,[width,task,money,level].join(' '));
    assert.ok(await guide.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  }
  await cards.first().locator('button').click();
  assert.match(await guide.locator('.jj-review').innerText(),/Adobe Firefly/);
  assert.match(await guide.locator('.jj-send').last().getAttribute('href'),/guia%3Dfirefly/);
  await mode(2);
  assert.equal(await guide.locator('.jj-rank').count(),10);
  assert.equal(await guide.locator('.jj-growth a').count(),7);
  await mode(0);
  const ids=new Set(),sources=new Set();
  for(let i=0;i<13;i++){
    if(await guide.locator('#jj-picker').isVisible())await guide.locator('#jj-picker').click();
    await guide.locator('.jj-options button').nth(i).click();
    assert.ok((await guide.locator('.jj-actions-start a').getAttribute('href')).startsWith('https://'));
    assert.ok((await guide.locator('.jj-check').innerText()).length>40);
    await guide.locator('.jj-actions-start button').click();
    const feedback = guide.locator('.jj-actions-start button');
    await feedback.filter({hasText:/Copiado|seleccionado/}).waitFor({state:'visible',timeout:5000});
    assert.match(await feedback.innerText(),/Copiado|seleccionado/);
    if((await feedback.innerText()).includes('seleccionado')){
      assert.equal(await page.evaluate(()=>window.getSelection().toString()),await guide.locator('.jj-example blockquote').innerText());
    }
    const link=await guide.locator('.jj-links a').first().getAttribute('href');
    assert.equal(new URL(link).protocol,'https:');
    sources.add(link);
    const img=guide.locator('.jj-options img').nth(i);
    await img.evaluate(el=>el.decode());
    ids.add(await img.getAttribute('src'));
    assert.ok(await guide.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  }
  assert.equal(ids.size,13);
  assert.equal(sources.size,13);
  const destinations=await guide.locator("a").evaluateAll(links=>links.map(a=>a.href));
  for(const href of destinations){
    const url=new URL(href);
    if(url.hostname==='localhost')assert.ok(fs.existsSync(path.resolve(root,'.'+url.pathname)),href);
    else assert.equal(url.protocol,'https:');
  }
  await page.keyboard.press('Escape');
  assert.equal(await guide.isVisible(),false);
}

async function measure(page, selector, label) {
  const result = await page.evaluate(selector => {
    const holes = [];
    let rows = 0;
    for (const box of document.querySelectorAll(selector)) {
      const ends = new Map();
      for (const card of box.querySelectorAll(':scope > article:not([hidden])')) {
        const rect = card.getBoundingClientRect();
        if (rect.width) ends.set(Math.round(rect.top), rect.right);
      }
      const right = box.getBoundingClientRect().left + box.clientLeft + box.clientWidth -
        parseFloat(getComputedStyle(box).paddingRight);
      for (const [top, end] of ends) {
        rows++;
        if (Math.abs(right - end) > 3) holes.push({ top, gap: Math.round(right - end) });
      }
    }
    return { rows, holes, overflow: document.documentElement.scrollWidth > innerWidth };
  }, selector);
  assert.ok(result.rows, label + ': faltan tarjetas');
  assert.deepEqual(result.holes, [], label);
  assert.equal(result.overflow, false, label);
  return result.rows;
}


  const browser = await chromium.launch(process.env.JJ_CHROME ? {channel:'chrome'} : {});
  let count = 0;
  try {
    for (const width of [2048, 1366, 1100, 768, 640, 390, 320]) {
      const page = await browser.newPage({ viewport: {width, height: 1000} });
      await page.route('**/*', route => {
        const u = new URL(route.request().url());
        const file = path.resolve(root, '.' + u.pathname);
        if (u.hostname !== 'localhost' || !file.startsWith(root + path.sep) ||
            !fs.existsSync(file)) return route.abort();
        return route.fulfill({path:file});
      });
      for (const [name, selector] of Object.entries(sections)) {
        await page.goto('http://localhost/comunicacion-jj/' + name + '.html');
        await page.locator('article').first().waitFor({state:'visible'});
        await page.evaluate(() => document.fonts.ready);
        const label = name + ' ' + width;
        count += await measure(page, selector, label);
        if(name==='index'||name==='noticias'){
          const duplicates=await page.evaluate(selector=>{
            const seen=new Set(),bad=[];
            for(const card of document.querySelectorAll(selector+' article')){
              const cover=card.querySelector('.reader-visual');
              const src=cover?.querySelector('img')?.getAttribute('src')||cover?.querySelector('video')?.getAttribute('poster')||cover?.querySelector("svg")?.outerHTML;
              if(!src||src.startsWith('data:'))continue;
              if(seen.has(src))bad.push(src);
              seen.add(src);
            }
            return bad;
          },name==='index'?'#entries':'#titulares');
          assert.deepEqual(duplicates,[],label+' imágenes repetidas: '+duplicates.slice(0,3));
        }
        if (name === 'skills') {
          const search = page.locator('#skill-buscar');
          await search.fill('pruebas omitidas');
          const row = page.locator('#constraint-driven-development');
          await row.waitFor({state:'visible',timeout:8000});
          const href = await row.locator('a.download').getAttribute('href');
          assert.equal(href, '/jj-skills/constraint-driven-development.zip');
          const { createHash } = await import('node:crypto');
          const digest = createHash('sha256').update(fs.readFileSync(path.join(root,href))).digest('hex');
          assert.equal(digest,'efcc9c32b11f94467f373f7df604df7640d64f9ad898040868af7670a9ff2c3d');
          await row.locator('.jj-zoom img').evaluate(el=>el.decode());
          assert.match(await page.locator('#skill-total').innerText(),/1 visible$/);
          const preview = row.locator('.jj-zoom img');
          const beforeWidth = (await preview.boundingBox()).width;
          await preview.click();
          const enlarged = page.locator('#jj-picture img');
          await enlarged.evaluate(el=>el.decode());
          assert.ok((await enlarged.boundingBox()).width>beforeWidth);
          await page.locator('#jj-picture button').click();
          await row.locator('details summary').first().click();
          assert.ok((await row.locator('.detalle').first().boundingBox()).width<800);
          assert.match(await row.innerText(),/0\.6\.21/);
          assert.ok(await row.locator('.detalle p').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=16));
          if(width<=390)assert.ok((await row.locator('.jj-zoom').boundingBox()).width>=228);
          if(width<=700){
            await page.locator('#jj-phone-nav button').click();
            await page.locator('#jj-phone-menu a[href$="/lectura.html"]').click();
          }else await page.locator('#jj-actions a[href="lectura.html"]').click();
          await page.waitForURL('**/lectura.html');
          await page.goBack();
          await row.locator('details[open]').waitFor({state:'visible',timeout:8000});
          assert.equal(await page.locator('#skill-buscar').inputValue(),'pruebas omitidas');
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
        }
        if(name==='archivo'){
          const query=page.locator('#consulta');
          await query.fill('zzsinresultadoszz');
          assert.equal(await page.locator('#total').innerText(),'Sin resultados');
          assert.equal(await page.locator('#archivo-todos').isVisible(),false);
          await query.fill('robotica');
          assert.doesNotMatch(await page.locator('#total').innerText(),/\b1 (novedades|semanas)\b/);
          await query.fill('');
        }
        if (name === 'index') {
          await checkGuide(page,width);
          for (const value of ['A','B','C','D']) {
            await page.locator('#level').evaluate((el, v) => {
              el.value = v;
              el.dispatchEvent(new Event('change', {bubbles: true}));
            }, value);
            if (await page.locator('#entries article').count())
              count += await measure(page, selector, label + ' ' + value);
          }
        }
      }
      console.log(width, count);
      await page.close();
    }
  } finally { await browser.close(); }
}
run().catch(e => {console.error(e);process.exitCode=1});
