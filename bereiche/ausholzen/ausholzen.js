(function(){
'use strict';
const $=id=>document.getElementById(id),db=firebase.firestore(),auth=firebase.auth(),towns=db.collection('ausholzen_gemeinden'),lines=db.collection('ausholzen_leitungen_v2'),originals=db.collection('ausholzen_originale'),stamp=()=>firebase.firestore.FieldValue.serverTimestamp();
// Abschnitte verwenden die bestehende Elternsammlung und bleiben so im Backup.
let ms=localStorage.getItem('ausholzenSpannung')==='LRMT';
const voltage=()=>ms?'LRMT':'LRBT';
const sectionId=name=>'ms:'+encodeURIComponent(name.normalize('NFC').toLowerCase());
const inView=t=>ms?t.id.startsWith('ms:')||items.some(x=>x.gemeindeId===t.id&&x.leitungstyp==='LRMT'):!t.id.startsWith('ms:');
function setVoltage(next){
 ms=next;
 localStorage.setItem('ausholzenSpannung',voltage());
 $('search').value='';$('filter').value='';
 $('lineForm').reset();$('municipalityForm').reset();
 for(const id of ['lineAdmin','municipalityAdmin','msImport'])$(id).open=false;
}
function switchVoltage(next){
 if(ms===next||busy||historyMoving||!ready.every(Boolean))return;
 closeOverlays();setVoltage(next);
 pendingRestore=pendingLine=focusLine=selected=selectedStation=null;
 writeHistory(null,null);tell('');render();
}
$('nsTab').onclick=()=>switchVoltage(false);
$('msTab').onclick=()=>switchVoltage(true);

let publicItems=[],privateItems=new Map();
let municipalities=[],items=[],selected=null,subscriptions=[],ready=[false,false],cached=[true,true],busy=false;
// Die Mitarbeiteransicht lädt keine Originale und blendet deren Bearbeitung aus.
const adminView=()=>auth.currentUser?.uid===LagerAccess.MASTER && LagerAccess.showClearingOriginals();
const writable=()=>!!auth.currentUser&&LagerAccess.write('ausholzen');
const online=()=>ready.every(Boolean)&&cached.every(v=>!v);
const name=()=>String(localStorage.getItem('lagerUsername')||auth.currentUser?.email||'').slice(0,120);
const labels={offen:'Offen',inArbeit:'In Arbeit',erledigt:'✓ Erledigt'};
 // Geografische Reihenfolge der Gemeindegruppen (Sense-Unterland bis Oberland).
 const municipalityOrder=new Map(["Wünnewil-Flamatt","Überstorf","Schmitten","St. Antoni","Heitenried","Tafers","St. Ursen","Alterswil","Rechthalten","Tentlingen","Giffers","Brünisried","St. Silvester","Plasselb","Plaffeien"].map((town,index)=>[municipalityKey(town),index]));
 function municipalityKey(value){return String(value??'').trim().toLocaleLowerCase('de-CH').replace(/[\s.\-]+/g,'');}
 function municipalityRank(value){
 return municipalityKey(value)==='schwarzsee'?municipalityOrder.size+1:(municipalityOrder.get(municipalityKey(value))??municipalityOrder.size);
}
 function compareMunicipalities(a,b){
 return municipalityRank(a.name)-municipalityRank(b.name)||a.name.localeCompare(b.name,'de-CH');
}
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
function button(label,fn,cls,disabled=false){const b=el('button',label,cls);b.type='button';b.disabled=disabled;b.addEventListener('click',fn);return b;}
function closeAdminMenus(except=null,restoreFocus=false){
 for(const menu of document.querySelectorAll('#clearing .cl-admin-menu[open]')){
  if(menu===except)continue;
  menu.open=false;if(restoreFocus)menu.querySelector('summary').focus();
 }
}
function lineMenu(x,blocked,members,group=false){
 const admin=adminView(),manageLine=admin&&!group;
 const menu=el('details',undefined,'cl-admin-menu'),toggle=el('summary','⋮');
 toggle.setAttribute('aria-label','Weitere Aktionen für '+(group?(x.groupName||'Verknüpfte Leitungen'):lineLabel(x)+(x.abschnitt?' · '+x.abschnitt:'')));
 const panel=el('div',undefined,'cl-admin-panel');
 const action=(label,fn,cls,disabled=blocked)=>button(label,()=>{menu.open=false;toggle.focus();fn();},cls,disabled);
 if(manageLine){
  panel.append(action('Bearbeiten',()=>editLine(x)));
  panel.append(action('Leitungen verknüpfen',()=>editGroup(x)));
  panel.append(action('Standort ändern',()=>editLocation(x)));
 }
 if(group||members.length===1){
  const message=members.length===1?'Status auf offen zurücksetzen? Beginn und Ende werden entfernt.':
   'Status aller verknüpften Leitungen auf offen zurücksetzen? Beginn und Ende werden entfernt.';
  panel.append(action('Status zurücksetzen',()=>{if(confirm(message))transition(x,'offen');},undefined,blocked||members.every(y=>y.status==='offen')));
 }
 if(manageLine)panel.append(action('Löschen',()=>{if(confirm(lineLabel(x)+' endgültig löschen?'))operate(()=>{const batch=db.batch();batch.delete(lines.doc(x.id));batch.delete(originals.doc(x.id));return batch.commit();});},'cl-delete'));
 toggle.addEventListener('click',()=>closeAdminMenus(menu));
 menu.append(toggle,panel);return menu;
}
document.addEventListener('click',event=>{if(!event.target.closest('#clearing .cl-admin-menu'))closeAdminMenus();});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&document.querySelector('#clearing .cl-admin-menu[open]')){event.preventDefault();closeAdminMenus(null,true);}});
function tell(message,error=false){$('feedback').textContent=message;$('feedback').dataset.error=String(error);}
let copyToastTimer;
function copyFeedback(message,error=false){
 const toast=$('copyToast');
 clearTimeout(copyToastTimer);
 toast.dataset.error=String(error);toast.textContent=message;
 copyToastTimer=setTimeout(()=>{toast.textContent='';},2200);
}
async function copyLineNumber(number){
 try{
  if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');
  await navigator.clipboard.writeText(number);
 }catch{
  const field=el('textarea');field.value=number;field.readOnly=true;
  Object.assign(field.style,{position:'fixed',left:'0',top:'0',opacity:'0',pointerEvents:'none'});
  const focused=document.activeElement;document.body.append(field);
  let copied=false;
  try{field.focus({preventScroll:true});field.select();field.setSelectionRange(0,field.value.length);copied=document.execCommand('copy');}catch{}finally{field.remove();focused?.focus({preventScroll:true});}
  if(!copied){copyFeedback('Kopieren nicht möglich.',true);return;}
 }
 copyFeedback(number+' kopiert');
 try{navigator.vibrate?.(35);}catch{}
}
function enableLineCopy(node,number){
 node.classList.add('cl-copy-number');
 node.tabIndex=0;node.setAttribute('role','button');
 node.setAttribute('aria-label',number+' kopieren');node.title='Zum Kopieren lange drücken';
 let press=null;
 const cancel=()=>{press=null;};
 node.addEventListener('pointerdown',event=>{
  if(event.button!==0||event.isPrimary===false)return;
  press={id:event.pointerId,x:event.clientX,y:event.clientY,start:event.timeStamp};
 });
 node.addEventListener('pointermove',event=>{
  if(press?.id===event.pointerId&&Math.hypot(event.clientX-press.x,event.clientY-press.y)>10)cancel();
 });
 node.addEventListener('pointerleave',cancel);
 node.addEventListener('pointercancel',cancel);
 node.addEventListener('contextmenu',event=>{if(press)event.preventDefault();});
 node.addEventListener('pointerup',event=>{
  if(!press||press.id!==event.pointerId)return;
  const long=event.timeStamp-press.start>=500&&Math.hypot(event.clientX-press.x,event.clientY-press.y)<=10;
  cancel();if(long){event.preventDefault();void copyLineNumber(number);}
 });
 node.addEventListener('keydown',event=>{
  if(!event.repeat&&(event.key==='Enter'||event.key===' ')){event.preventDefault();void copyLineNumber(number);}
 });
}
function date(t){return t?.toDate? t.toDate().toLocaleString('de-CH'):'';}
function counts(list){return ['offen','inArbeit','erledigt'].map(s=>list.filter(x=>x.status===s).length);}
function locationValue(value){if(!value.trim())return {lat:null,lng:null};const parts=value.trim().split(/\s*[,;]\s*/);if(parts.length!==2||parts.some(x=>!x||!Number.isFinite(Number(x))))throw Error('Bitte Breitengrad, Längengrad eingeben.');const [lat,lng]=parts.map(Number);if(Math.abs(lat)>90||Math.abs(lng)>180)throw Error('Ungültige Koordinaten.');return {lat,lng};}
let selectedStation=null;
const expandedDone=new Set();
const previousStatuses=new Map();
const ownWork=x=>x.status==='inArbeit'&&x.startedBy===auth.currentUser?.uid;
let pendingLine=null,focusLine=null,pendingRestore=null;
function openLinkedLine(){
 if(pendingLine===null||!ready.every(Boolean))return;
 const line=items.find(x=>x.id===pendingLine||(adminView()&&x.legacyId===pendingLine)),town=line&&municipalities.find(t=>t.id===line.gemeindeId);
 if(!line||!town){if(!cached.some(Boolean)){pendingLine=null;tell('Die verlinkte Leitung wurde nicht gefunden oder ist nicht mehr verfügbar.',true);}return;}
 setVoltage(line.leitungstyp==='LRMT');writeHistory(null,null,null,true);
 pushPath(town.id,ms?null:stationOf(line));
 selected=town.id;selectedStation=ms?null:stationOf(line);focusLine=line.id;pendingLine=null;
 $('search').value='';$('filter').value='';
}
const stationOf=line=>line.stationKey||'';
const publicLineLabel=x=>x.nummer||'Bezeichnung noch nicht hinterlegt';
const lineLabel=x=>adminView()&&x.originalNummer?x.originalNummer:publicLineLabel(x);
const stationText=x=>x.stationsnummer||'Bezeichnung noch nicht hinterlegt';
const stationLabel=station=>{
 const x=items.find(y=>y.leitungstyp===voltage()&&y.gemeindeId===selected&&stationOf(y)===station);
 if(!x)return 'Station';
 return adminView()&&x.originalStation?[x.originalStation,stationText(x)].join(' · '):stationText(x);
};
const mergeItems=()=>{items=publicItems.map(x=>({...x,...(adminView()?privateItems.get(x.id)||{}:{})}));};
// Bei Mittelspannung ist gemeindeId der Leitungsabschnitt. Die Stationskennung zählt nur bei Niederspannung.
const sameGroupScope=(x,y)=>x.leitungstyp===y.leitungstyp&&x.gemeindeId===y.gemeindeId&&
 (x.leitungstyp==='LRMT'||stationOf(x)===stationOf(y));
