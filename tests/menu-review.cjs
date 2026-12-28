const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {launch} = require('./native-harness.cjs');

(async () => {
  const app = await launch(fs.mkdtempSync(path.join(os.tmpdir(), 'daymark-menu-review-')));
  const page = app.page, errors = [];
  const check = (ok, label) => { if (!ok) errors.push(label); };
  const click = selector => page.locator(selector).click();
  const press = key => page.keyboard.press(key);
  const snapshot = async (selector, name) => {
    if (process.env.DAYMARK_PREVIEWS) await page.locator(selector).screenshot({
      path: path.join(process.env.DAYMARK_PREVIEWS, name+'.png')
    });
  };
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(5000);
  try {
    await page.setViewportSize({width:1280, height:800});
    await page.evaluate(() => mutate(() => {
      C.put(data,selected,{id:uid(),cat:'ms',start:600,end:660,details:'',notes:'storyboard'});
      for (const cat of ['ms','character']) {
        const id=uid();
        data.backlog[id]={id,cat,title:'Pending '+cat,done:false,notes:'',createdDate:selected};
      }
    }));
    await click('#togglerightSidebar');
    check(await page.getByRole('button',{name:'Carry to tomorrow',exact:true}).isVisible(),'carry label');
    for (const id of ['planMenu','dataMenu','viewMenu','settingsMenu','noteMenu']) {
      const menu=page.locator('#'+id);
      await menu.locator('summary').focus();
      await press('ArrowUp');
      check(await menu.evaluate(m => m.open && m.contains(document.activeElement)), id+' keyboard open');
      await press('Tab');
      check(await menu.evaluate(m => !m.open), id+' tab out');
      await press('Escape');
    }
    await click('#togglerightSidebar');
    await click('#toggleleftSidebar');
    await page.locator('#todoFilter').selectOption('character');
    await page.evaluate(() => mutate(() => { data.taskSettings.character={duration:30,archived:true}; }));
    await click('#addBacklog');
    check(await page.locator('#backlogCategory').inputValue()!=='character','archived default');
    await click('#cancelBacklog');
    check(await page.locator('#todoFilter').inputValue()==='character','cancel keeps filter');
    await click('#addBacklog');
    await page.locator('#backlogTitle').fill('New priority');
    await click('#backlogForm [type=submit]');
    check(await page.getByText('New priority',{exact:true}).isVisible(),'new active to-do visible');
    await click('#toggleleftSidebar');

    await click('#searchFilters');
    await page.locator('#searchTask').selectOption('gym');
    await press('Escape');
    await click('#planMenu summary');
    await click('#manageTasks');
    await page.setViewportSize({width:390,height:740});
    const gym=page.locator('#taskRows [data-key=gym]');
    await gym.locator('button').click();
    await gym.locator('select').selectOption('ms');
    check(await page.locator('#taskRows').evaluate(el=>el.scrollWidth<=el.clientWidth),'task row overflow');
    await snapshot('#taskEditor','tasks-narrow');
    await click('#saveTasks');
    await page.setViewportSize({width:1280,height:800});
    check(await page.locator('#searchFilters').textContent()==='Filters','stale filter count');
    check(await page.locator('#searchTask').evaluate(el=>el.selectedIndex===0),'All tasks restored');

    await page.locator('#search').fill('storyboard');
    await page.locator('.searchresult').first().waitFor();
    await click('#searchFilters');
    const taller = await page.addStyleTag({content:'.searchDates label {font-size:24px;line-height:2}'});
    check(await page.evaluate(()=>document.querySelector('.searchDates').getBoundingClientRect().bottom
      <= $('searchResults').getBoundingClientRect().top),'filters overlap results');
    await taller.evaluate(el=>el.remove());
    await snapshot('.searchPanel','search-panel');
    // Select a visible hit in the same tick that a replacement search is queued.
    await page.evaluate(()=>{
      $('searchType').dispatchEvent(new Event('change',{bubbles:true}));
      document.querySelector('.searchresult').click();
    });
    await page.locator('#editor').waitFor();
    await page.waitForTimeout(300);
    check(await page.locator('#searchResults').isHidden()
      && await page.locator('.searchDates').isHidden(),'result failed to dismiss queued searches');
    await press('Escape');
    await click('header h1');
    // Finish a failed search after the user has already left and started a new one.
    const current=await page.evaluate(async()=>{
      const original=flush;
      let reject;
      let stale;
      try {
        flush=()=>new Promise((_,fail)=>{ reject=fail; });
        stale=search();
        $('search').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
      } finally { flush=original; }
      await search();
      reject(new Error('stale search'));
      await stale;
      return !!document.querySelector('.searchresult');
    });
    check(current,'stale error replaced newer results');
    await click('header h1');
    for(const selector of ['.block','.month-event']){
      if(selector==='.month-event')await click('#monthView');
      const block=page.locator(selector).first();
      await block.focus();
      await press('Shift+F10');
      await page.locator('#blockContextMenu').waitFor();
      await press('Escape');
      check(await block.evaluate(el=>el===document.activeElement),selector+' escape focus');
    }
    const [tray]=await Promise.all([
      app.context.waitForEvent('page'),
      page.evaluate(()=>window.desktop.openTray())
    ]);
    await tray.locator('.task').first().waitFor();
    for (const theme of ['light','gray','blue','pink','red','dark','charcoal']) {
      await page.evaluate(theme=>window.desktop.setTheme(theme),theme);
      for(const [tab,selector] of [[page,'.month-event'],[tray,'.task']]){
        await tab.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
        const target=tab.locator(selector).first();
        const colors=()=>target.evaluate(el=>{
          const style=getComputedStyle(el);
          return style.backgroundColor+' '+style.borderLeftColor;
        });
        await tab.mouse.move(1,1);
        const before=await colors();
        await target.hover();
        check(before===await colors(),theme+' hover '+selector);
      }
    }
    assert.deepEqual(errors,[]);
    console.log('PASS menu focus, archived filters, task sizing, search dismissal and hover in seven themes');
  } finally { await app.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
