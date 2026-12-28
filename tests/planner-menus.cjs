const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {launch} = require('./native-harness.cjs');

(async () => {
  const app = await launch(fs.mkdtempSync(path.join(os.tmpdir(), 'daymark-menus-')));
  const page = app.page;
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(4500);
  try {
    await page.setViewportSize({width: 1280, height: 800});
    const click = selector => page.locator(selector).click();
    await click('#toggleleftSidebar');
    for (const [task, title] of [['ms','Proofread'],['character','Outline']]) {
      await click('#addBacklog');
      await page.locator('#backlogTitle').fill(title);
      await page.locator('#backlogCategory').selectOption(task);
      await click('#backlogForm [type=submit]');
    }
    await page.locator('#todoFilter').selectOption('character');
    assert.deepEqual(await page.locator('.backlogTitle').allTextContents(), ['Outline']);
    await click('#addBacklog');
    assert.equal(await page.locator('#backlogCategory').inputValue(),'character');
    await click('#cancelBacklog');
    await click('.backlogItem input[type=checkbox]');
    assert.equal(await page.locator('#todoFilter').isHidden(), true);
    assert.deepEqual(await page.locator('.backlogTitle').allTextContents(), ['Proofread']);
    await click('#searchFilters');
    await page.locator('#searchType').selectOption('backlog');
    await click('#clearFilters');
    assert.equal(await page.locator('#searchType').inputValue(), '');
    await page.keyboard.press('Escape');
    await click('#dataMenu summary');
    for (const id of ['export','import','openBackups','autoRestore','calendarExport','clearPlanner']) {
      assert.ok(await page.locator('#'+id).isVisible(), id);
    }
    await click('#calendarExport');
    assert.ok(await page.locator('#icsSave').isVisible());
    await page.keyboard.press('Escape');
    let minimumBorder = Infinity;
    for (const theme of ['light','gray','blue','pink','red','charcoal','dark']) {
      await page.evaluate(theme => window.desktop.setTheme(theme), theme);
      await page.waitForFunction(theme => document.documentElement.dataset.theme === theme, theme);
      await click('#heads button:first-of-type');
      const checks = await page.evaluate(() => {
        function luminance(color) {
          const scale = color.startsWith('color(srgb') ? 1 : 255;
          const [r,g,b] = color.match(/[\d.]+/g).slice(0,3).map(Number).map(v => v/scale)
            .map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4);
          return .2126*r + .7152*g + .0722*b;
        }
        const text = [['.time.hour','.times'],['#actionDate','#dateActions'],['#clearDate','#dateActions'],
          ['#anchorMonth','#anchorMonth'],['#saveDateTemplate','#dateActions'],['#weekView','#weekView']]
          .map(([selector,background]) => {
            const fg = luminance(getComputedStyle(document.querySelector(selector)).color);
            const bg = luminance(getComputedStyle(document.querySelector(background)).backgroundColor);
            return [selector,(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05)];
          });
        const borders = ['#search','#searchFilters','#searchTask','#searchFrom','#entryNotes','#todoFilter','#date'].map(selector=>{
          const style=getComputedStyle(document.querySelector(selector));
          const edge=luminance(style.borderLeftColor);
          const adjacent=[style.backgroundColor,getComputedStyle(selector==='#date'?document.body:document.querySelector('header')).backgroundColor];
          const ratio=Math.min(...adjacent.map(color=>{
            const bg=luminance(color);
            return (Math.max(edge,bg)+.05)/(Math.min(edge,bg)+.05);
          }));
          return [selector,ratio,3];
        });
        return text.concat(borders);
      });
      for (const [selector,ratio,minimum=4.5] of checks) {
        if (minimum===3) minimumBorder=Math.min(minimumBorder,ratio);
        assert.ok(ratio >= minimum, theme+' '+selector+' '+ratio);
      }
      await click('#dateActions .iconClose');
    }
    console.log('Minimum tested control border contrast',minimumBorder.toFixed(2));
    assert.deepEqual(errors, []);
    console.log('PASS direct to-dos, filtering, backups, calendar export and date-menu contrast in seven themes');
  } finally {
    await app.close();
  }
})().catch(error => { console.error(error); process.exitCode=1; });