const groupMembers=x=>x.groupId?items.filter(y=>y.groupId===x.groupId&&sameGroupScope(x,y)):[x];
function editGroup(x){
 if(!adminView()||!online()||busy)return;
 const dialog=el('dialog'),form=el('form'),title=el('h2','Leitungen verknüpfen'),hint=el('p','Alle Nummern derselben physischen Leitung auswählen.','cl-meta');
 dialog.id='groupDialog';title.id='groupTitle';dialog.setAttribute('aria-labelledby',title.id);form.id='groupForm';
 const candidates=items.filter(y=>sameGroupScope(x,y));
 const existing=groupMembers(x),checks=new Map();
 const groupName=el('input');groupName.maxLength=120;groupName.placeholder='Gruppenname (optional)';groupName.value=x.groupName||'';
 const header=el('header');header.append(title,hint);
 const nameLabel=el('label','Gruppenname (optional)');nameLabel.className='cl-group-name';groupName.placeholder='z. B. Freileitung Dorf';nameLabel.append(groupName);
 const list=el('div',undefined,'cl-group-options');list.setAttribute('role','group');list.setAttribute('aria-label','Leitungen auswählen');
 const counter=el('p',undefined,'cl-group-counter');counter.setAttribute('aria-live','polite');
 form.append(header,nameLabel,counter,list);
 for(const y of candidates){
  const label=el('label'),check=el('input');check.type='checkbox';check.checked=existing.some(z=>z.id===y.id);check.disabled=!!y.groupId&&y.groupId!==x.groupId;
  label.className='cl-group-option';const text=el('span',undefined,'cl-group-option-text');text.append(el('strong',lineLabel(y)+(y.nummer?' · '+y.nummer:'')+(y.abschnitt?' · '+y.abschnitt:'')));if(check.disabled)text.append(el('small','Bereits in anderer Gruppe'));
  label.append(check,text);list.append(label);checks.set(y.id,check);check.addEventListener('change',refreshSelection);
 }
 const error=el('p',undefined,'cl-group-error');error.setAttribute('role','alert');
 const footer=el('footer'),cancel=button('Abbrechen',()=>dialog.close()),save=button('Verknüpfung speichern',()=>persist(false),'cl-primary'),unlink=button('Gruppe auflösen',()=>persist(true));
 footer.append(cancel);if(x.groupId){unlink.classList.add('cl-group-unlink');footer.append(unlink);}footer.append(save);form.append(error,footer);dialog.append(form);$('clearing').append(dialog);refreshSelection();
 function refreshSelection(){const count=[...checks.values()].filter(check=>check.checked).length;counter.textContent=count+' von '+candidates.length+' Leitungen ausgewählt';save.disabled=count<2;}
 form.addEventListener('submit',e=>e.preventDefault());dialog.addEventListener('close',()=>{dismissOverlay(dialog.id);dialog.remove();});dialog.showModal();pushOverlay(dialog.id);
 async function persist(remove){
  const chosen=remove?[]:candidates.filter(y=>checks.get(y.id).checked);
  if(!remove&&chosen.length<2){error.textContent='Mindestens zwei Leitungen auswählen.';return;}
  const affected=candidates.filter(y=>existing.some(z=>z.id===y.id)||chosen.some(z=>z.id===y.id));
  if(affected.length>400){error.textContent='Zu viele Leitungen.';return;}
  const id=remove?'':x.groupId||crypto.randomUUID();
  const label=groupName.value.trim();
  for(const control of form.elements)control.disabled=true;
  const saved=await operate(()=>db.runTransaction(async tx=>{
   const refs=affected.map(y=>lines.doc(y.id)),snaps=await Promise.all(refs.map(ref=>tx.get(ref)));
   for(let i=0;i<affected.length;i++){const y=affected[i],d=snaps[i].data();if(!snaps[i].exists||d.leitungstyp!==y.leitungstyp||d.gemeindeId!==y.gemeindeId||stationOf(d)!==stationOf(y)||(d.groupId||'')!==(y.groupId||'')||(d.groupName||'')!==(y.groupName||''))throw Error('Gruppe wurde inzwischen geändert. Bitte erneut öffnen.');}
   refs.forEach((ref,i)=>{const keep=chosen.some(y=>y.id===affected[i].id);tx.update(ref,{groupId:keep?id:'',groupName:keep?label:'',updatedAt:stamp()});});
  }));
  if(saved)dialog.close();else{error.textContent=$('feedback').textContent;for(const control of form.elements)control.disabled=false;for(const y of candidates)if(y.groupId&&y.groupId!==x.groupId)checks.get(y.id).disabled=true;refreshSelection();}
 }
}
const viewPositions=new Map();
const viewKey=(town,station)=>JSON.stringify([voltage(),town,station]);
const levelFor=(town,station)=>town===null?1:station===null?2:3;
function navIcon(kind){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.8');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');
 const path=document.createElementNS(svg.namespaceURI,'path');
 path.setAttribute('d',kind==='town'?'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0ZM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z':kind==='station'?'M12 2v20M5 7h14M7 4v3M17 4v3M3 12h18M5 9v3M19 9v3M9 22h6':'M9 6l6 6-6 6');
 svg.append(path);return svg;
}
function actionIcon(kind){
 const paths={copy:'M8 8h12v12H8zM16 4H4v12',note:'M4 4h16v12H9l-5 4zM8 8h8M8 12h5',play:'m8 5 12 7-12 7z',check:'m5 12 4 4 10-10',down:'m6 9 6 6 6-6'};
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.8');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[kind]);svg.append(path);return svg;
}
function updateFilterUI(){
 const status=$('filter').value;
 for(const b of $('clearing').querySelectorAll('[data-status-filter]'))b.setAttribute('aria-pressed',String(status===b.dataset.statusFilter));
 $('filterIndicator').hidden=!status;
 $('activeFilter').hidden=!status;
 $('activeFilterText').textContent=[status?labels[status]:''].filter(Boolean).join(' · ');
}
for(const b of $('clearing').querySelectorAll('[data-status-filter]'))b.addEventListener('click',()=>{$('filter').value=$('filter').value===b.dataset.statusFilter?'':b.dataset.statusFilter;render();});
$('filterToggle').addEventListener('click',()=>{
 if(historyMoving)return;
 if($('filterPanel').hidden){setFilterPanel(true);pushOverlay('filter');}
 else dismissOverlay('filter');
});
$('resetFilters').addEventListener('click',()=>{$('filter').value='';render();$('filterToggle').focus();});
// Real same-document history entries for all three levels (including direct search/deep links).
const historyKey='ausholzenNavigation';
let historyMoving=false,historyActive=false,queuedNavigation=null;
function entry(state=history.state){return state?.[historyKey]||null;}
function writeHistory(town,station,overlay=null,replace=false){
 const state={...history.state,[historyKey]:{town,station,overlay,ms}};
 history[replace?'replaceState':'pushState'](state,'');
}
function pushPath(town,station){
 if(town!==null&&entry()?.town!==town)writeHistory(town,null);
 if(station!==null&&(entry()?.station!==station||entry()?.town!==town))writeHistory(town,station);
}
function setFilterPanel(open){
 $('filterPanel').hidden=!open;$('filterToggle').setAttribute('aria-expanded',String(open));
}
function pushOverlay(id){
 if(historyActive&&!historyMoving)writeHistory(selected,selectedStation,id);
}
function dismissOverlay(id){
 if(!historyActive)return;
 if(entry()?.overlay===id&&!historyMoving){historyMoving=true;history.back();}
 else if(id==='filter')setFilterPanel(false);
}
function closeOverlays(){
 setFilterPanel(false);closeAdminMenus();
 for(const dialog of [noteDialog,editDialog,locationDialog,$('groupDialog')])if(dialog?.open)dialog.close();
}
function applyView(town,station,restoring=false,lineId=null){
 if(town===selected&&station===selectedStation){
  if(lineId!==null){focusLine=lineId;render();}
  return;
 }
 const direction=levelFor(town,station)<levelFor(selected,selectedStation)?'back':'forward';
 viewPositions.set(viewKey(selected,selectedStation),{scroll:window.scrollY,filter:$('filter').value});
 const previous=restoring?viewPositions.get(viewKey(town,station)):null;
 const keepFilters=direction==='forward'||(!!searchQuery()&&town!==null&&selected===town);
 pendingLine=null;pendingRestore=null;focusLine=lineId;selected=town;selectedStation=station;
 if(previous){$('filter').value=previous.filter;}
 else if(!keepFilters){$('filter').value='';}
 $('municipalityAdmin').open=false;$('lineAdmin').open=false;
 setFilterPanel(false);closeAdminMenus();
 tell('');render();
 const root=$('results');root.classList.remove('cl-enter-forward','cl-enter-back');
 void root.offsetWidth;root.classList.add('cl-enter-'+direction);
 if(lineId===null){$('viewTitle').focus({preventScroll:true});window.scrollTo({top:previous?.scroll||0,behavior:'instant'});}
}
function navigate(town,station,lineId=null){
 if(!historyActive||historyMoving)return;
 const current=entry();
 if(current?.overlay){queuedNavigation=[town,station,lineId];dismissOverlay(current.overlay);return;}
 if(town===selected&&station===selectedStation){applyView(town,station,false,lineId);return;}
 const distance=levelFor(current?.town??null,current?.station??null)-levelFor(town,station);
 if(distance>0&&(town===null||town===current?.town)){
  historyMoving=true;history.go(-distance);return;
 }
 pushPath(town,station);applyView(town,station,false,lineId);
}
function restoreHistory(state){
 if(ms!==!!state.ms){setVoltage(!!state.ms);selected=selectedStation=null;render();}
 const town=municipalities.some(t=>t.id===state.town)?state.town:null;
 const station=town!==null&&items.some(x=>x.gemeindeId===town&&stationOf(x)===state.station)?state.station:null;
 applyView(town,station,true);
}
window.addEventListener('popstate',event=>{
 historyMoving=false;
 if(!historyActive)return;
 const state=entry(event.state);
 if(!state)return; // Do not intercept normal browser navigation outside Ausholzen.
 if(savingNote||savingLine||savingLocation){
  const dialog=[noteDialog,editDialog,locationDialog].find(d=>d.open);
  if(dialog){writeHistory(selected,selectedStation,dialog.id);return;}
 }
 closeOverlays();
 if(!ready.every(Boolean)){pendingRestore=state;pendingLine=null;}
 else restoreHistory(state);
 if(state.overlay==='filter')setFilterPanel(true);
 // Forward navigation must not reopen stale edit forms.
 if(state.overlay&&state.overlay!=='filter'){historyMoving=true;history.back();return;}
 if(queuedNavigation){const target=queuedNavigation;queuedNavigation=null;navigate(...target);}
});
function initializeHistory(){
 const current=entry();
 historyActive=true;historyMoving=false;queuedNavigation=null;
 history.scrollRestoration='manual';
 if(current){
  pendingLine=null;pendingRestore=current;
  if(current.overlay)writeHistory(current.town,current.station,null,true);
 }else writeHistory(null,null,null,true);
}
function showPath(town,stationOpen,visibleLines){
 const level=levelFor(selected,selectedStation),path=$('clearingPath');
 $('viewLevel').textContent='Schritt '+level+' von 3 · '+['Gemeinden','Ortschaften','Leitungen'][level-1];
 $('viewTitle').textContent=stationOpen?stationLabel(selectedStation):town?.name||'Ausholzen';
 const placeCount=town&&!stationOpen?new Set(visibleLines.map(stationOf)).size:0;
 $('subtitle').textContent=stationOpen?town.name+' · '+stationLabel(selectedStation)+' · '+visibleLines.length+' '+(visibleLines.length===1?'Leitung':'Leitungen'):town?'Ortschaft auswählen · '+placeCount+' '+(placeCount===1?'Ortschaft':'Ortschaften'):'Gemeinde auswählen';
 path.replaceChildren();
 const separator=()=>{const node=el('span','›','cl-path-separator');node.setAttribute('aria-hidden','true');path.append(node);};
 const crumb=(label,action)=>{if(action)path.append(button(label,action));else{const current=el('span',label);current.setAttribute('aria-current','page');path.append(current);}};
 if(ms){
  $('viewLevel').textContent=town?'Schritt 2 von 2 · Leitungen':'Schritt 1 von 2 · Leitungsabschnitte';
  $('subtitle').textContent=town?'Mittelspannung · '+visibleLines.length+(visibleLines.length===1?' Leitung':' Leitungen'):'Leitungsabschnitt auswählen';
 }
 crumb(ms?'Leitungsabschnitte':'Gemeinden',town?()=>navigate(null,null):null);
 if(town){separator();crumb(town.name,stationOpen?()=>navigate(town.id,null):null);}
 if(stationOpen){separator();crumb(stationLabel(selectedStation),null);}
}
$('results').addEventListener('animationend',event=>{if(event.target===$('results'))$('results').classList.remove('cl-enter-forward','cl-enter-back');});

