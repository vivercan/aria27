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
        if (name === 'index') {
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
