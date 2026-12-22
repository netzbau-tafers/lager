const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.join(__dirname,'..'),mock=require('./mock-firebase.cjs');
// A signed-in page records presence on load; all other writes and transactions must remain absent.
function assertReadOnlyClearing(w,user){
 const unexpected=w.saved.filter(entry=>!(entry.name==='users'&&entry.id===user.uid&&entry.data&&Object.keys(entry.data).sort().join(',')==='email,lastSeenAt'&&entry.data.email===user.email&&entry.data.lastSeenAt?.server===true));
 assert.deepEqual(unexpected,[],'Ausholzen UI must not write data beyond normal user presence');
 assert(!w.calls.some(call=>call[0]==='runTransaction'),'Ausholzen UI must not start a write transaction');
}
async function open(file,scenario){
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Not implemented/.test(e.message))errors.push(e.message);});
 const dom=new JSDOM(fs.readFileSync(path.join(root,file),'utf8'),{url:'http://localhost/'+file+(scenario.query||''),runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc});const w=dom.window;
 w.addEventListener('error',e=>errors.push(e.message));w.matchMedia=()=>({matches:false,addEventListener:()=>{}});w.alert=()=>{};w.confirm=()=>true;w.fetch=async()=>({ok:true,json:async()=>({infos:[]})});w.requestAnimationFrame=()=>0;w.HTMLCanvasElement.prototype.getContext=()=>new Proxy({createLinearGradient:()=>({addColorStop:()=>{}})},{get:(target,key)=>target[key]||(()=>{})});
 w.eval('('+mock.toString()+')('+JSON.stringify(scenario)+')');
 let scripts='';for(const node of w.document.querySelectorAll('script')){const src=node.getAttribute('src');if(src&&!src.startsWith('https://'))scripts+=fs.readFileSync(path.join(root,src.split('?')[0]),'utf8')+'\n';else if(!src)scripts+=node.textContent+'\n';}w.eval(scripts);
 await new Promise(resolve=>setTimeout(resolve,40));return {w,dom,errors};
}
(async()=>{
 let checked=0;
 let {w,dom,errors}=await open('benutzer.html',{user:{uid:'pmyu29TlC3QM7JIysmy2EmiHSWW2',email:'martin@example.com'}});
 assert.equal(w.document.querySelectorAll('.user-card').length,2);assert.equal(w.document.querySelectorAll('select:disabled').length,Object.keys(w.LagerAccess.areas).length+1);
 const cards=w.document.querySelectorAll('details.user-card');
 assert.equal(cards.length,2);assert([...cards].every(card=>!card.open));
 const setting=w.document.getElementById('showClearingOriginals');
 assert.equal(w.document.querySelectorAll('#showClearingOriginals').length,1);
 assert.equal(setting.value,'edit');
 const mainCard=setting.closest('.user-card');
 mainCard.querySelector('summary').click();assert(mainCard.open);
 setting.value='none';mainCard.querySelector('button').click();
 await new Promise(r=>setTimeout(r,10));
 assert(w.saved.some(x=>x.masterDisplay?.ausholzenOriginale===false));
 assert.equal(w.document.getElementById('showClearingOriginals').value,'none');
 const worker=[...w.document.querySelectorAll('.user-card')].find(card=>card.textContent.includes('Max Muster'));worker.querySelector('input').value='Neuer Name';[...worker.querySelectorAll('.permission-grid select')].find(s=>s.closest('label').textContent.startsWith('Kabellager')).value='view';worker.querySelector('button').click();await new Promise(r=>setTimeout(r,10));assert(w.saved.some(x=>x.username==='Neuer Name'));assert(w.saved.some(x=>x.permissions?.kabellager==='view'));assert(w.document.querySelector('.user-card .delete-account').disabled);w.prompt=()=>null;worker.querySelector('.delete-account').click();await new Promise(r=>setTimeout(r,5));assert(!w.saved.some(x=>x.deletedUid));w.prompt=()=> 'LÖSCHEN';worker.querySelector('.delete-account').click();await new Promise(r=>setTimeout(r,10));assert(w.saved.some(x=>x.deletedUid==='worker'));assert.equal(w.document.querySelectorAll('.user-card').length,1);assert(!w.document.querySelector('.permission-grid').textContent.includes('Gespart'));assert.deepEqual(errors,[]);dom.window.close();checked++;
 ({w,dom,errors}=await open('benutzer.html',{user:{uid:'pmyu29TlC3QM7JIysmy2EmiHSWW2',email:'martin@example.com'},extraAccounts:[{uid:'new-account',email:'new@example.com'}]}));assert.equal(w.document.querySelectorAll('.user-card').length,3);assert(w.document.getElementById('userStatus').textContent.includes('registrierte Konten'));assert.deepEqual(errors,[]);w.close();checked++;
 ({w,dom,errors}=await open('benutzer.html',{user:{uid:'pmyu29TlC3QM7JIysmy2EmiHSWW2',email:'martin@example.com'},listFail:true,deleteFail:true}));assert(w.document.getElementById('userStatus').textContent.includes('unvollständige Liste'));w.prompt=()=> 'LÖSCHEN';const target=[...w.document.querySelectorAll('.user-card')].find(card=>card.textContent.includes('Max Muster'));target.querySelector('.delete-account').click();await new Promise(r=>setTimeout(r,10));assert.equal(w.document.querySelectorAll('.user-card').length,2);assert(target.querySelector('.user-feedback').textContent.includes('fehlgeschlagen'));assert.deepEqual(errors,[]);w.close();checked++;
 ({w,dom,errors}=await open('benutzer.html',{user:{uid:'pmyu29TlC3QM7JIysmy2EmiHSWW2',email:'martin@example.com'}}));w.document.getElementById('newUserEmail').value='new@example.com';w.document.getElementById('newUserName').value='Neu';w.document.getElementById('newUserForm').dispatchEvent(new w.Event('submit',{cancelable:true}));await new Promise(r=>setTimeout(r,15));assert(w.saved.some(x=>x.createdUser?.email==='new@example.com'));assert(!w.document.getElementById('newUserResult').hidden);assert.equal(w.document.getElementById('newUserLink').value,'https://example.test/reset');assert.equal(w.document.querySelectorAll('.user-card').length,3);assert.deepEqual(errors,[]);w.close();checked++;
 const user={uid:'worker',email:'max@example.com'},permissions={kabellager:'view',baustellen:'none',archiv:'none',kabelreport:'none',logs:'none',spiel:'none',gespart:'none'};
 ({w,dom,errors}=await open('benutzer.html',{user}));assert(!w.calls.some(x=>x[0]==='get'&&x[1]==='users'));assert(w.document.getElementById('userAdmin').hidden);assert.deepEqual(errors,[]);w.close();checked++;
 ({w,dom,errors}=await open('index.html',{user,permissions,records:{bobinen:{test:{nummer:'123',typ:'Kabel',laenge:10,status:'Lager'}}}}));assert(w.document.getElementById('accessReadOnly'));assert([...w.document.querySelectorAll('[data-access-write]')].every(node=>node.hidden));assert.equal(w.localStorage.getItem('lagerUsername'),'Max Muster');assert(w.document.querySelector('.js-edit-bobine')?.hidden);const before=w.saved.length;w.eval('openAdd()');assert.equal(w.saved.length,before);assert.deepEqual(errors,[]);w.close();checked++;
 ({w,dom,errors}=await open('baustellen.html',{user,permissions}));assert(!w.calls.some(x=>x[1]==='baustellen'));assert.deepEqual(errors,[]);w.close();checked++;
 ({w,dom,errors}=await open('meine-uebersicht.html',{user,permissions}));assert(!w.calls.some(x=>x[1]==='baustellen'));assert(w.document.getElementById('mySitesSection').hidden);assert(!w.calls.some(x=>x[1]==='ausholzen_leitungen_v2'||x[1]==='ausholzen_gemeinden'));assert(w.document.getElementById('myClearingSection').hidden);assert.deepEqual(errors,[]);w.close();checked++;
 const mainAccount={uid:'pmyu29TlC3QM7JIysmy2EmiHSWW2',email:'martin@example.com'};
 const privateRecords={
  ausholzen_gemeinden:{town:{name:'Tafers'}},
  ausholzen_leitungen_v2:{own:{gemeindeId:'town',stationKey:'key1',leitungstyp:'LRBT',nummer:'Leitung A',stationsnummer:'Dorf',status:'inArbeit',startedBy:mainAccount.uid}},
  ausholzen_originale:{own:{originalNummer:'LRBT-9876',originalStation:'STMT-1234'}}
 };
 for(const enabled of [false,true]){
  for(const file of ['ausholzen.html','meine-uebersicht.html']){
   ({w,dom,errors}=await open(file,{user:mainAccount,masterDisplay:{ausholzenOriginale:enabled},records:privateRecords,query:'?leitung=own'}));
   const content=w.document.getElementById(file==='ausholzen.html'?'results':'myClearing').textContent;
   assert(content.includes('Leitung A')&&content.includes('Dorf'));
   assert.equal(content.includes('LRBT-9876'),enabled);
   assert.equal(content.includes('STMT-1234'),enabled);
   assert.equal(w.calls.some(c=>c[1]==='ausholzen_originale'),enabled);
   assert.deepEqual(errors,[]);w.close();checked++;
  }
 }
 const clearingRecords={ausholzen_gemeinden:{town:{name:'Tafers'}},ausholzen_leitungen_v2:{own:{leitungstyp:'LRBT',nummer:'LRBT-100',gemeindeId:'town',stationKey:'STMT-5',stationsnummer:'STMT-5',status:'inArbeit',startedBy:'worker',bemerkung:'Testnotiz'},foreign:{leitungstyp:'LRMT',nummer:'LRMT-200',gemeindeId:'town',status:'inArbeit',startedBy:'other'},finished:{leitungstyp:'LRBT',nummer:'LRBT-300',status:'erledigt',startedBy:'worker'},open:{leitungstyp:'LRBT',nummer:'LRBT-400',status:'offen',startedBy:'worker'}}};
 ({w,dom,errors}=await open('meine-uebersicht.html',{user,permissions:{...permissions,ausholzen:'view'},records:clearingRecords}));
 assert(!w.document.getElementById('myClearingSection').hidden);assert(!w.document.getElementById('clearingStat').hidden);assert.equal(w.document.getElementById('clearingCount').textContent,'1');const clearing=w.document.getElementById('myClearing').textContent;for(const expected of ['LRBT-100','Tafers','STMT-5','Testnotiz'])assert(clearing.includes(expected));for(const excluded of ['LRMT-200','LRBT-300','LRBT-400'])assert(!clearing.includes(excluded));assert.equal(w.document.querySelector('#myClearing a').getAttribute('href'),'ausholzen.html?leitung=own');assert.equal(w.document.querySelector('.nt-overview-count').textContent,'1');assert.deepEqual(errors,[]);w.close();checked++;
 ({w,dom,errors}=await open('home.html',{user,permissions:{...permissions,ausholzen:'view'},records:clearingRecords}));assert.equal(w.document.querySelector('.nt-overview-count').textContent,'1');assert.deepEqual(errors,[]);w.close();checked++;
 ({w,dom,errors}=await open('ausholzen.html',{user,permissions:{...permissions,ausholzen:'view'},records:clearingRecords,query:'?leitung=own'}));
 assert(w.document.getElementById('subtitle').textContent.includes('Tafers · STMT-5'));assert(w.document.querySelector('[data-line-id="own"]'));assert(!w.document.querySelector('[data-line-id="foreign"]'));
 const copyTarget=w.document.querySelector('[data-line-id="own"] .cl-copy-number'),copied=[];
 Object.defineProperty(w.navigator,'clipboard',{configurable:true,value:{writeText:async value=>{copied.push(value);}}});
 const pointer=(type,time,x=10)=>{const event=new w.MouseEvent(type,{bubbles:true,cancelable:true,button:0,clientX:x,clientY:10});Object.defineProperties(event,{pointerId:{value:1},isPrimary:{value:true},timeStamp:{value:time}});copyTarget.dispatchEvent(event);};
 pointer('pointerdown',100);pointer('pointerup',200);assert.deepEqual(copied,[]);
 pointer('pointerdown',300);pointer('pointermove',400,40);pointer('pointerup',900);assert.deepEqual(copied,[]);
 pointer('pointerdown',1000);pointer('pointercancel',1200);pointer('pointerup',1600);assert.deepEqual(copied,[]);
 pointer('pointerdown',1700);pointer('pointerup',2250);await new Promise(resolve=>setTimeout(resolve,0));assert.deepEqual(copied,['LRBT-100']);assert.equal(w.document.getElementById('copyToast').textContent,'LRBT-100 kopiert');
 copyTarget.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));await new Promise(resolve=>setTimeout(resolve,0));assert.deepEqual(copied,['LRBT-100','LRBT-100']);
 assert.deepEqual(errors,[]);w.close();checked++;
 ({w,dom,errors}=await open('ausholzen.html',{user,permissions:{...permissions,ausholzen:'view'},records:clearingRecords}));
 const byId=id=>w.document.getElementById(id);
 const traverse=action=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Missing popstate')),1000);w.addEventListener('popstate',()=>{clearTimeout(timer);resolve();},{once:true});action();});
 assert.equal(byId('viewLevel').textContent,'Schritt 1 von 3 · Gemeinden');assert.equal(byId('viewTitle').textContent,'Ausholzen');assert.equal(byId('search').placeholder,'Suchen');
 byId('search').value='Tafers';byId('search').dispatchEvent(new w.Event('input'));byId('results').querySelector('.cl-municipality').click();
 assert.equal(byId('viewTitle').textContent,'Tafers');assert.equal(byId('viewLevel').textContent,'Schritt 2 von 3 · Ortschaften');assert.equal(byId('search').placeholder,'Suchen');assert.match(byId('subtitle').textContent,/^Ortschaft auswählen · \d+ Ortschaft(en)?$/);assert(byId('results').classList.contains('cl-enter-forward'));assert.equal(byId('clearingPath').querySelector('[aria-current]').textContent,'Tafers');
 [...byId('results').querySelectorAll('.cl-municipality')].find(b=>b.textContent.includes('STMT-5')).click();
 assert.equal(byId('viewTitle').textContent,'STMT-5');assert.equal(byId('search').placeholder,'Suchen');assert.equal(byId('viewLevel').textContent,'Schritt 3 von 3 · Leitungen');assert.equal(byId('back').textContent,'← Ortschaften');assert(byId('results').querySelector('[data-line-id="own"]'));assert.equal(byId('clearingPath').querySelector('[aria-current]').textContent,'STMT-5');
 await traverse(()=>[...byId('clearingPath').querySelectorAll('button')].find(b=>b.textContent==='Tafers').click());assert.equal(byId('viewTitle').textContent,'Tafers');assert(byId('results').classList.contains('cl-enter-back'));
 await traverse(()=>w.history.forward());assert.equal(byId('viewTitle').textContent,'STMT-5');
 await traverse(()=>w.history.back());assert.equal(byId('viewTitle').textContent,'Tafers');
 await traverse(()=>byId('back').click());assert.equal(byId('viewTitle').textContent,'Ausholzen');assert.equal(byId('search').value,'Tafers');assert.deepEqual(errors,[]);w.close();checked++;
 const searchRecords={ausholzen_gemeinden:{town:{name:'Tafers'},other:{name:'Düdingen'}},ausholzen_leitungen_v2:{
  a:{leitungstyp:'LRBT',nummer:'LRBT-1234',gemeindeId:'town',stationKey:'STMT-5',stationsnummer:'STMT-5',status:'offen',abschnitt:'',bemerkung:'Baum am Weg'},
  b:{leitungstyp:'LRBT',nummer:'LRBT-12345',gemeindeId:'town',stationKey:'STMT-6',stationsnummer:'STMT-6',status:'offen',abschnitt:''},
  c:{leitungstyp:'LRMT',nummer:'LRMT-987',gemeindeId:'town',stationKey:'STMT-5',stationsnummer:'STMT-5',status:'offen',abschnitt:''},
  d:{leitungstyp:'LRBT',nummer:'LRBT-888',gemeindeId:'other',stationKey:'STMT-7',stationsnummer:'STMT-7',status:'offen',abschnitt:''}}};
 ({w,dom,errors}=await open('ausholzen.html',{user,permissions:{...permissions,ausholzen:'view'},records:searchRecords}));
 const search=value=>{byId('search').value=value;byId('search').dispatchEvent(new w.Event('input'));};
 const choices=()=>[...byId('results').querySelectorAll('.cl-municipality')];
 search('1234');assert.equal(choices().length,1);assert.equal(byId('searchStatus').textContent,'2 Leitungen gefunden');assert(choices()[0].textContent.includes('2 Treffer'));
 choices()[0].click();assert.equal(byId('search').value,'1234');assert.equal(choices().length,2);assert(choices().every(b=>b.textContent.includes('1 Treffer')));
 choices().find(b=>b.textContent.includes('STMT-5')).click();assert.equal(byId('search').value,'1234');assert(byId('results').querySelector('[data-line-id="a"]'));assert(!byId('results').querySelector('[data-line-id="c"]'));assert.equal(byId('results').querySelector('mark').textContent,'1234');
 await traverse(()=>byId('back').click());assert.equal(byId('search').value,'1234');search('baum');assert.equal(choices().length,1);assert(!byId('searchDirect').hidden);
 await traverse(()=>byId('back').click());assert.equal(byId('search').value,'baum');assert.equal(choices().length,1);byId('searchDirect').click();assert.equal(byId('viewTitle').textContent,'STMT-5');assert.equal(byId('results').querySelector('mark').textContent.toLowerCase(),'baum');
 byId('searchClear').click();assert.equal(byId('search').value,'');assert(byId('searchStatus').hidden);assert(!byId('results').querySelector('[data-line-id="c"]'));await traverse(()=>w.history.back());assert.equal(byId('viewTitle').textContent,'Tafers');await traverse(()=>w.history.back());assert.equal(byId('search').value,'');assert.equal(choices().length,2);
 search('STMT-6');assert.equal(choices().length,1);byId('search').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',cancelable:true}));assert.equal(byId('viewTitle').textContent,'STMT-6');assert(byId('results').querySelector('[data-line-id="b"]'));assert.deepEqual(errors,[]);assertReadOnlyClearing(w,user);w.close();checked++;
 const mobileRecords={ausholzen_gemeinden:{town:{name:'Tafers'},other:{name:'Düdingen'}},ausholzen_leitungen_v2:{
  mine:{leitungstyp:'LRBT',nummer:'LRBT-999',gemeindeId:'town',stationKey:'STMT-5',stationsnummer:'STMT-5',status:'inArbeit',startedBy:'worker',abschnitt:'',bemerkung:'Eigene Arbeit'},
  open:{leitungstyp:'LRBT',nummer:'LRBT-100',gemeindeId:'town',stationKey:'STMT-5',stationsnummer:'STMT-5',status:'offen',abschnitt:''},
  done:{leitungstyp:'LRBT',nummer:'LRBT-200',gemeindeId:'town',stationKey:'STMT-5',stationsnummer:'STMT-5',status:'erledigt',abschnitt:'',bemerkung:'Erledigte Arbeit'},
  other:{leitungstyp:'LRMT',nummer:'LRMT-400',gemeindeId:'other',stationKey:'STMT-8',stationsnummer:'STMT-8',status:'offen',abschnitt:''}}};
 ({w,dom,errors}=await open('ausholzen.html',{user,permissions:{...permissions,ausholzen:'view'},records:mobileRecords}));
 const statusButton=status=>w.document.querySelector('[data-status-filter="'+status+'"]');
 statusButton('inArbeit').click();assert.equal(statusButton('inArbeit').getAttribute('aria-pressed'),'true');assert.equal(choices().length,1);
 choices()[0].querySelector('.cl-progress').click();assert.equal(byId('viewTitle').textContent,'Tafers');assert.equal(choices().length,1);choices()[0].click();
 assert.equal(byId('filter').value,'inArbeit');assert.equal(byId('results').querySelectorAll('[data-line-id]').length,1);assert(byId('results').querySelector('.cl-own-work'));
 byId('resetFilters').click();assert.equal(byId('filter').value,'');assert.equal(byId('results').querySelectorAll('[data-line-id]').length,3);assert.equal(byId('results').querySelector('[data-line-id]').dataset.lineId,'mine');
 const completed=byId('results').querySelector('[data-line-id="done"]');assert(completed.querySelector('.cl-line-detail').hidden);completed.querySelector('.cl-expand').click();assert(!completed.querySelector('.cl-line-detail').hidden);
 completed.querySelector('.cl-expand').click();assert(completed.querySelector('.cl-line-detail').hidden);search('Erledigte Arbeit');assert(!byId('results').querySelector('[data-line-id="done"] .cl-line-detail').hidden);search('');
 byId('filterToggle').click();assert(!byId('filterPanel').hidden);assert(!byId('type'));byId('resetFilters').click();assert.equal(byId('results').querySelectorAll('[data-line-id]').length,3);
 await traverse(()=>w.history.back());assert(byId('filterPanel').hidden);assert.equal(byId('viewTitle').textContent,'STMT-5');
 await traverse(()=>w.history.back());assert.equal(byId('viewTitle').textContent,'Tafers');
 assert(!byId('results').querySelector('.cl-admin-menu'));assert(!byId('results').querySelector('.cl-start'));assertReadOnlyClearing(w,user);assert.deepEqual(errors,[]);w.close();checked++;
 const msRecords={ausholzen_gemeinden:{town:{name:'Tafers'},'ms:test':{name:'Testdorf – Beispiel'}},
  ausholzen_leitungen_v2:{mine:mobileRecords.ausholzen_leitungen_v2.mine,ms:{...mobileRecords.ausholzen_leitungen_v2.other,gemeindeId:'ms:test',nummer:'Leitung 01',stationsnummer:'Mittelspannung'}},
  ausholzen_originale:{ms:{originalNummer:'LRMT-400',originalStation:''}}};
 ({w,dom,errors}=await open('ausholzen.html',{user,permissions:{...permissions,ausholzen:'view'},records:msRecords}));
 assert.equal(choices().length,1);byId('msTab').click();assert.equal(choices().length,1);
 assert.equal(byId('openCount').textContent,'1');assert(byId('msImport').hidden);
 search('LRMT-400');assert.equal(choices().length,0);
 search('Beispiel Testdorf');assert.equal(choices().length,1);choices()[0].click();
 assert.equal(byId('viewTitle').textContent,'Testdorf – Beispiel');
 assert(byId('results').textContent.includes('Leitung 01'));assert(!byId('results').textContent.includes('LRMT-400'));
 await traverse(()=>byId('back').click());assert.equal(byId('viewTitle').textContent,'Ausholzen');
 byId('nsTab').click();assert(choices()[0].textContent.includes('Tafers'));
 assertReadOnlyClearing(w,user);assert.deepEqual(errors,[]);w.close();checked++;
 // Mittelspannung uses the whole section even when imported station keys differ.
 const msLine=msRecords.ausholzen_leitungen_v2.ms;
 const linkRecords={...msRecords,ausholzen_leitungen_v2:{
  first:{...msLine,groupId:'pair'},
  second:{...msLine,stationKey:'other-key',nummer:'Leitung 02',groupId:'pair'},
  third:{...msLine,stationKey:'third-key',nummer:'Leitung 03'},
  elsewhere:{...msLine,gemeindeId:'town',groupId:'pair'},
  low:{...msLine,leitungstyp:'LRBT',groupId:'pair'}
 }};
 ({w,dom,errors}=await open('ausholzen.html',{user:mainAccount,records:linkRecords,query:'?leitung=first'}));
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
 assert.equal(byId('results').querySelectorAll('.cl-linked-group .cl-line-card').length,2);
 const firstCard=byId('results').querySelector('[data-line-id="first"]');
 [...firstCard.querySelectorAll('button')].find(b=>b.textContent==='Leitungen verknüpfen').click();
 assert.equal(byId('groupDialog').querySelectorAll('input[type=checkbox]').length,3);
 assert.equal(byId('groupDialog').querySelectorAll('input:checked').length,2);
 assertReadOnlyClearing(w,mainAccount);assert.deepEqual(errors,[]);w.close();checked++;
 // Editors can reset either status, including an entirely completed linked group.
 const resetRecords={ausholzen_gemeinden:mobileRecords.ausholzen_gemeinden,ausholzen_leitungen_v2:{...mobileRecords.ausholzen_leitungen_v2,linkedA:{...mobileRecords.ausholzen_leitungen_v2.done,nummer:'Gruppe A',groupId:'test-group',groupName:'Testgruppe'},linkedB:{...mobileRecords.ausholzen_leitungen_v2.done,nummer:'Gruppe B',groupId:'test-group',groupName:'Testgruppe'}}};
 ({w,dom,errors}=await open('ausholzen.html',{user,permissions:{...permissions,ausholzen:'edit'},records:resetRecords,query:'?leitung=mine'}));
 const resetButton=node=>[...node.querySelectorAll('.cl-admin-menu button')].filter(b=>b.textContent==='Status zurücksetzen'&&!b.disabled);
 for(const id of ['mine','done'])assert.equal(resetButton(w.document.querySelector('[data-line-id="'+id+'"]')).length,1);
 assert.equal(resetButton(w.document.querySelector('[data-line-id="open"]')).length,0);
 const linkedGroup=w.document.querySelector('.cl-linked-group');assert.equal(resetButton(linkedGroup).length,1);assert.equal(linkedGroup.querySelectorAll('.cl-line-card .cl-admin-menu').length,0);
 assert.deepEqual(errors,[]);w.close();checked++;
 const templateRights={...permissions,baustellen:'edit',materialvorlagen:'none'};
 ({w,dom,errors}=await open('baustellen.html',{user,permissions:templateRights}));assert(!w.LagerAccess.write('materialvorlagen'));w.eval('openVorlageModal()');assert.notEqual(w.document.getElementById('vorlageModal').style.display,'block');assert(w.LagerAccess.write('baustellen'));assert.deepEqual(errors,[]);w.close();checked++;
 ({w,dom,errors}=await open('baustellen.html',{user,permissions:{...templateRights,materialvorlagen:'edit'}}));assert(w.LagerAccess.write('materialvorlagen'));w.eval('openVorlageModal()');assert.equal(w.document.getElementById('vorlageModal').style.display,'block');assert.deepEqual(errors,[]);w.close();checked++;
 ({w,dom,errors}=await open('baustellen.html',{user,permissions:{...templateRights,beendete:'none'}}));assert(!w.eval('canEditBaustelle({status:"rausschreiben"})'));assert(w.eval('canEditBaustelle({status:"aktiv"})'));assert(!w.eval('canManageMaterial({status:"rausschreiben"})'));assert.deepEqual(errors,[]);w.close();checked++;
 ({w,dom,errors}=await open('baustellen.html',{user,permissions:{...templateRights,beendete:'edit'}}));assert(w.eval('canManageFinished()'));assert(w.eval('canEditBaustelle({status:"rausschreiben"})'));assert(w.eval('canManageMaterial({status:"rausschreiben"})'));assert.deepEqual(errors,[]);w.close();checked++;
 const allView=Object.fromEntries(['kabellager','baustellen','archiv','kabelreport','logs','spiel','gespart'].map(k=>[k,'view']));
 for(const file of ['baustellen.html','archiv.html','logs.html','kabel-report.html','profil.html','home.html','hilfe.html','datenschutz.html','strommast-game.html']){({w,dom,errors}=await open(file,{user,permissions:allView}));assert.deepEqual(errors,[],file);if(['baustellen.html','archiv.html','logs.html','kabel-report.html','strommast-game.html'].includes(file))assert(w.document.getElementById('accessReadOnly'),file);w.close();checked++;}
 console.log('Passed '+checked+' DOM integration scenarios with mock Firebase.');
})().catch(error=>{console.error(error);process.exitCode=1;});