function searchQuery(){return $('search').value.trim().toLocaleLowerCase('de-CH');}
function includesQuery(value,query){return String(value??'').toLocaleLowerCase('de-CH').includes(query);}
function matchesSection(name,query){
 const fold=s=>s.toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue');
 return fold(query).split(/[\s–-]+/).every(word=>fold(name).includes(word));
}
function matchesLine(line,query,townName=''){
 return !query||(ms&&matchesSection(townName,query))||(ms&&line.originalNummer&&includesQuery(line.originalNummer.replace('-',''),query))||[townName,line.nummer,line.stationsnummer,line.originalNummer,line.originalStation,line.abschnitt,line.bemerkung,line.groupName].some(value=>includesQuery(value,query));
}
function matchesFilters(line){
 return (!$('filter').value||line.status===$('filter').value);
}
function highlight(node,value,query){
 const text=String(value??'');
 if(!query){node.append(document.createTextNode(text));return;}
 const lower=text.toLocaleLowerCase('de-CH');
 let start=0,index;
 while((index=lower.indexOf(query,start))!==-1){
  node.append(document.createTextNode(text.slice(start,index)),el('mark',text.slice(index,index+query.length),'cl-match'));
  start=index+query.length;
 }
 node.append(document.createTextNode(text.slice(start)));
}
function resultText(count){return count+' Treffer';}
function openSearchLine(line){
 if(!line)return;
 const town=municipalities.find(t=>t.id===line.gemeindeId);
 if(!town)return;
 navigate(town.id,ms?null:stationOf(line),line.id);
}
function appendProgress(card,open,lines,kind,query='',matchCount=0){
 const [offen,inArbeit,erledigt]=counts(lines);
 card.classList.add('cl-choice');
 const name=el('span',undefined,'cl-choice-name');name.append(navIcon(kind));highlight(name,open.textContent,query);
 const trailing=el('span',undefined,'cl-choice-trailing');if(query)trailing.append(el('span',resultText(matchCount),'cl-hit-count'));trailing.append(el('span',erledigt+'/'+lines.length+' erledigt'),navIcon('chevron'));
 open.replaceChildren(name,trailing);
 const bar=el('span',undefined,'cl-progress');
 bar.setAttribute('aria-hidden','true');
 for(const count of [erledigt,inArbeit]){
  const segment=el('span');
  segment.style.width=(lines.length?count/lines.length*100:0)+'%';
  bar.append(segment);
 }
 open.append(bar,el('span',offen+' offen · '+inArbeit+' in Arbeit · '+erledigt+' erledigt','cl-meta'));card.append(open);
}

