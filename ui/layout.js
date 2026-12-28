(function(){
view='week';
// Reparent existing controls: handlers and planner state remain owned by their original modules.
const layoutMain=document.querySelector('main.main'),calendarSection=layoutMain.querySelector(':scope>section'),oldSide=layoutMain.querySelector('aside');
calendarSection.classList.add('calendarSection');
let layoutPrefs={leftOpen:false,rightOpen:false,density:'fit'};
function element(tag,cls,text){let e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e}
function menu(title,id){let d=element('details','appMenu'),s=element('summary',null,title);d.id=id;d.append(s,element('div','menuItems'));d.addEventListener('toggle',()=>{if(d.open)for(let other of document.querySelectorAll('.appMenu'))if(other!==d)other.open=false});return d}
function into(menu,ids){for(let id of ids){let el=$(id);if(el)menu.querySelector('.menuItems').append(el)}}
const header=document.querySelector('header');header.querySelector('p')?.remove();const nav=element('nav','appNav');nav.setAttribute('aria-label','Planner menus');header.append(nav);const planMenu=menu('Plan','planMenu'),dataMenu=menu('Data','dataMenu'),settingsMenu=menu('Settings','settingsMenu');nav.append(planMenu,dataMenu,settingsMenu);let viewMenu=menu('View','viewMenu');nav.insertBefore(viewMenu,settingsMenu);let densityLabel=element('label',null,'Calendar density');let density=document.createElement('select');density.id='calendarDensity';density.setAttribute('aria-label','Calendar density');for(let [key,title]of [['fit','Fit to window'],['compact','Compact'],['balanced','Balanced'],['spacious','Spacious']])density.add(new Option(title,key));densityLabel.append(density);viewMenu.querySelector('.menuItems').append(densityLabel);density.onchange=()=>{layoutPrefs.density=density.value;applyLayout();saveLayout()};

function group(menu,ids){
  const list=menu.querySelector('.menuItems');
  if(list.children.length)list.append(element('hr'));
  into(menu,ids);
}
$('taskTray').textContent='Task tray';
$('previous').textContent='Copy previous day';
$('export').textContent='Save a backup';
$('import').textContent='Restore or merge…';
$('clearPlanner').textContent='Clear planner…';
$('add').textContent='New time block';
$('add').setAttribute('aria-label','New time block');
group(planMenu,['add','taskTray','manageTasks']);
group(planMenu,['dayTemplates','previous','recurringList']);
group(planMenu,['undo','redo']);
group(dataMenu,['importCalendar','csv']);

const preferencesDialog=element('dialog');preferencesDialog.id='preferencesDialog';preferencesDialog.append(element('h2',null,'Settings'));let appearanceLabel=document.querySelector('.appearanceLabel');preferencesDialog.append(appearanceLabel,$('themeSelect'));let hoursPanel=$('workingDays').closest('.panel');preferencesDialog.append(hoursPanel);hoursPanel.querySelector('.hours').before(element('h3',null,'Displayed hours'));hoursPanel.append(hoursPanel.querySelector('#daysOff'));let closeSettings=element('button',null,'Done');closeSettings.onclick=()=>preferencesDialog.close();preferencesDialog.append(closeSettings);document.body.append(preferencesDialog);let openSettings=element('button',null,'Appearance & hours');openSettings.id='openSettings';openSettings.onclick=()=>preferencesDialog.showModal();settingsMenu.querySelector('.menuItems').append(openSettings);closeSettings.className='primary';
const top=element('div','calendarTop');top.append(document.querySelector('.toolbar'));header.insertBefore(document.querySelector('.searchbox'),nav);layoutMain.prepend(top);let toolbar=top.querySelector('.toolbar'),toggles=element('div','actions sidebarToggles');toolbar.insertBefore(toggles,$('currentTime'));top.append($('selectionActions'));
for(const [action,title] of [['anchorWeek','Week starting on selected date'],['anchorMonth','Month starting on selected date']]){
  const item=element('button',null,title);item.onclick=()=>{viewMenu.open=false;$(action).click()};viewMenu.querySelector('.menuItems').append(item);
}
const left=element('aside','leftSidebar'),right=element('aside','rightSidebar');left.id='leftSidebar';right.id='rightSidebar';left.setAttribute('aria-label','To-dos');right.setAttribute('aria-label','Daily notes');left.append($('backlogList').closest('.panel'));right.append($('dailyNotesPanel'));layoutMain.append(left,right);
for(let [key,id,title]of [['leftOpen','leftSidebar','Tasks'],['rightOpen','rightSidebar','Notes']]){let button=element('button',null,title);button.id='toggle'+id;button.setAttribute('aria-controls',id);button.onclick=()=>{layoutPrefs[key]=!layoutPrefs[key];applyLayout();saveLayout()};toggles.append(button)}
const searchDates=document.querySelector('.searchDates'),filterToggle=element('button',null,'Filters');filterToggle.id='searchFilters';filterToggle.setAttribute('aria-expanded','false');searchDates.append($('searchType').closest('.actions'));searchDates.hidden=true;function setFilters(show){
  searchDates.hidden=!show;
  filterToggle.setAttribute('aria-expanded',String(show));
}
filterToggle.onclick=()=>setFilters(searchDates.hidden);
const clearFilters=element('button',null,'Clear filters');
clearFilters.id='clearFilters';
clearFilters.onclick=()=>{
  for(const id of ['searchFrom','searchTo','searchType','searchTask'])$(id).value='';
  updateFilterCount();
  queueSearch();
};
function updateFilterCount(){
  const count=['searchFrom','searchTo','searchType','searchTask'].filter(id=>$(id).value).length;
  filterToggle.textContent=count?'Filters · '+count:'Filters';
}
searchDates.addEventListener('change',updateFilterCount);
searchDates.append(clearFilters);
document.addEventListener('click',event=>{
  if(event.target.closest('.searchbox'))return;
  setFilters(false);
  $('searchResults').hidden=true;
  clearTimeout(searchTimer);
  searchVersion++;
});
$('search').addEventListener('focus',queueSearch);
$('search').addEventListener('input',()=>setFilters(false));
$('search').closest('.searchbox').addEventListener('keydown',event=>{
  if(event.key==='Escape'){
    setFilters(false);
    $('searchResults').hidden=true;
    clearTimeout(searchTimer);
    searchVersion++;
  }
});
$('search').after(filterToggle);$('search').placeholder='Search your planner…';
const noteTools=$('dailyNotesPanel').querySelector('.noteTools'),noteMenu=menu('More','noteMenu');noteTools.append(noteMenu);for(let action of ['pop','export','calendar','import']){let button=noteTools.querySelector('[data-action='+action+']');noteMenu.querySelector('.menuItems').append(button)}
const calendarExport=element('button',null,'Export calendar (.ics)');
calendarExport.id='calendarExport';
calendarExport.onclick=()=>$('dailyNotesPanel').querySelector('[data-action=calendar]').click();
$('csv').before(calendarExport);
group(dataMenu,['export','import','autoRestore','openBackups','reviewDamagedNotes']);
group(dataMenu,['clearPlanner']);
oldSide.remove();
let noteCount=element('span','noteCount');$('dailyNotesPanel').querySelector('h2').append(noteCount);const oldRenderNotes=window.renderDailyNotes;window.renderDailyNotes=()=>{oldRenderNotes();const count=data.days[selected]?.dailyNotes?.length||0;noteCount.textContent=count?' · '+count:''};
const status=element('footer','statusBar');status.setAttribute('aria-label','Save and backup status');status.append($('saveState'),$('retrySave'));let backupIndicator=element('button',null,'Backup: waiting for confirmation');backupIndicator.id='backupIndicator';backupIndicator.onclick=()=>$('autoRestore').click();status.append(backupIndicator);document.body.append(status);window.desktop.onBackupStatus(s=>{backupIndicator.textContent=(s.lastConfirmed?'Backup confirmed '+new Date(s.lastConfirmed).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'Backup: not yet confirmed')+(s.error?' · Warning: '+s.error:'');backupIndicator.classList.toggle('error',!!s.error)});header.querySelector(':scope>div:nth-child(2)')?.remove();

const help=element('dialog');
help.id='calendarHelp';
help.innerHTML=`<h2>Calendar shortcuts</h2>
  <dl><dt>Schedule</dt><dd>Click a time or drag to choose a duration. Drag a to-do or task from the tray onto the calendar.</dd>
  <dt>Move or copy</dt><dd>Drag the middle to move a block. Drag the top or bottom to resize it. In Week, drag a side to copy it across days.</dd>
  <dt>Select several</dt><dd>Hold Shift and click or drag over blocks. Repeat to deselect.</dd>
  <dt>Templates</dt><dd>Click a date heading to save or apply a schedule.</dd>
  <dt>Reminders</dt><dd>Turn on Notify me in a block. Closing the window keeps reminders in the tray. Quit stops them.</dd></dl>
  <form method="dialog"><button class="primary">Done</button></form>`;
document.body.append(help);
calendarSection.querySelector(':scope>.hint')?.remove();
const helpButton=element('button',null,'Calendar shortcuts');
helpButton.id='showHelp';
helpButton.onclick=()=>help.showModal();
settingsMenu.querySelector('.menuItems').append(helpButton);
const shortcutKeys={add:'N',undo:'Ctrl Z',redo:'Ctrl Y'};
for(const [id,key] of Object.entries(shortcutKeys)){const hint=element('kbd',null,key);hint.setAttribute('aria-hidden','true');$(id).append(hint)}
for(const menu of document.querySelectorAll('.appMenu')){
  menu.addEventListener('keydown',event=>{
    if(!['ArrowDown','ArrowUp'].includes(event.key)||event.target.matches('select,input'))return;
    event.preventDefault();
    menu.open=true;
    const items=[...menu.querySelectorAll('button:enabled:not([hidden]),select')];
    const index=items.indexOf(document.activeElement);
    const next=event.key==='ArrowDown'?index+1:index<=0?items.length-1:index-1;
    items[next%items.length]?.focus();
  });
}
function applyLayout(){density.value=layoutPrefs.density;left.hidden=!layoutPrefs.leftOpen;right.hidden=!layoutPrefs.rightOpen;layoutMain.classList.toggle('leftClosed',!layoutPrefs.leftOpen);layoutMain.classList.toggle('rightClosed',!layoutPrefs.rightOpen);$('toggleleftSidebar').setAttribute('aria-expanded',String(layoutPrefs.leftOpen));$('togglerightSidebar').setAttribute('aria-expanded',String(layoutPrefs.rightOpen));setCalendarDensity(layoutPrefs.density)}
window.addEventListener('resize',()=>{if(layoutPrefs.density==='fit')setCalendarDensity('fit')});
window.openNotesSidebar=()=>{layoutPrefs.rightOpen=true;applyLayout();saveLayout()};
async function saveLayout(){let saved=await window.desktop.setLayout(layoutPrefs);if(saved.error)notify('Layout preference could not be saved: '+saved.error)}
window.desktop.getLayout().then(value=>{if(value.error){notify(value.error);return}layoutPrefs=value;applyLayout()});applyLayout();
document.addEventListener('click',e=>{for(let d of document.querySelectorAll('.appMenu'))if(!d.contains(e.target)||e.target.closest('button'))d.open=false});document.addEventListener('keydown',e=>{if(e.key==='Escape')for(let d of document.querySelectorAll('.appMenu'))if(d.open){d.open=false;d.querySelector('summary').focus()}});

})();
