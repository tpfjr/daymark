function clockValue(minutes){return String(Math.floor(minutes%1440/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')}
let backupWarning=null;let rowPixels=16,fitCalendar=false;
function setCalendarDensity(value){fitCalendar=value==='fit';document.documentElement.dataset.fit=String(fitCalendar);let old=rowPixels,scroll=$('scroll'),anchor=scroll.scrollTop/old;rowPixels={compact:12,balanced:16,spacious:24}[value]||16;document.documentElement.style.setProperty('--row-height',rowPixels+'px');render();scroll.scrollTop=anchor*rowPixels}

window.desktop.onBackupStatus?.(status=>{backupWarning=status.error;if(loaded&&!saving&&persisted===revision)$('saveState').textContent=backupWarning?'Saved; automatic backup failed: '+backupWarning+' — retrying shortly':'Saved on this computer'});
const $=id=>document.getElementById(id),C=PlannerCore;Immer.enablePatches();Immer.setAutoFreeze(false);
const time=m=>`${Math.floor(m/60)%12||12}:${String(m%60).padStart(2,'0')} ${Math.floor(m/60)%24<12?'AM':'PM'}${m===1440?' (+1 day)':''}`;
const duration=m=>`${Math.floor(m/60)}h${m%60?' '+m%60+'m':''}`,uid=()=>crypto.randomUUID(),pale=c=>'#'+[1,3,5].map(i=>Math.round(parseInt(c.slice(i,i+2),16)*.15+255*.85).toString(16).padStart(2,'0')).join('');
let data=C.fresh(),history=[],redoHistory=[],view='day',selected=C.dateKey(),editing=null,editingDate=null,gesture=null,burst=null,saveTimer,searchTimer,revision=0,persisted=0,saving=null,loaded=false,importData=null,searchVersion=0,taskDraft=null;
let rangeAnchor=null,anchorDay=null;
function startRange(date){rangeAnchor=date;anchorDay=Number(date.slice(-2))}
function visibleRange(){
 if(view==='day')return [selected];
 if(!rangeAnchor)return view==='month'?C.monthDates(selected):C.week(selected);
 let length=view==='week'?7:C.monthDates(rangeAnchor).length;
 if(view==='month'){const after=C.shiftMonth(rangeAnchor,1,anchorDay);if(after>rangeAnchor)length=Math.round((Date.parse(after)-Date.parse(rangeAnchor))/86400000)}
 return Array.from({length},(_,i)=>C.shift(rangeAnchor,i)).filter(C.isDate);
}
const daysVisible=visibleRange,day=date=>data.days[date]??=C.emptyDay();
function notify(message){$('toast').textContent=message;$('toast').style.display='block';clearTimeout(notify.timer);notify.timer=setTimeout(()=>$('toast').style.display='none',5000)}
let dirtyDays=new Map(),metaRevision=0,saveRetry,retryCount=0,templateCache=null,templateIndex=new Map(),templateByDay=new Map();
function rememberTemplates(date){for(let [key,n]of templateByDay.get(date)||[]){let t=templateIndex.get(key);if(t){t.count-=n;if(t.count<=0)templateIndex.delete(key)}}let counts=new Map();for(let b of data.days[date]?.blocks||[]){let details=b.imported?b.details:'';let key=JSON.stringify([b.cat,details]);counts.set(key,(counts.get(key)||0)+1);let item=templateIndex.get(key)||{cat:b.cat,details,count:0};item.count++;if(b.imported)item.imported=true;templateIndex.set(key,item)}templateByDay.set(date,counts);templateCache=null}
function indexTemplates(){templateIndex.clear();templateByDay.clear();for(let date of Object.keys(data.days))rememberTemplates(date)}
function dirty(patches,debounce=false){revision++;for(let p of patches){if(!p.path.length||p.path[0]==='days'&&p.path.length===1){for(let date of new Set([...Object.keys(data.days),...templateByDay.keys()]))dirtyDays.set(date,revision);metaRevision=revision;indexTemplates()}else if(p.path[0]==='days'){let date=p.path[1];dirtyDays.set(date,revision);if(p.path.length===2||p.path[2]==='blocks')rememberTemplates(date)}else{metaRevision=revision;if(['categories','taskSettings','backlog'].includes(p.path[0]))templateCache=null}}$('saveState').textContent='Saving…';clearTimeout(saveTimer);clearTimeout(saveRetry);if(debounce)saveTimer=setTimeout(()=>{burst=null;flush().catch(()=>{})},500);else flush().catch(()=>{})}
async function flush(){clearTimeout(saveTimer);clearTimeout(saveRetry);if(!loaded)return;if(saving){await saving;if(persisted<revision)return flush();return}if(persisted===revision)return;saving=(async()=>{while(persisted<revision){let version=revision,payload={days:{}};for(let [date,v]of dirtyDays)if(v<=version)payload.days[date]=data.days[date]||null;if(data.version<10&&C.requiredVersion({days:payload.days,recurrences:metaRevision?data.recurrences:[],dayTemplates:metaRevision?data.dayTemplates:{}})===10){data={...data,version:10};metaRevision=version}if(metaRevision){let {days,...meta}=data;payload.meta=meta}let result=await window.desktop.patch(payload);if(result.result)backupWarning=result.result.backupWarning||null;if(result.error)throw Object.assign(Error(result.error),{code:result.code});for(let [date,v]of dirtyDays)if(v<=version)dirtyDays.delete(date);if(metaRevision<=version)metaRevision=0;persisted=version}retryCount=0;$('retrySave').hidden=true;$('saveState').textContent=backupWarning?'Saved; automatic backup failed: '+backupWarning+' — retrying shortly':'Saved on this computer'})();try{await saving}catch(e){$('retrySave').hidden=false;if(e.code==='VALIDATION'||e.code==='NEWER_VERSION'){$('saveState').textContent='Save rejected: '+e.message+' Undo or correct the change, or export a backup. Automatic retries stopped.'}else{let seconds=Math.min(30,2**Math.min(++retryCount,5));$('saveState').textContent='Save failed: '+e.message+' — retrying in '+seconds+'s';saveRetry=setTimeout(()=>flush().catch(()=>{}),seconds*1000)}throw e}finally{saving=null}if(persisted<revision)return flush()}
function endBurst(){burst=null;clearTimeout(saveTimer);flush().catch(()=>{})}
function change(fn,group=null,debounce=false){let base=data,next,patches,inverse;try{[next,patches,inverse]=Immer.produceWithPatches(base,draft=>{data=draft;fn();if(data!==draft)return data})}finally{data=base}data=next;if(!patches.length)return false;redoHistory=[];if(group&&burst===group&&history.length){let previous=history.at(-1);for(let p of inverse)if(!previous.some(old=>old.path.length<=p.path.length&&old.path.every((v,i)=>v===p.path[i])))previous.unshift(p)}else{history.push(inverse);if(history.length>30)history.shift()}burst=group;$('undo').disabled=false;dirty(patches,debounce);return true}
function mutate(fn){burst=null;let changed=change(fn);render();return changed}
function undo(){clearTimeout(saveTimer);burst=null;if(!history.length)return;let inverse=history.pop();let [next,,forward]=Immer.produceWithPatches(data,draft=>Immer.applyPatches(draft,inverse));data=next;redoHistory.push(forward);dirty(inverse);render();notify('Last planner change undone')}
function redo(){clearTimeout(saveTimer);burst=null;if(!redoHistory.length)return;let forward=redoHistory.pop();let [next,,inverse]=Immer.produceWithPatches(data,draft=>Immer.applyPatches(draft,forward));data=next;history.push(inverse);dirty(forward);render();notify('Planner change redone')}
function textEdit(key,fn){change(fn,key,true)}
function nativeUndoContext(){return !!document.querySelector('dialog[open]')||!!document.activeElement?.matches('input,textarea,select,[contenteditable=true]')}
function undoPlannerOrText(){if(nativeUndoContext())window.desktop.nativeUndo();else undo()}
function focusBlock(date,id){let el=[...document.querySelectorAll('.block')].find(el=>el.dataset.id===id&&el.closest('.lane').dataset.date===date);if(el){el.focus({preventScroll:true});el.scrollIntoView?.({block:'nearest',inline:'nearest'})}}
function activeTasks(){return Object.keys(data.categories).filter(k=>!data.taskSettings[k]?.archived&&!(k==='other'&&data.categories[k][0]==='Other'))}
function taskDuration(k){return data.taskSettings[k]?.duration||30}
function taskOptions(current){$('kind').replaceChildren();for(let k of Object.keys(data.categories)){if(!activeTasks().includes(k)&&k!==current)continue;$('kind').add(new Option(data.categories[k][0]+(data.taskSettings[k]?.archived?' (archived)':''),k))}$('kind').add(new Option('+ Write a custom task…','__custom'));$('kind').value=current||activeTasks()[0]||'__custom'}
function label(b){return C.label(data,b)}
function render(){if(!loaded)return;applyTheme();$('date').value=selected;$('dayView').setAttribute('aria-pressed',view==='day');$('weekView').setAttribute('aria-pressed',view==='week');$('startHour').value=data.start;$('endHour').value=data.end;$('undo').disabled=!history.length;$('redo').disabled=!redoHistory.length;let dates=daysVisible(),cols=`76px repeat(${dates.length},minmax(${fitCalendar?0:view==='week'?110:240}px,1fr))`;
 $('monthView')?.setAttribute('aria-pressed',view==='month');$('scroll').classList.toggle('month-scroll',view==='month');if(view==='month'){renderMonthCalendar()}else{ $('heads').replaceChildren();$('grid').replaceChildren();for(let id of ['heads','grid']){$(id).style.gridTemplateColumns=cols;$(id).classList.toggle('week',view==='week')}
 let timeHead=document.createElement('span');timeHead.textContent='Time';$('heads').append(timeHead);for(let date of dates){let head=document.createElement('button');head.textContent=new Date(date+'T12:00:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});head.className=date===selected?'selected':'';if(C.isDayOff(data,date))head.textContent+=' · Off';head.append(window.holidayBadge?.(date)||'');head.title='Day and template actions';bindDateHeading(head,date);$('heads').append(head)}
 if(fitCalendar)fitRowsToWindow();
 let times=document.createElement('div');times.className='times';for(let m=data.start*60;m<data.end*60;m+=10){let t=document.createElement('div');t.className='time'+(m%60===0?' hour':'');t.textContent=m%60===0?time(m):'';t.title=time(m);times.append(t)}$('grid').append(times);
 for(let date of dates){let lane=document.createElement('div');lane.className='lane';lane.dataset.date=date;lane.setAttribute('aria-label','Schedule for '+date);lane.style.height=(data.end-data.start)*6*rowPixels+'px';for(let m=data.start*60;m<data.end*60;m+=60){let line=document.createElement('div');line.className='hourline';line.style.top=(m-data.start*60)/10*rowPixels+'px';lane.append(line)}let entries=C.blocks(data,date),conflicts=C.doubleBookings(entries),layout=C.layoutBlocks(entries.filter(b=>b.end>data.start*60&&b.start<data.end*60));for(let b of entries){if(b.end<=data.start*60||b.start>=data.end*60)continue;let el=document.createElement('div');el.className='block';el.classList.toggle('shortBlock',(b.end-b.start)/10*rowPixels<30);let placement=layout[b.id];if(conflicts.has(b.id))el.classList.add('conflict');el.style.left='calc('+placement.column/placement.columns*100+'% + 3px)';el.style.width='calc('+100/placement.columns+'% - 6px)';el.style.right='auto';el.dataset.id=b.id;el.tabIndex=0;el.setAttribute('role','button');el.setAttribute('aria-label',label(b)+' '+time(b.start)+' to '+time(b.end));el.title=label(b)+' · '+time(b.start)+'–'+time(b.end)+(b.seriesId?' · repeats':'')+(b.notes?' · has notes':'')+(conflicts.has(b.id)?' · Double-booked: overlaps another busy entry':b.allowOverlap?' · Overlap allowed':'');el.style.top=(Math.max(data.start*60,b.start)-data.start*60)/10*rowPixels+1+'px';el.style.height=Math.max(10,(Math.min(data.end*60,b.end)-Math.max(data.start*60,b.start))/10*rowPixels-2)+'px';el.style.setProperty('--accent',data.categories[b.cat][1]);el.style.setProperty('--fill',data.categories[b.cat][2]);let title=document.createElement('strong');title.textContent=((b.backlogId&&data.backlog[b.backlogId]?.done)||b.taskDone?'✓ ':'')+(b.seriesId?'↻ ':'')+label(b)+(b.notes?' · 📝':'');el.append(title);if((b.end-b.start)/10*rowPixels>=38){let sub=document.createElement('small');sub.textContent=time(b.start)+'–'+time(b.end);el.append(sub)}let handle=document.createElement('div');handle.className='resize';let top=document.createElement('div');top.className='resize resizeTop';top.title='Drag to change start time';handle.title='Drag to change end time';el.append(top,handle);if(view==='week'){for(const side of ['left','right']){const grip=document.createElement('span');grip.className='spread '+side;grip.title='Drag to repeat this time block across days';el.append(grip)}}el.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();showBlockMenu(e,date,b)};el.onkeydown=e=>blockKey(e,date,b);lane.append(el)}bindLane(lane);$('grid').append(lane)}fitShortLabels();
 }
 updateNow();publishTemplates();renderBacklog();window.renderDailyNotes?.();window.renderPlanningExtras?.();updateLegacyReview();if(!$('searchResults').hidden)queueSearch()}
function updateNow(){window.updateClockLabel?.();document.querySelectorAll('.now').forEach(el=>el.remove());let date=C.dateKey(),n=new Date(),m=n.getHours()*60+n.getMinutes()+n.getSeconds()/60;if(view==='month')return;if(m<data.start*60||m>=data.end*60)return;let lane=[...document.querySelectorAll('.lane')].find(el=>el.dataset.date===date);if(lane){let line=document.createElement('div');line.className='now';line.setAttribute('aria-label','Current time '+time(Math.floor(m)));let tag=document.createElement('span');tag.textContent=time(Math.floor(m));line.append(tag);line.style.top=(m-data.start*60)/10*rowPixels+'px';lane.append(line)}}
function scrollNow(){if(view==='month'||fitCalendar)return;let n=new Date(),m=n.getHours()*60+n.getMinutes();if(daysVisible().includes(C.dateKey()))$('scroll').scrollTop=Math.max(0,(m-data.start*60)/10*rowPixels-100)}
let legacySource=null;
function fitRowsToWindow(){
  const scroll=$('scroll'),rect=scroll.getBoundingClientRect();
  const section=scroll.closest('.calendarSection'),footer=document.querySelector('.statusBar');
  const below=section?Math.max(0,section.getBoundingClientRect().bottom-rect.bottom):0;
  const bottom=footer?.getBoundingClientRect().top||innerHeight;
  const available=Math.max(48,Math.floor(Math.min(bottom,innerHeight)-rect.top-below-4));
  const gridHeight=available-$('heads').offsetHeight-2;
  // A half-hour occupies three rows, with two pixels of separation between blocks.
  let shortest=30;
  for(const date of daysVisible())for(const block of C.blocks(data,date)){
    const visible=Math.min(block.end,data.end*60)-Math.max(block.start,data.start*60);
    if(visible>0)shortest=Math.min(shortest,Math.max(10,visible));
  }
  rowPixels=Math.max(5.4,160/shortest,Math.floor(gridHeight/((data.end-data.start)*6)*10)/10);
  document.documentElement.style.setProperty('--fit-viewport',available+'px');
  document.documentElement.style.setProperty('--row-height',rowPixels+'px');
}
let labelFitFrame=0;
function fitShortLabels(){
 if(typeof requestAnimationFrame!=='function')return;
 cancelAnimationFrame(labelFitFrame);labelFitFrame=requestAnimationFrame(()=>{
   for(const title of $('grid').querySelectorAll('.shortBlock strong')){
     const height=title.parentElement.clientHeight,width=title.clientWidth;
     if(!width||!height)continue;
     const size=Math.max(8,Math.min(14,height-1));title.style.fontSize=size+'px';
     if(title.scrollWidth>width)title.style.fontSize=Math.max(8,Math.floor(size*width/title.scrollWidth))+'px';
   }
 });
}
function openCalendarDay(date){rangeAnchor=null;selected=date;view='day';render();$('scroll').scrollTop=0}
let pendingHeading;
function bindDateHeading(button,date){
  const holiday=button.querySelector('[role="img"]')?.title;
  button.setAttribute('aria-label',['Day and template actions for '+date,holiday,C.isDayOff(data,date)?'day off':''].filter(Boolean).join(', '));
  button.onclick=e=>{
    clearTimeout(pendingHeading);endBurst();
    if(e.detail===0){dayActions(date);return}
    if(e.detail===1)pendingHeading=setTimeout(()=>{if(button.isConnected)dayActions(date)},350);
  };
  button.ondblclick=()=>{clearTimeout(pendingHeading);openCalendarDay(date)};
}
function openEditor(date,b){legacySource=null;colorEdited=false;endBurst();editing=b.id?{...b}:null;editingDate=date;$('modalTitle').textContent=b.id?'Edit time block':'New time block';$('entryDate').value=date;taskOptions(b.cat);if($('editSimilar'))$('editSimilar').hidden=!b.id;$('blockColor').value=data.categories[$('kind').value]?.[1]||'#527d68';$('task').value=b.details||'';$('entryNotes').value=entryText(b);$('blockReminder').checked=Number.isInteger(b.reminderMinutes);$('blockReminderMinutes').value=b.reminderMinutes??5;$('allowOverlap').checked=b.id?!!b.allowOverlap:true;$('from').value=clockValue(b.start);$('to').value=clockValue(b.end);$('customTask').value='';$('scopeField').hidden=!b.seriesId;$('scope').value='one';$('skipDaysOff').checked=false;$('repeat').checked=false;$('repeat').disabled=!!b.seriesId;$('repeatFields').hidden=true;$('repeatStart').value=date;$('repeatEnd').value='';document.querySelectorAll('[name=weekday]').forEach(el=>el.checked=+el.value===new Date(date+'T12:00:00').getDay());$('delete').hidden=!b.id;$('error').textContent='';toggleCustom();$('editor').showModal();$('entryNotes').focus()}
function customMatch(){const name=$('customTask').value.trim().toLowerCase();return Object.keys(data.categories).find(k=>data.categories[k][0].toLowerCase()===name)}
let colorEdited=false;
$('blockColor').addEventListener('input',()=>{colorEdited=true});
$('customTask').addEventListener('input',()=>{colorEdited=false;const match=customMatch();if(match)$('blockColor').value=data.categories[match][1]});
function toggleCustom(){$('customFields').hidden=$('kind').value!=='__custom';$('customTask').required=!$('customFields').hidden}
$('kind').onchange=()=>{toggleCustom();colorEdited=false;const key=$('kind').value==='__custom'?customMatch():$('kind').value;$('blockColor').value=data.categories[key]?.[1]||'#527d68'};
$('repeat').onchange=()=>{$('repeatFields').hidden=!$('repeat').checked};
$('scope').onchange=()=>{let series=$('scope').value==='series',r=data.recurrences.find(r=>r.id===editing?.seriesId);$('repeat').checked=series;$('repeatFields').hidden=!series;$('entryDate').disabled=series;if(series&&r){taskOptions(r.cat);$('blockColor').value=data.categories[r.cat][1];$('task').value=r.details;$('entryNotes').value=entryText(r);$('blockReminder').checked=Number.isInteger(r.reminderMinutes);$('blockReminderMinutes').value=r.reminderMinutes??5;$('allowOverlap').checked=!!r.allowOverlap;$('from').value=clockValue(r.start);$('to').value=clockValue(r.end);$('repeatStart').value=r.startDate;$('repeatEnd').value=r.endDate||'';$('skipDaysOff').checked=!!r.skipDaysOff;document.querySelectorAll('[name=weekday]').forEach(el=>el.checked=r.weekdays.includes(+el.value))}else if(editing){taskOptions(editing.cat);$('blockColor').value=data.categories[editing.cat][1];$('task').value=editing.details;$('entryNotes').value=entryText(editing);$('blockReminder').checked=Number.isInteger(editing.reminderMinutes);$('blockReminderMinutes').value=editing.reminderMinutes??5;$('allowOverlap').checked=!!editing.allowOverlap;$('from').value=clockValue(editing.start);$('to').value=clockValue(editing.end)}};
$('editor').addEventListener('close',()=>$('entryDate').disabled=false);
$('form').onsubmit=async e=>{e.preventDefault();if($('blockReminder').checked){let minutes=Number($('blockReminderMinutes').value);if(!Number.isInteger(minutes)||minutes<0||minutes>1440){$('error').textContent='Choose 0–1440 whole reminder minutes.';return}let result=await window.desktop.setReminders({enabled:true,minutes:0});if(result.error){$('error').textContent=result.error;return}}let cat=$('kind').value,newTask=null;if(cat==='__custom'){let name=$('customTask').value.trim();if(!name){$('error').textContent='Name your custom task.';return}cat=customMatch()||'task_'+uid();if(!data.categories[cat])newTask=[name,$('blockColor').value,pale($('blockColor').value)]}let date=$('entryDate').value,b={id:editing?.id||uid(),...(editing?.imported?{imported:true}:{}),cat,...entryFields($('entryNotes').value),...($('blockReminder').checked?{reminderMinutes:Number($('blockReminderMinutes').value)}:{}),...($('allowOverlap').checked?{allowOverlap:true}:{}),start:$('from').valueAsNumber/60000,end:$('to').valueAsNumber/60000,...(editing?.seriesId?{seriesId:editing.seriesId}:{}),...(editing?.backlogId?{backlogId:editing.backlogId}:{}),...(typeof editing?.taskDone==='boolean'?{taskDone:editing.taskDone}:{})};if(b.end===0&&b.start>0)b.end=1440;Object.assign(b,C.precisionFields(b.start,b.end));const overnight=b.end<b.start,following=C.shift(date,1),morningEnd=b.end;if(overnight)b.end=1440;if(!C.isDate(date)||!C.timing(b)||(overnight&&!C.isDate(following))){$('error').textContent='Choose a valid date and an end time after the start.';return}
 let repeating=$('repeat').checked,r=null;if(repeating){r={...C.precisionFields(b.start,b.end),id:$('scope').value==='series'?editing.seriesId:uid(),cat,details:b.details,notes:b.notes,...(Number.isInteger(b.reminderMinutes)?{reminderMinutes:b.reminderMinutes}:{}),...(b.imported?{imported:true}:{}),...(b.allowOverlap?{allowOverlap:true}:{}),start:b.start,end:b.end,startDate:$('repeatStart').value,endDate:$('repeatEnd').value||null,skipDaysOff:$('skipDaysOff').checked,weekdays:[...document.querySelectorAll('[name=weekday]:checked')].map(el=>+el.value)};if(!C.isDate(r.startDate)||(r.endDate&&(!C.isDate(r.endDate)||r.endDate<r.startDate))||!r.weekdays.length){$('error').textContent='Choose weekdays and a valid repeating date range.';return}}
 if(r&&editing?.seriesId&&$('scope').value==='series'){const original=data.recurrences.find(s=>s.id===r.id);if(original?.reminderSource)r.reminderSource=original.reminderSource}
 if(overnight&&r&&(!C.isDate(C.shift(r.startDate,1))||(r.endDate&&!C.isDate(C.shift(r.endDate,1))))){$('error').textContent='The overnight series exceeds the calendar date range.';return}
 if(overnight&&editing?.end===1440){
   const next=C.shift(editingDate,1),known='morning:'+(editing.seriesId||editing.id);
   const morning=C.blocks(data,next);
   const hasPair=morning.some(x=>x.id==='morning:'+editing.id||x.seriesId===known)||data.recurrences.some(s=>s.id===known);
   if(!hasPair&&morning.some(x=>x.start===0&&x.cat===editing.cat&&x.details===editing.details)&&
      !confirm('A matching midnight block already exists without a link to this evening. To change it, cancel and edit the morning block directly. Create an additional morning block?'))return;
 }
 const movingMorning=!overnight&&!repeating&&editing&&editingDate!==date&&editing.end===1440&&b.end===1440?findLinkedMorning(editingDate,editing):null;
 if(movingMorning&&!C.isDate(following)){$('error').textContent='The linked morning would exceed the calendar date range.';return}
 const removeMorning=!overnight&&editing?.end===1440&&b.end<1440?chooseMorningRemoval(editingDate,editing,$('scope').value==='series'):null;
 mutate(()=>{removeMorning?.();moveLinkedMorning(movingMorning,following);if(!newTask&&(colorEdited||$('kind').value!=='__custom')&&data.categories[cat][1]!==$('blockColor').value){data.categories[cat][1]=$('blockColor').value;data.categories[cat][2]=pale($('blockColor').value)}if(newTask){data.categories[cat]=newTask;data.taskSettings[cat]={duration:30,archived:false}}if(repeating){
 if(editing?.seriesId&&$('scope').value==='series'){
   const origin=editing.id.slice(-10);
   if(C.isDate(origin)&&editing.id===C.occurrenceId(r.id,origin)){
     const stored=data.days[editingDate];if(stored)stored.blocks=stored.blocks.filter(block=>block.id!==editing.id);
     const source=data.days[origin];if(source)source.omitted=source.omitted.filter(id=>id!==editing.id);
     if(editingDate!==origin)for(const day of Object.values(data.days))for(const note of day.dailyNotes)for(const link of note.links)if(link.id===editing.id&&link.date===editingDate)link.date=origin;
   }
 }
 data.recurrences=data.recurrences.filter(x=>x.id!==r.id);data.recurrences.push(r);if(editing&&!editing.seriesId)C.removeOccurrence(data,editingDate,editing)}else{if(editing)C.removeOccurrence(data,editingDate,editing);C.put(data,date,b)}if(overnight){
 data.start=0;data.end=24;
 saveMorning(b,r,following,morningEnd);
 }if(legacySource){data.days[legacySource.date][legacySource.kind].splice(legacySource.index,1);legacySource=null}selected=date});$('editor').close()};
function saveMorning(b,series,date,end){
  if(series){
    if(editing&&!editing.seriesId){
      const oldDay=C.shift(editingDate,1),old=data.days[oldDay]?.blocks.find(x=>x.id==='morning:'+editing.id);
      if(old)C.removeOccurrence(data,oldDay,old);
    }
    const id='morning:'+series.id;
    const morning={...series,...C.precisionFields(0,end),id,start:0,end,startDate:C.shift(series.startDate,1),endDate:series.endDate?C.shift(series.endDate,1):null,weekdays:series.weekdays.map(w=>(w+1)%7)};
    delete morning.reminderMinutes;delete morning.backlogId;delete morning.taskDone;
    data.recurrences=data.recurrences.filter(r=>r.id!==id);
    data.recurrences.push(morning);return;
  }
  const origin=b.id.slice(-10);
  const paired=b.seriesId&&C.isDate(origin)&&b.id===C.occurrenceId(b.seriesId,origin)&&data.recurrences.find(r=>r.id==='morning:'+b.seriesId);
  const originalMorning=paired?C.shift(origin,1):null;
  const id=paired?C.occurrenceId(paired.id,originalMorning):'morning:'+b.id;
  const morning={...C.precisionFields(0,end),id,cat:b.cat,details:b.details,notes:b.notes,start:0,end,...(paired?{seriesId:paired.id}:{}),...(b.imported?{imported:true}:{}),...(b.allowOverlap?{allowOverlap:true}:{})};
  if(editing){
    for(const [key,day] of Object.entries(data.days)){
      if(key!==date){const previous=day.blocks.find(block=>block.id===id);if(previous)C.removeOccurrence(data,key,previous)}
    }
    if(paired&&originalMorning!==date)C.removeOccurrence(data,originalMorning,morning);
  }
  C.put(data,date,morning);
}
function chooseMorningRemoval(date,b,wholeSeries=false){
  const ruleId=b.seriesId&&'morning:'+b.seriesId;
  if(wholeSeries){
    if(!ruleId||!data.recurrences.some(r=>r.id===ruleId))return null;
    return confirm('Also remove the linked morning series and its edited occurrences? OK removes the mornings. Cancel keeps them and continues with the evening change.')?()=>removeSeriesAndExceptions(ruleId):null;
  }
  const found=findLinkedMorning(date,b);
  if(!found||!confirm('Also remove the linked morning block on '+found.key+'? OK removes the morning. Cancel keeps it and continues with the evening change.'))return null;
  return ()=>C.removeOccurrence(data,found.key,found.block);
}
function findLinkedMorning(date,b){
  const ruleId=b.seriesId&&'morning:'+b.seriesId;
  const origin=b.id.slice(-10),next=C.shift(date,1);
  const paired=ruleId&&C.isDate(origin)&&b.id===C.occurrenceId(b.seriesId,origin);
  const ids=new Set(['morning:'+b.id]);
  const expected=paired?C.shift(origin,1):next;
  if(paired&&C.isDate(expected))ids.add(C.occurrenceId(ruleId,expected));
  let found;
  for(const key of new Set([next,expected,...Object.keys(data.days)])){
    if(!C.isDate(key))continue;
    const blocks=key===expected?C.blocks(data,key):data.days[key]?.blocks||[];
    const block=blocks.find(x=>ids.has(x.id));
    if(block){found={key,block};break}
  }
  return found;
}
function moveLinkedMorning(found,destination){
  if(!found||found.key===destination)return;
  C.removeOccurrence(data,found.key,found.block);
  C.put(data,destination,found.block);
  for(const day of Object.values(data.days))for(const note of day.dailyNotes||[])for(const link of note.links)
    if(link.id===found.block.id&&link.date===found.key)link.date=destination;
}
function deleteCalendarBlock(date,b){
  const removeMorning=chooseMorningRemoval(date,b);
  mutate(()=>{C.removeOccurrence(data,date,b);removeMorning?.()});
}
$('cancel').onclick=()=>$('editor').close();
$('delete').onclick=()=>{if(!editing)return;if($('scope').value==='series'){if(!confirm('Delete this repeating series and its edited occurrences? You can Undo this.'))return;const removeMorning=chooseMorningRemoval(editingDate,editing,true);mutate(()=>{removeSeriesAndExceptions(editing.seriesId);removeMorning?.()})}else deleteCalendarBlock(editingDate,editing);$('editor').close()};
function slot(e,lane){return Math.max(data.start*60,Math.min(data.end*60-10,data.start*60+Math.floor((e.clientY-lane.getBoundingClientRect().top)/rowPixels)*10))}
function clearPreview(){document.querySelectorAll('.selection').forEach(el=>el.remove())}
function preview(lane,start,end,append=false){if(!append)clearPreview();let el=document.createElement('div');el.className='selection';el.style.top=(start-data.start*60)/10*rowPixels+'px';el.style.height=(end-start)/10*rowPixels+'px';lane.append(el)}
function moveBlock(from,to,b,start,end){if(!C.isDate(to)){notify('The calendar supports dates from 1000 through 9999.');return}let next={...b,start,end,...C.precisionFields(start,end)};if(!C.timing(next)||start<data.start*60||end>data.end*60){notify('Keep the block inside your displayed day.');return}const movingMorning=from!==to&&b.end===1440&&end===1440?findLinkedMorning(from,b):null,following=C.shift(to,1);if(movingMorning&&!C.isDate(following)){notify('The linked morning would exceed the calendar date range.');return}const removeMorning=b.end===1440&&end<1440&&start===b.start&&from===to?chooseMorningRemoval(from,b):null;mutate(()=>{removeMorning?.();moveLinkedMorning(movingMorning,following);C.removeOccurrence(data,from,b);C.put(data,to,next);selected=to});focusBlock(to,b.id)}
function bindLane(lane){lane.onpointerdown=e=>{if(e.button!==0)return;endBurst();let id=e.target.closest('.block')?.dataset.id,b=id?C.blocks(data,lane.dataset.date).find(b=>b.id===id):null,m=slot(e,lane);gesture={lane,source:lane.dataset.date,target:lane.dataset.date,b,mode:b?(e.target.classList.contains('spread')?'spread':e.target.classList.contains('resizeTop')?'resizeStart':e.target.classList.contains('resize')?'resize':'move'):'create',anchor:m,x:e.clientX,y:e.clientY,moved:false,start:b?.start??m,end:b?.end??Math.min(m+30,data.end*60)};lane.setPointerCapture(e.pointerId);e.preventDefault()};lane.onpointermove=e=>{let g=gesture;if(!g)return;if(Math.abs(e.clientX-g.x)+Math.abs(e.clientY-g.y)>5)g.moved=true;if(!g.moved)return;let target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.lane')||g.lane,m=slot(e,target);if(g.mode==='spread'){
   g.target=target.dataset.date;clearPreview();
   for(const other of $('grid').querySelectorAll('.lane'))if(other.dataset.date>=([g.source,g.target].sort()[0])&&other.dataset.date<=([g.source,g.target].sort()[1]))preview(other,g.b.start,g.b.end,true);
   return;
 }if(g.mode==='move'){let length=g.b.end-g.b.start;g.start=Math.max(data.start*60,Math.min(data.end*60-length,g.b.start+m-g.anchor));g.end=g.start+length;g.target=target.dataset.date}else if(g.mode==='resizeStart'){target=g.lane;g.start=Math.min(g.b.end-10,slot(e,target))}else if(g.mode==='resize'){target=g.lane;g.end=Math.max(g.b.start+10,Math.min(data.end*60,slot(e,target)+10))}else{target=g.lane;m=slot(e,target);g.start=Math.min(m,g.anchor);g.end=Math.max(m,g.anchor)+10}preview(target,g.start,g.end);let box=$('scroll').getBoundingClientRect();if(e.clientY>box.bottom-35)$('scroll').scrollTop+=15;else if(e.clientY<box.top+80)$('scroll').scrollTop-=15};lane.onpointerup=()=>{let g=gesture;gesture=null;clearPreview();if(!g)return;if(g.mode==='create'){selected=g.source;openEditor(g.source,{start:g.start,end:g.end});return}if(!g.moved){openEditor(g.source,g.b);return}if(g.mode==='spread'){
   const [first,last]=[g.source,g.target].sort();
   mutate(()=>{for(const date of C.dates(first,last)){
     if(date===g.source||C.blocks(data,date).some(b=>b.cat===g.b.cat&&b.details===g.b.details&&b.notes===g.b.notes&&b.start===g.b.start&&b.end===g.b.end))continue;
     C.copyBlock(data,{...g.b,allowOverlap:true},date,g.b.start,true,uid);
   }});return;
 }moveBlock(g.source,g.target,g.b,g.start,g.end)};lane.onpointercancel=()=>{gesture=null;clearPreview()};
 lane.ondragover=e=>{if(!Array.from(e.dataTransfer.types).some(t=>t==='application/x-daymark-task'||t==='text/plain'))return;e.preventDefault();e.dataTransfer.dropEffect='copy';let m=slot(e,lane),type=Array.from(e.dataTransfer.types).find(t=>/^application\/x-daymark-duration-\d+$/.test(t)),length=type?+type.split('-').at(-1):30;preview(lane,m,Math.min(data.end*60,m+length))};lane.ondragleave=e=>{if(!lane.contains(e.relatedTarget))clearPreview()};lane.ondrop=e=>{e.preventDefault();clearPreview();let id=e.dataTransfer.getData('application/x-daymark-task')||e.dataTransfer.getData('text/plain').replace(/^daymark-task:/,'');placeTemplate(id,lane.dataset.date,slot(e,lane))}}
function blockKey(e,date,b){if(e.key==='Enter'||e.key===' '){e.preventDefault();openEditor(date,b)}else if(e.key==='Delete'){e.preventDefault();deleteCalendarBlock(date,b)}else if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();if(e.key==='ArrowLeft'||e.key==='ArrowRight')moveBlock(date,C.shift(date,e.key==='ArrowLeft'?-1:1),b,b.start,b.end);else{let delta=e.key==='ArrowUp'?-10:10;moveBlock(date,date,b,e.shiftKey?b.start:b.start+delta,b.end+delta)}}}
function taskTemplates(){if(templateCache)return templateCache;let result=[],seen=new Set();for(let cat of activeTasks()){let c=data.categories[cat],id=JSON.stringify([cat,'']);seen.add(id);result.push({id,cat,details:'',title:c[0],category:c[0],color:c[1],fill:c[2],duration:taskDuration(cat),section:'Tasks',frequency:0})}let recent=[];for(let [id,t]of templateIndex){if(seen.has(id)||!activeTasks().includes(t.cat))continue;let c=data.categories[t.cat];recent.push({id,cat:t.cat,details:t.details,imported:t.imported===true,title:C.label(data,t),category:c[0],color:c[1],fill:c[2],duration:taskDuration(t.cat),section:'Used before',frequency:t.count})}templateCache=result.concat(recent.sort((a,b)=>b.frequency-a.frequency));return templateCache}
let publishedTemplates;
function publishTemplates(){let list=taskTemplates();if(list!==publishedTemplates){publishedTemplates=list;window.desktop.publishTasks(list)}}
function placeTemplate(id,date,start){let t=id.startsWith('backlog:')?backlogTemplate(id):taskTemplates().find(t=>t.id===id);if(!t)return;let b={id:uid(),cat:t.cat,details:t.backlogId||t.imported?t.details:'',...(t.imported?{imported:true}:{}),notes:t.backlogId?t.notes||'':'',allowOverlap:true,start,end:start+t.duration,...(t.backlogId?{backlogId:t.backlogId}:{})};if(b.end>data.end*60){notify('Choose a space with '+t.duration+' free minutes before the end of the day.');return}mutate(()=>{C.put(data,date,b);if(b.backlogId)data.backlog[b.backlogId].everScheduled=true;selected=date});notify(t.title+' added · '+t.duration+' min')}
function nextFree(length){let m=data.start*60;while(m+length<=data.end*60&&C.overlaps(data,selected,{start:m,end:m+length}))m+=10;return m+length<=data.end*60?m:null}
$('taskTray').onclick=()=>window.desktop.openTray();window.desktop.onChoose(id=>{let t=taskTemplates().find(t=>t.id===id);if(!t)return;let m=nextFree(t.duration);if(m===null){notify('No free '+t.duration+'-minute slot on this day.');return}placeTemplate(id,selected,m);$('scroll').scrollTop=Math.max(0,(m-data.start*60)/10*rowPixels-50)});
$('add').onclick=()=>{let m=nextFree(30);if(m===null){notify('No free 30-minute slot. Drag across empty time for a shorter block.');return}openEditor(selected,{start:m,end:m+30})};
for(let h=0;h<=24;h++){if(h<24)$('startHour').add(new Option(time(h*60),h));if(h>0)$('endHour').add(new Option(time(h*60),h))}for(let [i,name]of ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].entries()){let lab=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.name='weekday';check.value=i;lab.append(check,document.createTextNode(name));$('weekdayChecks').append(lab)}
for(let id of ['startHour','endHour'])$(id).onchange=()=>{let start=+$('startHour').value,end=+$('endHour').value;if(end<=start){notify('End time must be after start time.');render();return}mutate(()=>{data.start=start;data.end=end})};
function navigatePeriod(direction){
 endBurst();const base=rangeAnchor||selected;
 const next=view==='month'?C.shiftMonth(base,direction,rangeAnchor?anchorDay:undefined):C.shift(base,direction*(view==='week'?7:1));
 if(C.isDate(next)){selected=next;if(rangeAnchor)rangeAnchor=next}render();
}
$('prev').onclick=()=>navigatePeriod(-1);$('next').onclick=()=>navigatePeriod(1);
$('date').onchange=()=>{endBurst();selected=C.isDate($('date').value)?$('date').value:C.dateKey();if(rangeAnchor)startRange(selected);render()};
$('today').onclick=()=>{endBurst();selected=C.dateKey();if(rangeAnchor)startRange(selected);render();scrollNow()};
$('dayView').onclick=()=>{endBurst();const position=$('scroll').scrollTop;openCalendarDay(selected);$('scroll').scrollTop=position};$('weekView').onclick=()=>{endBurst();rangeAnchor=null;view='week';render()};
$('undo').onclick=undo;$('redo').onclick=redo;window.desktop.onUndo(undoPlannerOrText);window.desktop.onRedo?.(()=>{if(nativeUndoContext())window.desktop.nativeRedo();else redo()});
$('previous').onclick=()=>{let source=C.blocks(data,C.shift(selected,-1)).filter(b=>!b.seriesId),added=0;mutate(()=>{for(let b of source){let copy={id:uid(),cat:b.cat,details:b.details,notes:b.notes||'',...(Number.isInteger(b.reminderMinutes)?{reminderMinutes:b.reminderMinutes}:{}),...(b.imported?{imported:true}:{}),...(b.allowOverlap?{allowOverlap:true}:{}),start:b.start,end:b.end};if(C.blocks(data,selected).some(x=>x.cat===copy.cat&&x.details===copy.details&&x.notes===copy.notes&&!!x.allowOverlap===!!copy.allowOverlap&&x.start===copy.start&&x.end===copy.end))continue;C.put(data,selected,copy);added++}});notify(added+' blocks copied; duplicate and repeating blocks skipped.')};
function taskRow(k){let c=taskDraft.categories[k],s=taskDraft.taskSettings[k]||{duration:30,archived:false},row=document.createElement('div');row.className='taskrow';row.dataset.key=k;let color=document.createElement('input');color.type='color';color.value=c[1];color.setAttribute('aria-label','Color');let name=document.createElement('input');name.type='text';name.value=c[0];name.maxLength=60;name.setAttribute('aria-label','Task name');let durationInput=document.createElement('input');durationInput.type='number';durationInput.min=10;durationInput.max=1440;durationInput.step=10;durationInput.value=s.duration;durationInput.title='Default duration in minutes';durationInput.setAttribute('aria-label','Minutes');let archiveLabel=document.createElement('label');archiveLabel.className='taskarchive';let archive=document.createElement('input');archive.type='checkbox';archive.checked=s.archived;archiveLabel.append(archive,document.createTextNode(' Archive'));let reassignment=document.createElement('select');reassignment.className='reassign';reassignment.setAttribute('aria-label','Existing entries when archiving');reassignment.add(new Option('Keep existing entries under this task',''));for(let key of Object.keys(taskDraft.categories))if(key!==k&&!taskDraft.taskSettings[key]?.archived)reassignment.add(new Option('Reassign existing entries to '+taskDraft.categories[key][0],key));reassignment.hidden=!archive.checked;archive.onchange=()=>reassignment.hidden=!archive.checked;let durationLabel=document.createElement('label');durationLabel.textContent='Minutes';durationLabel.append(durationInput);let remove=document.createElement('button');remove.textContent='Delete task';remove.type='button';remove.onclick=()=>{row.dataset.deleted=row.dataset.deleted==='true'?'false':'true';let deleted=row.dataset.deleted==='true';remove.textContent=deleted?'Keep task':'Delete task';name.disabled=color.disabled=durationInput.disabled=archive.disabled=deleted;reassignment.hidden=!(deleted||archive.checked);reassignment.options[0].textContent=deleted?'Choose a task for all existing items…':'Keep existing entries under this task';row.classList.toggle('deleting',deleted)};row.append(color,name,durationLabel,archiveLabel,remove,reassignment);$('taskRows').append(row)}
$('manageTasks').onclick=()=>{endBurst();taskDraft={categories:C.clone(data.categories),taskSettings:C.clone(data.taskSettings)};$('taskRows').replaceChildren();for(let k of Object.keys(taskDraft.categories))taskRow(k);$('taskError').textContent='';$('taskEditor').showModal()};$('newTask').onclick=()=>{let k='task_'+uid();taskDraft.categories[k]=['New task','#bd963e','#faf0d5'];taskDraft.taskSettings[k]={duration:30,archived:false};taskRow(k);const field=$('taskRows').lastElementChild.querySelector('input[type=text]');field.focus();field.select()};$('cancelTasks').onclick=()=>$('taskEditor').close();
$('saveTasks').onclick=()=>{let names=new Set(),categories={},settings={},reassign={};for(let row of $('taskRows').children){let k=row.dataset.key,name=row.querySelector('input[type=text]').value.trim(),color=row.querySelector('input[type=color]').value,minutes=row.querySelector('input[type=number]').value.trim()?+row.querySelector('input[type=number]').value:30,archived=row.querySelector('input[type=checkbox]').checked,target=row.querySelector('select').value;if(row.dataset.deleted==='true'){if(!target){$('taskError').textContent='Choose a replacement task before deleting. Existing blocks, to-dos and templates will be reassigned.';return}reassign[k]=target;continue}if(!name||names.has(name.toLowerCase())||!Number.isInteger(minutes)||minutes<10||minutes>1440||minutes%10){$('taskError').textContent='Use unique task names and durations of 10–1440 minutes in 10-minute steps.';return}names.add(name.toLowerCase());categories[k]=[name,color,pale(color)];settings[k]={duration:minutes,archived};if(archived&&target)reassign[k]=target}for(let target of Object.values(reassign))if(!settings[target]||settings[target].archived){$('taskError').textContent='Reassign entries to an active task.';return}mutate(()=>{data.categories=categories;data.taskSettings=settings;for(let d of Object.values(data.days))for(let b of [...d.blocks,...(d.legacyActual||[])])if(reassign[b.cat])b.cat=reassign[b.cat];for(let r of data.recurrences)if(reassign[r.cat])r.cat=reassign[r.cat];for(let t of Object.values(data.backlog))if(reassign[t.cat])t.cat=reassign[t.cat];for(let t of Object.values(data.dayTemplates||{}))for(let b of t.blocks)if(reassign[b.cat])b.cat=reassign[b.cat]});$('taskEditor').close()};
$('recurringList').onclick=()=>{$('seriesRows').replaceChildren();if(!data.recurrences.length)$('seriesRows').textContent='No repeating blocks yet. Open a calendar entry and choose “Repeat weekly”.';for(let r of data.recurrences){let button=document.createElement('button');button.className='seriesrow';button.style.setProperty('--accent',data.categories[r.cat][1]);let title=document.createElement('strong');title.textContent=label(r);let subtitle=document.createElement('small');subtitle.textContent=r.weekdays.map(i=>['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][i]).join(', ')+' · '+time(r.start)+'–'+time(r.end);button.append(title,subtitle);button.onclick=()=>{let date=r.startDate;for(let i=0;i<7&&!C.applies(r,date);i++){let next=C.shift(date,1);if(!C.isDate(next))break;date=next;}$('seriesDialog').close();openEditor(date,{...r,id:C.occurrenceId(r.id,date),seriesId:r.id});$('scope').value='series';$('scope').onchange()};$('seriesRows').append(button)}$('seriesDialog').showModal()};$('closeSeries').onclick=()=>$('seriesDialog').close();
function download(name,text,type){let a=document.createElement('a'),url=URL.createObjectURL(new Blob([text],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('export').onclick=()=>download('daymark-backup-'+C.dateKey()+'.json',JSON.stringify({...data,version:Math.max(data.version,C.requiredVersion(data))},null,2),'application/json');
async function chooseImport(automatic){endBurst();let file=await window.desktop.pickBackup(automatic);if(!file)return;try{if(file.error)throw Error(file.error);importData=file.data||C.normalize(JSON.parse(file.json));$('importSummary').textContent=Object.keys(importData.days).length+' saved days and '+importData.recurrences.length+' repeating schedules found.'+(file.recoveryLabel?' Recovery selection: '+file.recoveryLabel+'.':'');$('restoreDialog').showModal()}catch(e){notify(e.message)}}
$('import').onclick=()=>chooseImport(false);$('autoRestore').onclick=()=>chooseImport(true);$('openBackups').onclick=async()=>{let error=await window.desktop.openBackups();if(error)notify(error)};$('cancelRestore').onclick=()=>$('restoreDialog').close();
async function applyImport(replace){if(!importData)return;if(replace&&!confirm('Replace your current planner with this backup? A recovery backup will be saved first.'))return;try{await flush();let result=await window.desktop.checkpoint();if(result.error)throw Error(result.error);let report;if(replace)mutate(()=>{data=importData});else mutate(()=>{let merged=C.merge(data,importData,uid);data=merged.data;report=merged.report});await flush();$('restoreDialog').close();notify(replace?'Backup restored.':`${report.days} new days, ${report.blocks} blocks and ${report.series} series added. ${report.duplicates} duplicates skipped; parallel entries kept.`)}catch(e){notify('Import stopped: '+e.message)}}
$('mergeRestore').onclick=()=>applyImport(false);$('replaceRestore').onclick=()=>applyImport(true);
$('csv').onclick=()=>{let quote=C.csvCell,rows=[['Date','Task','Details','Start','End','Minutes','Notes'],...C.blocks(data,selected).map(b=>[selected,data.categories[b.cat][0],b.details,time(b.start),time(b.end),b.end-b.start,b.notes])];download('daymark-'+selected+'.csv','\uFEFF'+rows.map(r=>r.map(quote).join(',')).join('\r\n'),'text/csv')};
function setSearchFilters(show){
 document.querySelector('.searchDates').hidden=!show;
 $('searchFilters').setAttribute('aria-expanded',String(show));
}
function dismissSearch(){
 clearTimeout(searchTimer);
 searchVersion++;
 $('searchResults').hidden=true;
 setSearchFilters(false);
}
function queueSearch(){
 searchVersion++;
 const more=$('searchResults').querySelector('.moreResults');
 if(more)more.disabled=true;
 clearTimeout(searchTimer);
 searchTimer=setTimeout(()=>search(),180);
}
async function search(offset=0){
 const version=++searchVersion,box=$('searchResults');
 const query=$('search').value.trim(),from=$('searchFrom').value,to=$('searchTo').value;
 const type=$('searchType')?.value,task=$('searchTask')?.value;
 if(!offset)box.replaceChildren();
 box.hidden=!(query||from||to||type||task);
 if(box.hidden)return;
 try{
  await flush();
  if(version!==searchVersion)return;
  const result=await window.desktop.search({query,from,to,offset,type,task});
  if(version!==searchVersion)return;
  if(result.error)throw Error(result.error);
  box.querySelector('.moreResults')?.remove();
  if(!offset){let count=document.createElement('div');count.className='searchcount';count.textContent=result.result.total+(result.result.total===1?' match':' matches')+' · recurring search through '+result.result.virtualTo;box.append(count)}
  for(let {date,b,kind,id,title:matchTitle,body}of result.result.items){let button=document.createElement('button');button.className='searchresult';let title=document.createElement('strong');title.textContent=b?label(b):matchTitle;let summary=document.createElement('small');summary.textContent=b?date+' · '+time(b.start)+'–'+time(b.end):(date?date+' · ':'')+({'daily-note':'Daily note',notes:'Daily notes',outcome:'Archived outcome',backlog:'Backlog item'}[kind]||'');button.append(title,summary);if(b?.notes||body){let note=document.createElement('small');note.textContent=(b?.notes||body).slice(0,220);button.append(note)}button.onclick=()=>{dismissSearch();if(C.isDate(date))selected=date;render();if(b)openEditor(date,b);else if(kind==='daily-note')window.editDailyNote?.(id);else if(kind==='backlog')openBacklog(id);else if(kind==='notes'&&data.days[date]?.dailyNotes?.some(n=>n.id==='legacy-notes:'+date))window.editDailyNote?.('legacy-notes:'+date);else if(kind==='outcome'&&data.days[date]?.dailyNotes?.some(n=>n.id==='legacy-outcome:'+date+':'+id.split(':')[1]))window.editDailyNote?.('legacy-outcome:'+date+':'+id.split(':')[1]);else notify('This is archived legacy text. Export a backup to inspect it.')};box.append(button)}
  // Only the current result set can request its next page.
  const next=offset+result.result.items.length;
  if(next<result.result.total){
   const more=document.createElement('button');
   more.className='moreResults';
   more.textContent='Load more';
   more.onclick=()=>{
    if(version!==searchVersion)return;
    more.disabled=true;
    search(next);
   };
   box.append(more);
  }
 }catch(e){
  if(version===searchVersion)box.textContent='Search unavailable: '+e.message;
 }
}
$('search').oninput=queueSearch;$('searchFrom').onchange=queueSearch;$('searchTo').onchange=queueSearch;
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){e.preventDefault();$('search').focus();return}if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){if(!nativeUndoContext()){e.preventDefault();if(e.shiftKey||e.key.toLowerCase()==='y')redo();else undo()}return}if(e.target.matches('input,textarea,select')||document.querySelector('dialog[open]'))return;if(e.key.toLowerCase()==='n')$('add').click();if(e.key.toLowerCase()==='t')$('today').click()});
window.desktop.onFlush(async request=>{try{await flush();window.desktop.flushed({ok:true,...request})}catch(e){window.desktop.flushed({ok:false,...request,error:e.message})}});
async function initialize(){document.querySelector('main').inert=true;try{let response=await window.desktop.read();if(response.error)throw Error(response.error);data=response.result;loaded=true;indexTemplates();document.querySelector('main').inert=false;render();scrollNow();$('saveState').textContent=backupWarning?'Saved; automatic backup failed: '+backupWarning+' — retrying shortly':'Saved on this computer';window.desktop.ready();showHolidayUpgradeNotice();updateUndoContext();if(data.migrationIssues){notify(data.migrationIssues+' damaged entries were preserved in migration-quarantine.json in your backups folder.');data={...data,migrationIssues:0};dirty([{op:'replace',path:['migrationIssues'],value:0}]);}let target=C.dateKey();setInterval(()=>{updateNow();if(C.dateKey()!==target){target=C.dateKey();automaticCarry(target)}},60000)}catch(e){$('saveState').textContent='Could not load your planner';notify('Your saved data was not overwritten. '+e.message)}}
let editingBacklog=null;
function updateUndoContext(){window.desktop.setUndoContext(nativeUndoContext())}
document.addEventListener('focusin',updateUndoContext);document.addEventListener('focusout',()=>queueMicrotask(updateUndoContext));new MutationObserver(updateUndoContext).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
$('retrySave').onclick=()=>flush().catch(e=>notify('Save failed: '+e.message+'. Use Backup if needed.'));
for(let [i,name]of ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].entries()){let label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.value=i;check.name='workingDay';label.append(check,document.createTextNode(name));check.onchange=()=>{let days=[...document.querySelectorAll('[name=workingDay]:checked')].map(el=>+el.value);if(!days.length){check.checked=true;notify('Choose at least one working day.');return}mutate(()=>data.workingDays=days)};$('workingDays').append(label)}
function openBacklog(id=null){editingBacklog=id;let t=data.backlog[id];$('backlogHeading').textContent=t?'Edit to-do':'New to-do';$('backlogTitle').value=t?.title||'';$('backlogNotes').value=t?.notes||'';$('backlogDue').value=t?.dueDate||'';$('backlogCategory').replaceChildren();for(let k of Object.keys(data.categories))if(activeTasks().includes(k)||k===t?.cat)$('backlogCategory').add(new Option(data.categories[k][0],k));const filteredTask=$('todoFilter').value;
$('backlogCategory').value=t?.cat||(activeTasks().includes(filteredTask)?filteredTask:activeTasks()[0])||'';$('deleteBacklog').hidden=!t;$('backlogError').textContent='';$('backlogEditor').showModal();$('backlogTitle').focus()}
let backlogVisible=100;
$('todoFilter').onchange=()=>{backlogVisible=100;renderBacklog()};
function renderBacklog(){document.querySelectorAll('[name=workingDay]').forEach(el=>el.checked=data.workingDays.includes(+el.value));
 const list=$('backlogList'),filter=$('todoFilter');
 list.replaceChildren();
 const available=Object.values(data.backlog).filter(t=>$('showDone').checked||!t.done);
 const categories=new Set(available.map(t=>t.cat));
 const chosen=filter.value;
 filter.replaceChildren(new Option('All tasks',''));
 for(const id of categories)filter.add(new Option(data.categories[id][0],id));
 filter.hidden=categories.size<2;
 if(!filter.hidden&&categories.has(chosen))filter.value=chosen;
 const entries=available.filter(t=>!filter.value||t.cat===filter.value).sort((a,b)=>Number(a.done)-Number(b.done)||(a.dueDate||'9999').localeCompare(b.dueDate||'9999'));if(!entries.length){let p=document.createElement('p');p.textContent='No open to-dos.';list.append(p)}if(entries.length>backlogVisible){let more=document.createElement('button');more.textContent='Show 100 more ('+(entries.length-backlogVisible)+' remaining)';more.onclick=()=>{backlogVisible+=100;renderBacklog()};list.append(more)}for(let t of entries.slice(0,backlogVisible)){let row=document.createElement('div');row.style.setProperty('--accent',data.categories[t.cat][1]);row.className='backlogItem'+(t.done?' done':'');let check=document.createElement('input');check.type='checkbox';check.checked=t.done;check.setAttribute('aria-label','Complete '+t.title);check.onchange=()=>mutate(()=>{data.backlog[t.id].done=check.checked;data.backlog[t.id].completedDate=check.checked?C.dateKey():null});let title=document.createElement('button');title.className='backlogTitle';title.textContent=t.title;title.draggable=!t.done;title.onclick=()=>openBacklog(t.id);title.ondragstart=e=>{let id='backlog:'+t.id;e.dataTransfer.setData('application/x-daymark-task',id);e.dataTransfer.setData('application/x-daymark-duration-'+taskDuration(t.cat),'');e.dataTransfer.setData('text/plain','daymark-task:'+id);e.dataTransfer.effectAllowed='copy'};let due=document.createElement('small');due.textContent=data.categories[t.cat][0]+(t.dueDate?' · Due '+new Date(t.dueDate+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',...(t.dueDate.slice(0,4)!==C.dateKey().slice(0,4)?{year:'numeric'}:{})}):'');if(t.dueDate&&t.dueDate<C.dateKey()&&!t.done)due.className='overdue';let schedule=document.createElement('button');schedule.textContent='Schedule';schedule.disabled=t.done;schedule.onclick=()=>{let start=nextFree(taskDuration(t.cat));if(start===null){notify('No free space for this task on the selected day.');return}placeTemplate('backlog:'+t.id,selected,start)};row.append(check,title,due,schedule);list.append(row)}}
$('addBacklog').onclick=()=>openBacklog();$('showDone').onchange=renderBacklog;$('cancelBacklog').onclick=()=>$('backlogEditor').close();
$('backlogForm').onsubmit=e=>{e.preventDefault();let title=$('backlogTitle').value.trim(),cat=$('backlogCategory').value,due=$('backlogDue').value;if(!title||!data.categories[cat]||due&&!C.isDate(due)){$('backlogError').textContent='Enter a title, an active task, and a valid optional date.';return}
 const filter=$('todoFilter');
 const revealNew=!editingBacklog && filter.value && filter.value!==cat;
 mutate(()=>{let id=editingBacklog||uid(),old=data.backlog[id];data.backlog[id]={...old,userEdited:old?true:false,id,title,cat,notes:$('backlogNotes').value,dueDate:due||null,done:old?.done||false,createdDate:old?.createdDate||C.dateKey()}});
 // The selected filter can be archived. Switch only after saving, once the new category is listed.
 if(revealNew){
   if(!filter.hidden)filter.value=cat;
   backlogVisible=100;
   renderBacklog();
 }
 $('backlogEditor').close()
};
$('deleteBacklog').onclick=()=>{if(!editingBacklog||!confirm('Delete this to-do? Scheduled blocks stay on the calendar. You can Undo.'))return;mutate(()=>C.removeBacklog(data,[editingBacklog]));$('backlogEditor').close()};
function backlogTemplate(id){let t=data.backlog[id.slice(8)];if(!t||t.done)return null;let c=data.categories[t.cat];return {id,cat:t.cat,details:t.title,title:t.title,notes:t.notes,duration:taskDuration(t.cat),backlogId:t.id}}
let appearance=window.desktop.initialTheme||{mode:'system',resolved:'light'};
function applyTheme(){document.documentElement.dataset.theme=appearance.resolved;$('themeSelect').value=appearance.mode}
$('themeSelect').onchange=async()=>{let result=await window.desktop.setTheme($('themeSelect').value);if(result.error){notify('Appearance was not saved: '+result.error);applyTheme();return}appearance=result;applyTheme()};window.desktop.onTheme?.(state=>{appearance=state;applyTheme()});
function renderDaysOff(){$('offList').replaceChildren();for(let [date,annual]of [...(data.daysOff||[]).map(d=>[d,false]),...(data.yearlyDaysOff||[]).map(d=>[d,true])]){let row=document.createElement('div');row.className='itemRow';let label=document.createElement('span');label.textContent=annual?'Every year · '+date:new Date(date+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',year:'numeric',month:'long',day:'numeric'});label.textContent+=(data.holidayNames?.[annual?'yearly':'dates']?.[date]?' · '+data.holidayNames[annual?'yearly':'dates'][date]:'');let remove=document.createElement('button');remove.textContent='Remove';remove.onclick=()=>{mutate(()=>{if(data.holidayNames)delete data.holidayNames[annual?'yearly':'dates'][date];let key=annual?'yearlyDaysOff':'daysOff';data[key]=data[key].filter(d=>d!==date)});renderDaysOff()};row.append(label,remove);$('offList').append(row)}if(!$('offList').children.length)$('offList').textContent='No days off added.'}
$('daysOff').onclick=()=>{endBurst();$('offDate').value=selected;$('offEnd').value='';$('offYearly').checked=false;$('offError').textContent='';renderDaysOff();$('daysOffDialog').showModal()};$('closeDaysOff').onclick=()=>$('daysOffDialog').close();$('addOffDate').onclick=()=>{let from=$('offDate').value,to=$('offEnd').value||from;if(!C.isDate(from)||!C.isDate(to)||to<from||new Date(to)-new Date(from)>3660*86400000){$('offError').textContent='Choose a valid date range of up to 10 years.';return}let list=[];for(let date of C.dates(from,to))list.push($('offYearly').checked?date.slice(5):date);mutate(()=>{let key=$('offYearly').checked?'yearlyDaysOff':'daysOff';data[key]=[...new Set([...(data[key]||[]),...list])].sort()});$('offError').textContent='';renderDaysOff()};
function renderDayTemplates(){$('templateDay').textContent='Save from / apply to '+selected;$('dayTemplateList').replaceChildren();for(let [id,t]of Object.entries(data.dayTemplates||{})){let row=document.createElement('div');row.className='itemRow';let name=document.createElement('input');name.value=t.name;name.setAttribute('aria-label','Rename template '+t.name);name.onchange=()=>{let value=name.value.trim();if(!value||Object.entries(data.dayTemplates).some(([key,other])=>key!==id&&other.name.toLowerCase()===value.toLowerCase())){$('templateError').textContent='Use a unique, non-empty template name.';name.value=t.name;return}mutate(()=>data.dayTemplates[id].name=value);$('templateError').textContent='Template renamed.'};name.maxLength=80;let apply=document.createElement('button');apply.textContent='Apply';apply.onclick=()=>{try{let result;mutate(()=>{result=PlannerPlanning.applyTemplates(data,id,$('templateFrom').value,$('templateThrough').value,[...document.querySelectorAll('[name=templateWeekday]:checked')].map(e=>+e.value),uid,$('templateSkipDaysOff').checked,$('templateAllowOverlap').checked)});$('templateError').textContent=result.added+' blocks added; '+result.skipped+' skipped (duplicate or outside displayed hours).';notify(result.added+' template blocks added across '+result.days+' days')}catch(e){$('templateError').textContent=e.message}};let remove=document.createElement('button');remove.textContent='Delete';remove.onclick=()=>{if(!confirm('Delete the template “'+t.name+'”? Calendar entries stay.'))return;mutate(()=>{delete data.dayTemplates[id]});renderDayTemplates()};let overwrite=document.createElement('button');overwrite.textContent='Replace with this day';overwrite.onclick=()=>{let replacement=C.captureDayTemplate(data,selected,data.dayTemplates[id].name);if(!replacement.blocks.length){$('templateError').textContent='Add blocks to this day first.';return}if(!confirm('Replace this template with the selected day’s schedule?'))return;mutate(()=>data.dayTemplates[id]=replacement);$('templateError').textContent='Template replaced.';renderDayTemplates()};row.append(name,apply,overwrite,remove);$('dayTemplateList').append(row)}if(!$('dayTemplateList').children.length)$('dayTemplateList').textContent='Save a day to create your first template.'}
$('dayTemplates').onclick=()=>{endBurst();$('templateFrom').value=selected;$('templateThrough').value=selected;$('templateError').textContent='';$('dayTemplateName').value='';renderDayTemplates();$('dayTemplateDialog').showModal()};$('closeDayTemplates').onclick=()=>$('dayTemplateDialog').close();$('saveDayTemplate').onclick=()=>{let name=$('dayTemplateName').value.trim();if(!name||name.length>80){$('templateError').textContent='Give the template a name (up to 80 characters).';return}let existingId=Object.keys(data.dayTemplates||{}).find(id=>data.dayTemplates[id].name.toLowerCase()===name.toLowerCase());if(existingId&&!confirm('Overwrite the existing “'+name+'” template with this day?'))return;let t=C.captureDayTemplate(data,selected,name);if(!t.blocks.length){$('templateError').textContent='Add time blocks to this day first.';return}mutate(()=>{(data.dayTemplates??={})[existingId||uid()]=t});$('templateError').textContent='Template saved.';$('dayTemplateName').value='';renderDayTemplates()};
let cleanupSelection=new Set(),cleanupPage=0,cleanupTimer,cleanupCache=null;
function cleanupIndex(){if(!cleanupCache||cleanupCache.revision!==revision){let index=C.carriedIndex(data),items=Object.values(data.backlog).sort((a,b)=>a.title.localeCompare(b.title));cleanupCache={revision,items,status:new Map(items.map(t=>[t.id,C.carriedStatus(data,t,index)]))}}return cleanupCache}
function cleanupItems(){let q=$('cleanupFilter').value.trim().toLowerCase();return cleanupIndex().items.filter(t=>(t.title+' '+t.notes).toLowerCase().includes(q))}
function updateCleanupCount(){$('cleanupStatus').textContent=cleanupSelection.size+' selected · '+Object.keys(data.backlog).length+' total';$('removeSelectedBacklog').disabled=!cleanupSelection.size;$('removeSelectedBacklog').textContent='Remove selected ('+cleanupSelection.size+')'}
function renderCleanup(){cleanupSelection=new Set([...cleanupSelection].filter(id=>data.backlog[id]));$('cleanupList').replaceChildren();let items=cleanupItems();cleanupPage=Math.min(cleanupPage,Math.max(0,Math.ceil(items.length/100)-1));for(let t of items.slice(cleanupPage*100,cleanupPage*100+100)){let row=document.createElement('label');row.className='itemRow';let check=document.createElement('input');check.type='checkbox';check.checked=cleanupSelection.has(t.id);check.onchange=()=>{if(check.checked)cleanupSelection.add(t.id);else cleanupSelection.delete(t.id);updateCleanupCount()};let label=document.createElement('span');label.textContent=t.title;let detail=document.createElement('small');let status=cleanupIndex().status.get(t.id);detail.textContent=(status.completed?'Completed · history kept':'Unfinished')+(t.originId?' · Auto-carried':'')+(status.edited?' · Edited / unverified':'')+(status.scheduled?' · Scheduled':'')+(status.source?' · From '+status.source:'');label.append(detail);row.append(check,label);$('cleanupList').append(row)}let pager=$('cleanupPager');if(!pager){pager=document.createElement('div');pager.id='cleanupPager';$('cleanupList').after(pager)}pager.replaceChildren();let prev=document.createElement('button'),next=document.createElement('button'),label=document.createElement('span');prev.id='cleanupPrev';next.id='cleanupNext';prev.textContent='Previous';next.textContent='Next';prev.disabled=cleanupPage===0;next.disabled=(cleanupPage+1)*100>=items.length;prev.onclick=()=>{cleanupPage--;renderCleanup()};next.onclick=()=>{cleanupPage++;renderCleanup()};label.textContent=' Page '+(cleanupPage+1)+' of '+Math.max(1,Math.ceil(items.length/100))+' · '+items.length+' matching items ';pager.append(prev,label,next);updateCleanupCount()}
$('manageBacklog').onclick=()=>{endBurst();cleanupPage=0;cleanupCache=null;cleanupSelection.clear();$('cleanupFilter').value='';$('cleanupError').textContent='';renderCleanup();$('cleanupDialog').showModal()};$('closeCleanup').onclick=()=>$('cleanupDialog').close();$('cleanupFilter').oninput=()=>{clearTimeout(cleanupTimer);cleanupTimer=setTimeout(()=>{cleanupPage=0;renderCleanup()},150)};$('selectAllBacklog').textContent='Select all matching';$('selectAllBacklog').onclick=()=>{cleanupItems().forEach(t=>cleanupSelection.add(t.id));renderCleanup()};$('selectNoneBacklog').onclick=()=>{cleanupSelection.clear();renderCleanup()};$('removeOldCarried').onclick=()=>{let age=+$('cleanupAge').value;if(!Number.isInteger(age)||age<0||age>36500){$('cleanupError').textContent='Choose 0–36500 days.';return}cleanupSelection=new Set(C.oldCarriedItems(data,age));$('cleanupFilter').value='';$('cleanupError').textContent='Only verified untouched, unfinished, never-scheduled items are preselected. Edited, completed, scheduled or unverified items need manual selection.';renderCleanup()};
async function removeBacklogBatch(ids){ids=ids.filter(id=>data.backlog[id]);if(!ids.length){$('cleanupError').textContent='No matching items.';return}if(!confirm('Remove '+ids.length+' backlog items? Calendar blocks stay. You can Undo this batch.'))return;try{await flush();let backup=await window.desktop.checkpoint();if(backup.error)throw Error(backup.error);mutate(()=>C.removeBacklog(data,ids));cleanupSelection.clear();$('cleanupError').textContent=ids.length+' items removed. Use Undo to restore this batch.';renderCleanup()}catch(e){$('cleanupError').textContent='Nothing removed: '+e.message}}
$('removeSelectedBacklog').onclick=()=>removeBacklogBatch([...cleanupSelection]);$('clearCompleted').onclick=()=>removeBacklogBatch(Object.values(data.backlog).filter(t=>t.done).map(t=>t.id));
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initialize,{once:true});else queueMicrotask(initialize);

function legacyEntries(){let rows=[];for(let [date,day]of Object.entries(data.days))for(let kind of ['legacyActual','legacyQuarantine'])for(let [index,value]of (day[kind]||[]).entries())rows.push({date,kind,index,record:kind==='legacyQuarantine'?value.record:value,reason:kind==='legacyQuarantine'?value.reason:'Legacy actual-time entry'});return rows}
function updateLegacyReview(){let n=legacyEntries().length;$('legacyReview').hidden=!n;$('legacyReview').textContent='Review '+n+' legacy entr'+(n===1?'y':'ies')}
function renderLegacy(){let rows=legacyEntries();$('legacyRows').replaceChildren();for(let item of rows){let row=document.createElement('div'),text=document.createElement('p'),convert=document.createElement('button'),remove=document.createElement('button');text.style.whiteSpace='pre-wrap';text.textContent=item.date+' · '+item.reason+'\n'+JSON.stringify(item.record,null,2);convert.textContent='Convert to calendar block';convert.dataset.action='convert';convert.onclick=()=>{let b=item.record||{},cat=Object.hasOwn(data.categories,b.cat)?b.cat:activeTasks()[0];$('legacyDialog').close();openEditor(item.date,{cat,details:typeof b.details==='string'?b.details:typeof b.title==='string'?b.title:'Legacy entry',notes:typeof b.notes==='string'?b.notes:JSON.stringify(b),start:C.timing(b)?b.start:data.start*60,end:C.timing(b)?b.end:data.start*60+30});legacySource=item;};remove.textContent='Remove';remove.dataset.action='remove';remove.onclick=()=>{if(!confirm('Remove this preserved legacy entry? You can Undo this.'))return;mutate(()=>data.days[item.date][item.kind].splice(item.index,1));renderLegacy()};row.append(text,convert,remove);$('legacyRows').append(row)}if(!rows.length)$('legacyRows').textContent='No legacy entries remain.'}
$('legacyReview').onclick=()=>{endBurst();renderLegacy();$('legacyDialog').showModal()};$('closeLegacy').onclick=()=>$('legacyDialog').close();

async function showHolidayUpgradeNotice(){if(!data.holidayMigrationSeriesIds?.some(id=>data.recurrences.some(r=>r.id===id&&r.skipDaysOff)))return;try{let status=await window.desktop.holidayNotice?.(false);$('holidayUpgradeNotice').hidden=!!status?.acknowledged}catch{$('holidayUpgradeNotice').hidden=false}}
$('dismissHolidayNotice').onclick=async()=>{try{let status=await window.desktop.holidayNotice?.(true);if(status?.error)throw Error(status.error);$('holidayUpgradeNotice').hidden=true}catch(e){notify('Could not remember this notice: '+e.message)}};$('reviewHolidaySettings').onclick=()=>$('recurringList').click();

function entryText(b){return [b.details,b.notes].filter(Boolean).join('\n\n')}
function entryFields(text){let source=$('scope').value==='series'?data.recurrences.find(r=>r.id===editing?.seriesId):editing;if(source&&text===entryText(source))return {details:source.details||'',notes:source.notes||''};let end=text.indexOf('\n\n');if(end>0&&end<=160)return {details:text.slice(0,end),notes:text.slice(end+2)};return text.length<=160?{details:text,notes:''}:{details:'',notes:text}}

const blockMenu=document.createElement('div');blockMenu.id='blockContextMenu';blockMenu.hidden=true;blockMenu.setAttribute('role','menu');document.body.append(blockMenu);
let blockMenuOpener=null;
function closeBlockMenu(restoreFocus=false){
 if(blockMenu.hidden)return;
 blockMenu.hidden=true;
 if(restoreFocus && blockMenuOpener?.isConnected)blockMenuOpener.focus({preventScroll:true});
 blockMenuOpener=null;
}
function showBlockMenu(e,date,b){if(!b){showPasteBlock(date,slot(e,e.target.closest('.lane')));return}
 blockMenuOpener=e.target.closest('.block,.month-event');
 blockMenu.replaceChildren();const actions=[['Edit block',()=>openEditor(date,b),'contextEdit'],['Edit or delete similar…',()=>manageSimilar(date,b),'contextSimilar'],['Copy with notes',()=>copyCalendarBlock(b,true),'copyBlockNotes'],['Copy without notes',()=>copyCalendarBlock(b,false),'copyBlockOnly']];if(copiedBlock)actions.push(['Paste copied block…',()=>showPasteBlock(date,b.start),'contextPaste']);actions.push(['Delete block',()=>{deleteCalendarBlock(date,b);notify('Block deleted. Undo restores it.')},'contextDelete']);for(let [title,action,id]of actions){let button=document.createElement('button');button.id=id;button.textContent=title;button.setAttribute('role','menuitem');button.setAttribute('aria-label',title);button.onclick=()=>{
   closeBlockMenu(id==='copyBlockNotes'||id==='copyBlockOnly');
   action();
  };
  blockMenu.append(button)}blockMenu.hidden=false;blockMenu.style.left=Math.max(0,Math.min(e.clientX,innerWidth-blockMenu.offsetWidth-8))+'px';blockMenu.style.top=Math.max(0,Math.min(e.clientY,innerHeight-blockMenu.offsetHeight-8))+'px';blockMenu.firstChild.focus()}
blockMenu.addEventListener('keydown',event=>{
 const items=[...blockMenu.children],index=items.indexOf(document.activeElement);
 if(event.key==='ArrowDown'||event.key==='ArrowUp'){
   event.preventDefault();
   items[(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length].focus();
 }
 if(event.key==='Tab')closeBlockMenu();
});
document.addEventListener('pointerdown',e=>{if(!blockMenu.contains(e.target))closeBlockMenu()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeBlockMenu(true)});