function showStations(root,lines,filtered,query){
 const matchingLines=new Set(filtered);
 const groups=new Map();
 for(const line of lines){
  const station=stationOf(line);
  if(!groups.has(station))groups.set(station,[]);
  groups.get(station).push(line);
 }
 const stations=[...groups.keys()].sort((a,b)=>{
  return stationLabel(a).localeCompare(stationLabel(b),'de-CH',{numeric:true});
 });
 for(const station of stations){
  const group=groups.get(station);
  const caption=stationLabel(station);
  const hits=group.filter(line=>matchingLines.has(line));
  if(!hits.length)continue;
  const card=el('article');
  const open=button(caption,()=>navigate(selected,station),'cl-municipality');
  appendProgress(card,open,group,'station',query,hits.length);
  root.append(card);
 }
}
function render(){
 if(pendingRestore&&ready.every(Boolean)){
  const state=pendingRestore;pendingRestore=null;if(ms!==!!state.ms)setVoltage(!!state.ms);
  selected=municipalities.some(t=>t.id===state.town)?state.town:null;
  selectedStation=selected!==null&&items.some(x=>x.gemeindeId===selected&&stationOf(x)===state.station)?state.station:null;
 }
 openLinkedLine();
 const town=municipalities.find(t=>t.id===selected);if(selected&&!town)selected=null;
 const scoped=items.filter(x=>x.leitungstyp===voltage()&&(!selected||x.gemeindeId===selected));
 if(!selected||(selectedStation!==null&&ready[1]&&!cached[1]&&!scoped.some(line=>stationOf(line)===selectedStation)))selectedStation=null;
 const stationOpen=selectedStation!==null;
 const visibleLines=stationOpen?scoped.filter(line=>stationOf(line)===selectedStation):scoped;
 const changedStatuses=new Set(items.filter(x=>previousStatuses.has(x.id)&&previousStatuses.get(x.id)!==x.status).map(x=>x.id));
 previousStatuses.clear();for(const x of items)previousStatuses.set(x.id,x.status);
 const [a,b,c]=counts(visibleLines);$('openCount').textContent=a;$('workCount').textContent=b;$('doneCount').textContent=c;
 showPath(town,stationOpen,visibleLines);
 $('back').textContent=ms?'← Leitungsabschnitte':stationOpen?'← Ortschaften':'← Gemeinden';

 $('back').hidden=!selected;$('filter').hidden=false;
 updateFilterUI();
 $('msTab').disabled=$('nsTab').disabled=busy||!ready.every(Boolean);
 $('msTab').setAttribute('aria-pressed',String(ms));
 $('nsTab').setAttribute('aria-pressed',String(!ms));
 $('msImport').hidden=!ms||!adminView()||!!selected;
 $('msFile').disabled=busy||!online();
 const parentLabel=ms?'Leitungsabschnitt':'Gemeinde';
 $('municipalityAdmin').querySelector('summary').textContent='＋ '+parentLabel+' hinzufügen';
 $('municipalityForm').elements.name.parentElement.firstChild.nodeValue=parentLabel;
 $('municipalityForm').elements.name.placeholder=ms?'Von – Bis':'';
 for(const form of [$('lineForm'),editForm]){
  const f=form.elements;
  f.nummer.parentElement.firstChild.nodeValue='Leitungsnummer ('+voltage()+')';
  f.nummer.placeholder=voltage()+'-1234';
  for(const field of [f.stationsnummer,f.alternativeStation,f.abschnitt]){
   field.disabled=ms||(form===editForm&&savingLine);field.parentElement.hidden=ms;
  }
 }
 editForm.elements.gemeindeId.parentElement.firstChild.nodeValue=parentLabel;
 $('municipalityAdmin').hidden=!adminView()||!!selected;$('lineAdmin').hidden=!adminView()||!selected;
 $('connection').textContent=online()?'':'Daten werden geladen oder Verbindung fehlt. Änderungen erst bei aktiver Verbindung möglich.';
 const blocked=busy||!online();for(const form of [$('municipalityForm'),$('lineForm')])form.querySelector('button').disabled=blocked;
 const query=searchQuery(),root=$('results');root.replaceChildren();
 const matching=visibleLines.filter(x=>{
  const owner=town||municipalities.find(t=>t.id===x.gemeindeId);
  return owner&&matchesFilters(x)&&matchesLine(x,query,owner.name);
 });
 const searchStatus=$('searchStatus'),direct=$('searchDirect');
 $('searchClear').hidden=!$('search').value;
 searchStatus.hidden=!query;
 searchStatus.textContent=query?(ready.every(Boolean)?matching.length+' '+(matching.length===1?'Leitung gefunden':'Leitungen gefunden'):'Suche läuft …'):'';
 direct.hidden=!query||!ready.every(Boolean)||matching.length!==1||stationOpen||(ms&&!!town);
 direct.onclick=direct.hidden?null:()=>openSearchLine(matching[0]);
 if(!selected){
 for(const t of municipalities.filter(inView).sort(compareMunicipalities)){
  const list=scoped.filter(x=>x.gemeindeId===t.id),hits=matching.filter(x=>x.gemeindeId===t.id);
  if($('filter').value&&!hits.length)continue;
  if(query&&!(ms?matchesSection(t.name,query):includesQuery(t.name,query))&&!hits.length)continue;
  const card=el('article'),open=button(t.name,()=>navigate(t.id,null),'cl-municipality');
  appendProgress(card,open,list,'town',query,hits.length);root.append(card);
 }
 }else{
 if(!ms&&!stationOpen){
  showStations(root,visibleLines,matching,query);
 }else{
 const order={offen:0,inArbeit:1,erledigt:2};
 const groupedRoots=new Map();
 for(const type of ['LRBT','LRMT']){
  const group=matching.filter(x=>x.leitungstyp===type).sort((a,b)=>Number(ownWork(b))-Number(ownWork(a))||order[a.status]-order[b.status]||lineLabel(a).localeCompare(lineLabel(b),'de-CH',{numeric:true})||String(a.abschnitt??'').localeCompare(String(b.abschnitt??'')));
  if(!group.length)continue;root.append(el('h2',type==='LRBT'?'Niederspannung':'Mittelspannung (LRMT)'));
  for(const x of group){
   const card=el('article',undefined,'cl-line-card');card.dataset.status=x.status;card.dataset.lineId=x.id;if(ownWork(x))card.classList.add('cl-own-work');if(changedStatuses.has(x.id))card.classList.add('cl-status-changed');
   if(x.id===focusLine){card.tabIndex=-1;card.style.outline='3px solid #0874ef';if(x.status==='erledigt')expandedDone.add(x.id);}
   const members=groupMembers(x),linked=members.length>1;
   const heading=el('div',undefined,'cl-line-heading');
   const title=el('h2'),number=el('span');highlight(number,lineLabel(x),query);if(adminView()||x.nummer)enableLineCopy(number,lineLabel(x));title.append(number);if(x.abschnitt){title.append(document.createTextNode(' · '));highlight(title,x.abschnitt,query);}heading.append(title);
   if(adminView()||x.nummer){const copy=button('',()=>void copyLineNumber(lineLabel(x)),'cl-icon-button cl-copy-button');copy.append(actionIcon('copy'));copy.setAttribute('aria-label',lineLabel(x)+' kopieren');copy.title='Bezeichnung kopieren';heading.append(copy);}
   if(adminView()||(!linked&&writable()&&x.status!=='offen'))heading.append(lineMenu(x,blocked,members));
   card.append(heading);
   if(adminView()){const alias=el('p',undefined,'cl-meta');highlight(alias,publicLineLabel(x),query);if(x.nummer)enableLineCopy(alias,x.nummer);card.append(alias);}
   const status=el('div',undefined,'cl-status-row'),chip=el('span',labels[x.status],'cl-status-chip');chip.dataset.status=x.status;status.append(chip);
   if(ownWork(x))status.append(el('span','Meine Leitung','cl-own-label'));
   const detail=el('div',undefined,'cl-line-detail');
   if(x.status==='erledigt'){
    const toggle=button('',()=>{detail.hidden=!detail.hidden;if(detail.hidden)expandedDone.delete(x.id);else expandedDone.add(x.id);sync();},'cl-icon-button cl-expand');
    const sync=()=>{toggle.setAttribute('aria-expanded',String(!detail.hidden));toggle.setAttribute('aria-label',detail.hidden?'Details anzeigen':'Details ausblenden');toggle.title=detail.hidden?'Details anzeigen':'Details ausblenden';};
    detail.hidden=!query&&$('filter').value!=='erledigt'&&x.id!==focusLine&&!expandedDone.has(x.id);
    toggle.append(actionIcon('down'));sync();status.append(toggle);
   }
   card.append(status);
   if(!ms){const station=el('p',undefined,'cl-meta cl-line-station');highlight(station,adminView()&&x.originalStation?x.originalStation+' · '+stationText(x):stationText(x),query);detail.append(station);}
   if(x.startedAt)detail.append(el('p','Begonnen: '+x.startedName+' · '+date(x.startedAt),'cl-meta'));
   if(x.finishedAt)detail.append(el('p','Beendet: '+x.finishedName+' · '+date(x.finishedAt),'cl-meta'));
   if(x.bemerkung){const note=el('p',undefined,'cl-note-text');note.append(actionIcon('note'));const content=el('span');highlight(content,x.bemerkung,query);note.append(content);detail.append(note);}
   const actions=el('div',undefined,'cl-actions');
   if(writable()){
    if(!linked&&x.status==='offen'){const start=button('In Arbeit',()=>transition(x,'inArbeit'),'cl-start cl-main-action',blocked);start.prepend(actionIcon('play'));actions.append(start);}
    if(!linked&&x.status==='inArbeit'&&(adminView()||x.startedBy===auth.currentUser.uid)){const finish=button('Beenden',()=>transition(x,'erledigt'),'cl-finish cl-main-action',blocked);finish.prepend(actionIcon('check'));actions.append(finish);}
    const noteButton=button('',()=>editNote(x),'cl-icon-button cl-secondary-action',blocked);
    noteButton.append(actionIcon('note'),el('span','Bemerkung','cl-action-label'));noteButton.setAttribute('aria-label','Bemerkung bearbeiten');noteButton.title='Bemerkung bearbeiten';noteButton.dataset.noteId=x.id;
    actions.append(noteButton);
   }
   if(Number.isFinite(x.lat)&&Number.isFinite(x.lng)){const link=el('a',undefined,'cl-link cl-secondary-action');link.append($('locationIcon').content.cloneNode(true),el('span','Standort öffnen','cl-action-label'));link.setAttribute('aria-label','Standort öffnen');link.title='Standort öffnen';link.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(x.lat+','+x.lng);link.target='_blank';link.rel='noopener noreferrer';actions.append(link);}
   if(actions.children.length)detail.append(actions);card.append(detail);
   if(linked){
    let wrapper=groupedRoots.get(x.groupId);
    if(!wrapper){
     wrapper=el('section',undefined,'cl-linked-group');
     const done=members.filter(y=>y.status==='erledigt').length;
     const active=members.filter(y=>y.status==='inArbeit');
     const groupHeading=el('div',undefined,'cl-line-heading');
     const groupTitle=el('h3','↔ '+(x.groupName||'Verknüpfte Leitungen'));
     groupTitle.style.overflowWrap='anywhere';
     groupHeading.append(groupTitle);
     if(adminView()||(writable()&&members.some(y=>y.status!=='offen')))groupHeading.append(lineMenu(x,blocked,members,true));
     wrapper.append(groupHeading,el('p',done+' von '+members.length+' erledigt','cl-meta'));
     const bar=el('div',undefined,'cl-progress'),segment=el('span');segment.style.width=(done/members.length*100)+'%';bar.append(segment);wrapper.append(bar);
     const groupActions=el('div',undefined,'cl-actions cl-group-actions');
     const open=members.some(y=>y.status==='offen');
     if(writable()){
      if(open){const start=button('In Arbeit',()=>transition(x,'inArbeit'),'cl-start cl-main-action',blocked||active.some(y=>!adminView()&&y.startedBy!==auth.currentUser.uid));start.prepend(actionIcon('play'));groupActions.append(start);}
      if(!open&&active.length){const finish=button('Beenden',()=>transition(x,'erledigt'),'cl-finish cl-main-action',blocked||active.some(y=>!adminView()&&y.startedBy!==auth.currentUser.uid));finish.prepend(actionIcon('check'));groupActions.append(finish);}
     }
     if(groupActions.children.length)wrapper.append(groupActions);
     groupedRoots.set(x.groupId,wrapper);root.append(wrapper);
    }
    wrapper.append(card);
   }else root.append(card);
  }
 }
 }
 }
 if(!root.children.length)root.append(el('p',ready.every(Boolean)?(query?'Keine passenden Einträge in dieser Ansicht. Suche ändern oder zurückgehen.':'Keine Einträge gefunden.'):'Daten werden geladen …'));
 if(focusLine!==null){const target=[...root.querySelectorAll('[data-line-id]')].find(node=>node.dataset.lineId===focusLine);if(target){focusLine=null;target.focus({preventScroll:true});target.scrollIntoView?.({block:'center'});}}
}
async function operate(fn){if(busy||!writable()||!online())return;busy=true;tell('Wird gespeichert …');render();try{await fn();tell('Gespeichert.');return true;}catch(e){tell(e.code==='permission-denied'?'Keine Berechtigung oder Firestore-Regeln noch nicht veröffentlicht.':e.message||'Speichern fehlgeschlagen.',true);}finally{busy=false;render();window.dispatchEvent(new Event('lager-overview-changed'));}}
function transition(x,next){
 const members=groupMembers(x),uid=auth.currentUser?.uid,administrator=adminView(),workerName=name();
 return operate(()=>db.runTransaction(async tx=>{
  if(auth.currentUser?.uid!==uid)throw Error('Benutzer wurde gewechselt.');
  const refs=members.map(y=>lines.doc(y.id)),snaps=await Promise.all(refs.map(ref=>tx.get(ref)));
  const current=snaps.map((snap,i)=>{
   const y=members[i],d=snap.data();
   if(!snap.exists||d.status!==y.status||d.startedBy!==y.startedBy||d.leitungstyp!==y.leitungstyp||d.gemeindeId!==y.gemeindeId||stationOf(d)!==stationOf(y)||(d.groupId||'')!==(y.groupId||''))throw Error('Status oder Gruppe wurde inzwischen geändert.');
   return d;
  });
  if(next==='inArbeit'&&current.some(d=>d.status==='inArbeit'&&!administrator&&d.startedBy!==uid))throw Error('Eine Leitung ist bereits einem anderen Mitarbeiter zugeordnet.');
  if(next==='erledigt'&&current.some(d=>d.status==='offen'))throw Error('Bitte zuerst alle offenen Leitungen in Arbeit setzen.');
  for(let i=0;i<current.length;i++){
   const d=current[i],patch={status:next,updatedAt:stamp()};
   if(d.status===next)continue;
   if(d.status==='erledigt'&&next==='inArbeit')continue;
   if(next==='inArbeit'&&d.status==='offen')Object.assign(patch,{startedBy:uid,startedName:workerName,startedAt:stamp()});
   else if(next==='erledigt'&&d.status==='inArbeit'&&(administrator||d.startedBy===uid))Object.assign(patch,{finishedBy:uid,finishedName:workerName,finishedAt:stamp()});
   else if(next==='offen'&&(d.status==='inArbeit'||d.status==='erledigt'))Object.assign(patch,{startedBy:null,startedName:'',startedAt:null,finishedBy:null,finishedName:'',finishedAt:null});
   else throw Error('Statuswechsel nicht erlaubt.');
   tx.update(refs[i],patch);
  }
 }));
}
function updateField(x,patch){return operate(()=>db.runTransaction(async tx=>{const ref=lines.doc(x.id),snap=await tx.get(ref);if(!snap.exists)throw Error('Leitung wurde gelöscht.');const d=snap.data();if(Object.keys(patch).some(k=>d[k]!==x[k]))throw Error('Eintrag wurde inzwischen geändert. Bitte erneut öffnen.');tx.update(ref,{...patch,updatedAt:stamp()});}));}
const noteDialog=$('noteDialog'), noteText=$('noteText');
let noteLine=null, savingNote=false;
function editNote(line){
 noteLine=line;
 $('noteLine').textContent=[lineLabel(line),line.abschnitt].filter(Boolean).join(' · ');
 noteText.value=line.bemerkung||'';
 $('noteError').textContent='';
 noteDialog.showModal();pushOverlay(noteDialog.id);
}
$('noteCancel').addEventListener('click',()=>noteDialog.close());
noteDialog.addEventListener('cancel',event=>{event.preventDefault();if(!savingNote)noteDialog.close();});
noteDialog.addEventListener('close',()=>{dismissOverlay(noteDialog.id);
 if(noteLine){
  const opener=Array.from($('results').querySelectorAll('[data-note-id]')).find(b=>b.dataset.noteId===noteLine.id);
  opener?.focus();
 }
 noteLine=null;
});
$('noteForm').addEventListener('submit',async event=>{
 event.preventDefault();
 if(!noteLine||savingNote)return;
 if(!online()||!writable()||busy){
  $('noteError').textContent='Speichern derzeit nicht möglich. Bitte Verbindung und Berechtigung prüfen.';
  return;
 }
 savingNote=true;
 $('noteSave').disabled=$('noteCancel').disabled=noteText.readOnly=true;
 try{
  const saved=await updateField(noteLine,{bemerkung:noteText.value.trim()});
  if(saved)noteDialog.close();
  else $('noteError').textContent=$('feedback').textContent;
 }finally{
  savingNote=false;
  $('noteSave').disabled=$('noteCancel').disabled=noteText.readOnly=false;
 }
});
function normalizeLineNumber(value){return value.trim().toUpperCase().replace(/^LR(BT|MT)\s*[- ]?\s*/,'LR$1-');}
function lineKey(gemeindeId,nummer,abschnitt){return JSON.stringify([gemeindeId,nummer,abschnitt.toLowerCase()]);}

