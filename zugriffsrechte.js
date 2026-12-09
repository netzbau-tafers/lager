/* Access decisions are also enforced by firestore.rules. */
(function(){
  'use strict';
  const MASTER='pmyu29TlC3QM7JIysmy2EmiHSWW2';
  const ADMINS=['smnnQd4RhEQZR3uuNN0otNALUqi1',MASTER,'PAtM8Lv1TBNLSiQzBLJK9Oda8KK2','hwZEme8xvkasSAGrmOtQRLOnnXn1','PKDpb7Cb7ig8ZKZRMm23FOKnCHQ2','Tgj9KT6C21XjeistBWRiSVYqTDC2','DSMERv7Uu4b4eEYQx5SKbjvdher2'];
  const LIMITED=['POSB6W7xeDZ8Dlba03ZP3J02dMC3','AX08qKp7lte6vslQMFn76FVqxw53','KYqiqNKTmkQQYVWAa6bp6vSvTlV2'];
  const areas={ausholzen:'Ausholzen',benutzer:'Benutzerverwaltung',fahrtenbuch:'Fahrtenbuch',fahrtenbuchExport:'Export und Aufräumen',fahrzeuge:'Fahrzeuge',fahrzeugeUebernehmen:'Belegte Fahrzeuge übernehmen',fahrzeugeErstellen:'Neue Fahrzeuge hinzufügen und löschen',kabellager:'Kabellager',stangenlager:'Stangenlager',baustellen:'Baustellenmaterial',materialScannen:'Material scannen',materialvorlagen:'Materialvorlagen verwalten',beendete:'Beendete Baustellen verwalten',archiv:'Archiv',kabelreport:'Kabel Report',logs:'Protokoll',spiel:'Mast Runner'};
  const pages={'ausholzen.html':'ausholzen','fahrtenbuch.html':'fahrtenbuch','fahrzeuge.html':'fahrzeuge','index.html':'kabellager','stangenlager.html':'stangenlager','baustellen.html':'baustellen','archiv.html':'archiv','kabel-report.html':'kabelreport','logs.html':'logs','strommast-game.html':'spiel','gespart.html':'gespart','benutzer.html':'benutzer'};
  let adminTitle='',uid=null,permissions={},masterDisplay={},configured=false,ready=null,unsubscribe=null,profileUnsubscribe=null;
  function defaults(id){const admin=ADMINS.includes(id),limited=LIMITED.includes(id);return {ausholzen:'none',benutzer:'none',fahrtenbuchExport:'none',fahrtenbuch:'none',fahrzeuge:'none',fahrzeugeUebernehmen:'none',fahrzeugeErstellen:'none',materialScannen:limited?'none':'edit',beendete:admin&&!limited?'edit':'none',materialvorlagen:admin&&!limited?'edit':'none',kabellager:'edit',stangenlager:'none',baustellen:limited?'none':'edit',archiv:admin?'edit':'none',kabelreport:admin?'edit':'view',logs:admin?'edit':'none',spiel:'edit',gespart:'edit'};}
  function level(area){if(!uid)return 'none';if(uid===MASTER){const parent={fahrzeugeUebernehmen:'fahrzeuge',fahrzeugeErstellen:'fahrzeuge',fahrtenbuchExport:'fahrtenbuch'}[area]||area;return masterDisplay[parent]===false&&['fahrzeuge','fahrtenbuch'].includes(parent)?'none':'edit';}if(area==='materialScannen')return permissions.baustellen==='edit'?(permissions.materialScannen||'edit'):'none';if(area==='materialvorlagen'||area==='beendete')return permissions[area]||(ADMINS.includes(uid)&&permissions.baustellen==='edit'?'edit':'none');return permissions[area]||'none';}
  function isAdministrator(){return !!uid&&(uid===MASTER||adminTitle==='administrator'||(!['administrator','baustellenverantwortlicher','mitarbeiter','techniker','leseberechtigter','hauptadministrator'].includes(adminTitle)&&['archiv','materialvorlagen','beendete'].every(key=>(configured?permissions[key]??(ADMINS.includes(uid)?'edit':'none'):ADMINS.includes(uid)?'edit':'none')==='edit')));}
  function read(area){return ['view','edit'].includes(level(area));}
  function write(area){return level(area)==='edit';}
  function page(){return pages[location.pathname.split('/').pop()||'index.html'];}
  function checkPage(){const area=page();if(area&&!read(area)){location.replace('home.html');return false;}return true;}
  function apply(){
    const menu=document.getElementById('dropdownMenu');
    if(menu){
      if(read('benutzer')&&!menu.querySelector('[data-page="benutzer"]')){const link=document.createElement('a');link.href='benutzer.html';link.dataset.page='benutzer';link.textContent='Benutzerverwaltung';menu.insertBefore(link,menu.querySelector('.logout-safe'));}
      const userAdmin=menu.querySelector('[data-page="benutzer"]');
      let backup=menu.querySelector('[data-page="backup"]');
      if(uid===MASTER&&userAdmin&&!backup){
        backup=document.createElement('a');
        backup.href='https://script.google.com/macros/s/AKfycbySZvX0lDVHZivyuVZbgEzaVZyB4b9pGEBjmrhao9p4l5PZYmS9w3aa2x37bM8e7mhH/exec';
        backup.dataset.page='backup';
        backup.textContent='Backup-Verwaltung';
        backup.style.display='none';
        backup.target='_blank';
        backup.rel='noopener noreferrer';
        userAdmin.after(backup);
      }
      if(backup)backup.style.display=uid===MASTER?'inline-flex':'none';
      const keys={ausholzen:'ausholzen',fahrtenbuch:'fahrtenbuch',fahrzeuge:'fahrzeuge',index:'kabellager',stangenlager:'stangenlager',baustellen:'baustellen',archiv:'archiv',kabelreport:'kabelreport',logs:'logs',benutzer:'benutzer'};
      for(const node of menu.querySelectorAll('[data-page]')){const area=keys[node.dataset.page];if(area)node.style.display=read(area)?'inline-flex':'none';}
      // Capture navigation so older inline administrator checks cannot deny assigned access.
      if(!menu.dataset.accessReady){menu.dataset.accessReady='true';menu.addEventListener('click',event=>{const node=event.target.closest('[data-page]');const key=node?.dataset.page;if(!keys[key])return;event.preventDefault();event.stopImmediatePropagation();if(read(keys[key]))location.href=key==='index'?'index.html':key==='kabelreport'?'kabel-report.html':key+'.html';},true);}
    }
    for(const link of document.querySelectorAll('a[href]')){const area=pages[link.getAttribute('href').split('?')[0]];if(area)link.hidden=!read(area);}
    for(const node of document.querySelectorAll('[data-access-write]')){const disabled=!write(node.dataset.accessWrite);node.hidden=disabled;if('disabled' in node)node.disabled=disabled;}
    const area=page();if(area&&read(area)&&!write(area)&&!document.getElementById('accessReadOnly')){const note=document.createElement('p');note.id='accessReadOnly';note.textContent='Nur ansehen: Du hast für diesen Bereich keine Bearbeitungsrechte.';note.setAttribute('role','status');(document.querySelector('main')||document.getElementById('appContent')||document.body).prepend(note);}
  }
  function load(user){
    if(uid===user?.uid&&ready)return ready;
    uid=user?.uid||null;configured=false;permissions={};adminTitle='';masterDisplay={};unsubscribe?.();profileUnsubscribe?.();
    try{localStorage.removeItem('lagerUsername')}catch(_){}
    if(!user){ready=Promise.resolve();return ready;}
    const db=firebase.firestore();const currentUid=uid;
    ready=new Promise((resolve,reject)=>{
      let first=true;
      unsubscribe=db.collection('user_access').doc(uid).onSnapshot(snapshot=>{
        if(uid!==currentUid)return;
        configured=snapshot.exists;
        permissions=configured?(snapshot.data().permissions||{}):defaults(uid);
        if(first){first=false;resolve();}else{if(!checkPage())return;location.reload();}
      },error=>{permissions={};reject(error);});
    });
    const profileReady=new Promise((resolve,reject)=>{let firstProfile=true;profileUnsubscribe=db.collection('users').doc(uid).onSnapshot({includeMetadataChanges:true},snapshot=>{if(uid!==currentUid||snapshot.metadata?.hasPendingWrites)return;const nextTitle=snapshot.data()?.adminTitle||'';const titleChanged=adminTitle!==nextTitle;adminTitle=nextTitle;const next=uid===MASTER?snapshot.data()?.masterDisplay||{}:{};const changed=['fahrzeuge','fahrtenbuch'].some(key=>(masterDisplay[key]!==false)!==(next[key]!==false));masterDisplay=next;if(!firstProfile&&(changed||titleChanged)){if(checkPage())location.reload();return;}firstProfile=false;const name=String(snapshot.data()?.username||'').trim();try{if(name)localStorage.setItem('lagerUsername',name);else localStorage.removeItem('lagerUsername')}catch(_){};if(location.pathname.endsWith('profil.html')){const input=document.getElementById('usernameInput');if(input&&document.activeElement!==input)input.value=name;}resolve();},reject);});
    ready=Promise.all([ready,profileReady]);
    db.collection('users').doc(uid).set({email:user.email||'',lastSeenAt:firebase.firestore.FieldValue.serverTimestamp()},{merge:true}).catch(error=>console.error('Aktivität konnte nicht gespeichert werden',error));
    return ready;
  }
  function onAuthStateChanged(callback){return firebase.auth().onAuthStateChanged(async user=>{try{await load(user);if(firebase.auth().currentUser?.uid!==user?.uid)return;if(user&&!checkPage())return;await callback(user);apply();}catch(error){console.error('Berechtigungen konnten nicht geladen werden',error);document.body.style.display='block';const main=document.getElementById('appContent');if(main)main.style.display='none';let note=document.getElementById('accessError');if(!note){note=document.createElement('p');note.id='accessError';document.body.prepend(note);}note.textContent='Berechtigungen konnten nicht geladen werden. Bitte veröffentliche zuerst die neuen Firestore-Regeln und lade die Seite erneut.';}});}
  function requireWrite(area){if(write(area))return true;alert('Du hast für diesen Bereich nur Leserechte oder keinen Zugriff.');return false;}
  function manager(area,id){return write(area)&&(id===MASTER||configured||ADMINS.includes(id));}
  window.LagerAccess={MASTER,areas,defaults,isAdministrator,read,write,manager,requireWrite,onAuthStateChanged,apply,load};
  document.addEventListener('DOMContentLoaded',()=>{apply();const root=document.getElementById('appContent')||document.body;let queued=false;new MutationObserver(()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;/* Only new controls; avoid observing our own attribute writes. */for(const node of root.querySelectorAll('[data-access-write]')){const disabled=!write(node.dataset.accessWrite);node.hidden=disabled;if('disabled'in node)node.disabled=disabled;}});}).observe(root,{childList:true,subtree:true});});
})();