const editDialog=$('editLineDialog'), editForm=$('editLineForm');
let editingLine=null, savingLine=false;
const locationDialog=$('locationDialog'), locationText=$('locationText');
let locationLine=null, savingLocation=false;
function editLocation(x){
 if(!adminView()||savingLocation)return;
 locationLine=x;
 $('locationLine').textContent=[lineLabel(x),x.abschnitt].filter(Boolean).join(' · ');
 locationText.value=x.lat==null||x.lng==null?'':x.lat+', '+x.lng;
 $('locationError').textContent='';
 locationDialog.showModal();pushOverlay(locationDialog.id);
}
$('locationCancel').addEventListener('click',()=>locationDialog.close());
locationDialog.addEventListener('cancel',event=>{event.preventDefault();if(!savingLocation)locationDialog.close();});
locationDialog.addEventListener('close',()=>{dismissOverlay(locationDialog.id);locationLine=null;});
$('locationForm').addEventListener('submit',async event=>{
 event.preventDefault();
 if(!locationLine||savingLocation)return;
 const error=$('locationError');
 error.textContent='';
 if(!adminView()||!writable()||!online()||busy){error.textContent='Speichern derzeit nicht möglich. Bitte Verbindung und Berechtigung prüfen.';return;}
 try{
  const patch=locationValue(locationText.value);
  savingLocation=true;
  $('locationSave').disabled=$('locationCancel').disabled=locationText.readOnly=true;
  const saved=await updateField(locationLine,patch);
  if(saved)locationDialog.close();else error.textContent=$('feedback').textContent||'Speichern fehlgeschlagen.';
 }catch(e){error.textContent=e.message;}
 finally{
  savingLocation=false;
  $('locationSave').disabled=$('locationCancel').disabled=locationText.readOnly=false;
 }
});
function updateStationChoices(){
 const fields=editForm.elements,list=$('editStationChoices');
 list.replaceChildren();
 const stations=[...new Set(items.filter(y=>y.gemeindeId===fields.gemeindeId.value).map(y=>y.originalStation||''))].sort((a,b)=>a.localeCompare(b,'de-CH',{numeric:true}));
 for(const station of stations){const opt=el('option');opt.value=station;list.append(opt);}
}
editForm.elements.gemeindeId.addEventListener('change',()=>{editForm.elements.stationsnummer.value='';editForm.elements.alternativeStation.value='';updateStationChoices();});
function editLine(line){
 if(!adminView())return;
 editingLine=line;
 const fields=editForm.elements;
 fields.gemeindeId.replaceChildren();
 for(const town of municipalities.filter(inView)){
  const option=el('option',town.name);
  option.value=town.id;
  fields.gemeindeId.append(option);
 }
 for(const key of ['gemeindeId','abschnitt','bemerkung'])fields[key].value=line[key]??'';
 fields.nummer.value=line.originalNummer||'';fields.stationsnummer.value=line.originalStation||'';fields.alternativeNummer.value=line.nummer||'';fields.alternativeStation.value=line.stationsnummer||'';
 updateStationChoices();
 $('editLineError').textContent='';
 editDialog.showModal();pushOverlay(editDialog.id);
}
$('editLineCancel').addEventListener('click',()=>editDialog.close());
editDialog.addEventListener('cancel',event=>{event.preventDefault();if(!savingLine)editDialog.close();});
editDialog.addEventListener('close',()=>{dismissOverlay(editDialog.id);editingLine=null;});
function validateValues(values){
 if(values.leitungstyp!==voltage())throw Error('Bitte eine '+voltage()+'-Nummer eingeben.');
 if(ms&&(/lrmt[\s-]*\d/i.test(values.nummer)||values.nummer===values.originalNummer.slice(5)))throw Error('Bitte eine neutrale Bezeichnung ohne LRMT-Nummer eingeben.');
 if(ms&&items.some(x=>x.id!==editingLine?.id&&x.gemeindeId===values.gemeindeId&&x.nummer.toLowerCase()===values.nummer.toLowerCase()))throw Error('Bezeichnung im Abschnitt bereits vergeben.');
 if(!/^LR(BT|MT)-[0-9][A-Z0-9 /-]{0,35}$/.test(values.originalNummer))throw Error('Bitte gültige LRBT- oder LRMT-Nummer eingeben.');
 if(ms&&!values.nummer)throw Error('Bitte eine alternative Leitungsbezeichnung eingeben.');
 if(!values.nummer||!values.stationsnummer)throw Error('Bitte beide alternativen Bezeichnungen eingeben.');
 if(values.nummer===values.originalNummer||values.stationsnummer===values.originalStation)throw Error('Alternative Bezeichnungen müssen von den Originalen abweichen.');
 if(items.some(y=>y.id!==editingLine?.id&&lineKey(y.gemeindeId,y.originalNummer||'',y.abschnitt||'')===lineKey(values.gemeindeId,values.originalNummer,values.abschnitt)))throw Error('Leitung und Abschnitt existieren bereits.');
}
function readValues(fields,gemeindeId){
 return {gemeindeId,originalNummer:normalizeLineNumber(fields.nummer.value),originalStation:ms?'':fields.stationsnummer.value.trim(),nummer:fields.alternativeNummer.value.trim(),stationsnummer:ms?'Mittelspannung':fields.alternativeStation.value.trim(),abschnitt:ms?'':fields.abschnitt.value.trim(),leitungstyp:normalizeLineNumber(fields.nummer.value).slice(0,4)};
}
async function saveLine(line,values){
 const {originalNummer,originalStation,...pub}=values;
 const same=items.filter(y=>y.id!==line?.id&&y.leitungstyp===pub.leitungstyp&&y.gemeindeId===pub.gemeindeId&&(y.originalStation||'')===originalStation);
 const keepSectionKey=pub.leitungstyp==='LRMT'&&line?.gemeindeId===pub.gemeindeId;
 const stationKey=(keepSectionKey&&line.stationKey)||same[0]?.stationKey||(line&&line.gemeindeId===pub.gemeindeId&&line.originalStation===originalStation?line.stationKey:db.collection('ausholzen_leitungen_v2').doc().id);
 const rename=pub.leitungstyp==='LRMT'?[]:same.filter(y=>y.stationsnummer!==pub.stationsnummer);
 if(rename.length&&!confirm('Alternative Stationsbezeichnung für alle Leitungen dieser Station ändern?'))throw Error('Abgebrochen.');
 if(rename.length>400)throw Error('Zu viele Leitungen für eine gemeinsame Änderung.');
 const ref=line?lines.doc(line.id):lines.doc(),privateRef=originals.doc(ref.id);
 return db.runTransaction(async tx=>{
  const refs=rename.map(y=>lines.doc(y.id));
  const checks=await Promise.all([tx.get(ref),tx.get(privateRef),...refs.map(r=>tx.get(r))]);
  if(line){
   const d=checks[0].data(),p=checks[1].data();
   if(!d||!p||p.originalNummer!==line.originalNummer||p.originalStation!==line.originalStation||['gemeindeId','nummer','stationsnummer','abschnitt','bemerkung','stationKey','groupId'].some(k=>d[k]!==line[k]))throw Error('Leitung wurde inzwischen geändert.');
   const patch={...pub,stationKey,updatedAt:stamp()};
   if(d.groupId&&(d.gemeindeId!==pub.gemeindeId||d.stationKey!==stationKey)){patch.groupId='';patch.groupName='';}
   tx.update(ref,patch);tx.update(privateRef,{originalNummer,originalStation});
  }else{
   if(checks[0].exists||checks[1].exists)throw Error('ID bereits vorhanden.');
   tx.set(ref,{...pub,stationKey,status:'offen',startedBy:null,startedName:'',startedAt:null,finishedBy:null,finishedName:'',finishedAt:null,createdAt:stamp(),updatedAt:stamp()});
   tx.set(privateRef,{originalNummer,originalStation});
  }
  refs.forEach((r,i)=>{const d=checks[i+2].data();if(!d||d.stationKey!==stationKey||d.stationsnummer!==rename[i].stationsnummer)throw Error('Station wurde inzwischen geändert.');tx.update(r,{stationsnummer:pub.stationsnummer,updatedAt:stamp()});});
 });
}
editForm.addEventListener('submit',async event=>{
 event.preventDefault();
 if(!editingLine||savingLine)return;
 const fields=editForm.elements,error=$('editLineError');
 error.textContent='';
 if(!adminView()||!online()||busy){error.textContent='Speichern derzeit nicht möglich.';return;}
 try{
  const values={...readValues(fields,fields.gemeindeId.value),bemerkung:fields.bemerkung.value.trim()};validateValues(values);
  if(editingLine.groupId&&(values.gemeindeId!==editingLine.gemeindeId||values.originalStation!==editingLine.originalStation)&&!confirm('Diese Leitung wird aus ihrer Gruppe gelöst und verschoben. Fortfahren?'))return;
  savingLine=true;
  for(const field of fields)field.disabled=true;
  const saved=await operate(()=>saveLine(editingLine,values));
  if(saved)editDialog.close();else error.textContent=$('feedback').textContent;
 }catch(e){error.textContent=e.message;}
 finally{
  savingLine=false;
  for(const field of fields)field.disabled=ms&&['stationsnummer','alternativeStation','abschnitt'].includes(field.name);
 }
});
$('back').addEventListener('click',()=>navigate(selectedStation!==null?selected:null,null));
for(const id of ['search','filter'])$(id).addEventListener(id==='search'?'input':'change',render);
$('searchClear').addEventListener('click',()=>{$('search').value='';render();$('search').focus();});
$('search').addEventListener('keydown',event=>{
 if(event.key==='Enter'&&!$('searchDirect').hidden){event.preventDefault();$('searchDirect').click();}
});
$('municipalityForm').addEventListener('submit',e=>{e.preventDefault();if(!adminView())return;const form=e.currentTarget,n=form.elements.name.value.trim();if(!n)return;const id=ms?sectionId(n):encodeURIComponent(n.normalize('NFC').toLowerCase());operate(async()=>{await db.runTransaction(async tx=>{const ref=towns.doc(id);if((await tx.get(ref)).exists)throw Error(ms?'Abschnitt existiert bereits.':'Gemeinde existiert bereits.');tx.set(ref,{name:n,createdAt:stamp()});});form.reset();});});
$('lineForm').addEventListener('submit',e=>{e.preventDefault();if(!adminView()||!selected||busy||!online())return;const form=e.currentTarget;try{const values={...readValues(form.elements,selected),...locationValue(form.elements.location.value),bemerkung:''};validateValues(values);operate(async()=>{await saveLine(null,values);form.reset();});}catch(err){tell(err.message,true);}});
// JSON nur lokal auslesen. Pro Leitung schreibt saveLine beide Dokumente atomar.
function planImport(sections){
 if(!Array.isArray(sections)||!sections.length)throw Error('Keine Abschnitte gefunden.');
 const plan=[],seen=new Set(),aliases=new Set();
 for(const section of sections){
  const name=section.name?.trim();
  if(!name||name.length>120||!Array.isArray(section.leitungen)||!section.leitungen.length)throw Error('Ungültiger Abschnitt.');
  const gemeindeId=sectionId(name),rows=[];
  for(const row of section.leitungen){
   const originalNummer=normalizeLineNumber(row.nummer),nummer=row.alias.trim();
   const key=gemeindeId+'|'+originalNummer,alias=gemeindeId+'|'+nummer.toLowerCase();
   if(!/^LRMT-[0-9]+$/.test(originalNummer)||originalNummer.length>40||nummer.length>120||seen.has(key))throw Error('Ungültige oder doppelte Leitung in '+name);
   seen.add(key);
   if(items.some(x=>x.gemeindeId===gemeindeId&&x.originalNummer===originalNummer))continue;
   if(aliases.has(alias))throw Error('Doppelte Bezeichnung in '+name);
   aliases.add(alias);
   const values={gemeindeId,originalNummer,nummer,leitungstyp:'LRMT',originalStation:'',stationsnummer:'Mittelspannung',abschnitt:'',lat:null,lng:null,bemerkung:''};
   validateValues(values);
   rows.push(values);
  }
  if(rows.length)plan.push({name,gemeindeId,rows});
 }
 return plan;
}
$('msFile').addEventListener('change',async event=>{
 const file=event.target.files[0];event.target.value='';
 if(!file||!ms||!adminView()||!online()||busy)return;
 try{
  const data=JSON.parse(await file.text());
  if(!ms||!adminView()||!online()||busy)return;
  const plan=planImport(data),total=plan.reduce((n,s)=>n+s.rows.length,0);
  if(!total){tell('Alle Leitungen sind bereits vorhanden.');return;}
  if(!confirm(total+' neue Leitungen in '+plan.length+' Abschnitten importieren?'))return;
  let saved=0;
  const ok=await operate(async()=>{
   for(const {name,gemeindeId,rows} of plan){
    await db.runTransaction(async tx=>{
     const ref=towns.doc(gemeindeId);
     if(!(await tx.get(ref)).exists)tx.set(ref,{name,createdAt:stamp()});
    });
    for(const values of rows){
     if(!adminView()||!online())throw Error('Import unterbrochen. Datei erneut auswählen.');
     await saveLine(null,values);
     tell(++saved+' von '+total+' Leitungen gespeichert.');
    }
   }
  });
  if(ok)tell(saved+' Leitungen importiert.');
 }catch(error){tell('Import nicht möglich. '+error.message,true);}
});
LagerAccess.onAuthStateChanged(user=>{$('lineForm').reset();editForm.reset();$('msFile').value='';
 for(const id of ['noteLine','locationLine','editLineError','feedback'])$(id).textContent='';
 $('editStationChoices').replaceChildren();
 historyActive=false;pendingRestore=null;if($('groupDialog')?.open)$('groupDialog').close();if(locationDialog.open)locationDialog.close();if(editDialog.open)editDialog.close();if(noteDialog.open)noteDialog.close();subscriptions.forEach(fn=>fn());subscriptions=[];municipalities=[];items=[];publicItems=[];privateItems.clear();selected=null;selectedStation=null;expandedDone.clear();previousStatuses.clear();viewPositions.clear();$('filterPanel').hidden=true;$('filterToggle').setAttribute('aria-expanded','false');$('search').value='';$('filter').value='';focusLine=null;pendingLine=new URLSearchParams(location.search).get('leitung');ready=adminView()?[false,false,false]:[false,false];cached=ready.map(()=>true);$('appContent').style.display='none';$('results').replaceChildren();if(!user){location.replace('home.html');return;}if(!LagerAccess.read('ausholzen'))return;initializeHistory();$('session').hidden=true;$('appContent').style.display='block';render();for(const [i,ref] of (adminView()?[towns,lines,originals]:[towns,lines]).entries()){subscriptions.push(ref.onSnapshot({includeMetadataChanges:true},snap=>{const data=snap.docs.map(d=>({id:d.id,...d.data()}));if(i===0)municipalities=data;else if(i===1)publicItems=data;else privateItems=new Map(data.map(({id,...d})=>[id,d]));mergeItems();ready[i]=true;cached[i]=snap.metadata.fromCache;render();},()=>{ready[i]=false;cached[i]=true;if(i===0)municipalities=[];else if(i===1)publicItems=[];else privateItems.clear();mergeItems();tell('Daten konnten nicht geladen werden. Bitte Verbindung und Firestore-Regeln prüfen.',true);render();}));}});
})();
