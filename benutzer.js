(function(){
  'use strict';
  const db=firebase.firestore(),list=document.getElementById('userList'),status=document.getElementById('userStatus'),search=document.getElementById('userSearch'),refresh=document.getElementById('userRefresh');
  let rows=[],busy=false,pushStatusAvailable=false,loadedUid=null;
  const functions=firebase.app().functions("europe-west1");
  const listAccounts=functions.httpsCallable("lagerListUsers"),deleteAccount=functions.httpsCallable("lagerDeleteUser");
  const generateResetLink=functions.httpsCallable("lagerPasswordResetLink");
  const clean=value=>String(value||'').replace(/[<>]/g,'').replace(/[\u0000-\u001F\u007F]/g,' ').replace(/\s+/g,' ').trim().slice(0,120);
  function text(tag,value){const node=document.createElement(tag);node.textContent=value;return node;}
  function colorPermission(select){
    const update=()=>{select.dataset.permission=select.value;};
    select.addEventListener('change',update);
    update();
  }
  const permissionGroups=[
    {title:'Benutzerverwaltung',description:'Konten ansehen; mit Bearbeitungsrecht auch Passwörter zurücksetzen und Benutzer sowie Berechtigungen verwalten',keys:['benutzer']},
    {title:'Kabellager',keys:['kabellager']},
    {title:'Ausholzen',description:'Standardmässig gesperrt. Nur der Hauptadministrator darf den Zugriff freigeben.',keys:['ausholzen']},
    {title:'Stangenlager',description:'Occasion-Material ansehen, erfassen, bearbeiten, reservieren, freigeben und löschen.',keys:['stangenlager']},
    {title:'Baustellenmaterial und Archiv',description:'Materialvorlagen und beendete Baustellen gehören zum Baustellenmaterial; das Archiv hat eine eigene Seite.',keys:['baustellen','materialScannen','materialvorlagen','beendete','archiv']},
    {title:'Fahrzeuge',description:'Fahrzeugseite und Fahrzeugaktionen in Meine Übersicht',keys:['fahrzeuge','fahrzeugeUebernehmen','fahrzeugeErstellen']},
    {title:'Fahrtenbuch',description:'Nutzungs- und Tankverlauf sowie Export und Aufräumen auf der Fahrtenbuchseite',keys:['fahrtenbuch','fahrtenbuchExport']},
    {title:'Berichte und Protokoll',description:'Separate Seiten für Kabel Report und Protokoll',keys:['kabelreport','logs']},
    {title:'Spiel',keys:['spiel']}
  ];
  function groupPermissions(container){
    container.className='permission-groups';
    const grids={},sections=[];
    const known=new Set(permissionGroups.flatMap(group=>group.keys));
    const extra=Object.keys(LagerAccess.areas).filter(key=>!known.has(key));
    for(const group of [...permissionGroups,...(extra.length?[{title:'Weitere Berechtigungen',keys:extra}]:[])]){
      const keys=group.keys.filter(key=>key in LagerAccess.areas);
      if(!keys.length)continue;
      const section=document.createElement('details');section.className='permission-group';
      const summary=document.createElement('summary');
      const name=text('span',group.title);name.className='permission-group-name';
      const state=text('span','Keine Rechte');state.className='permission-state';state.dataset.state='none';
      summary.append(name,state);section.append(summary);
      if(group.description){const note=text('p',group.description);note.className='permission-group-note';section.append(note);}
      const grid=document.createElement('div');grid.className='permission-grid';section.append(grid);container.append(section);
      for(const key of keys)grids[key]=grid;
      sections.push({keys,state});
    }
    return {
      grids,
      updateStatuses(selects){
        for(const {keys,state} of sections){
          const values=keys.map(key=>selects[key]?.value||'none');
          const level=values.every(value=>value==='none')?'none':values.every(value=>value==='edit')?'all':'partial';
          state.dataset.state=level;
          state.textContent=level==='all'?'Alle Rechte':level==='partial'?'Teilweise':'Keine Rechte';
          state.title=level==='all'?'Alle Berechtigungen in diesem Bereich erlaubt.':level==='partial'?'Mindestens eine Berechtigung ist eingeschränkt oder nur zum Ansehen erlaubt.':'Alle Berechtigungen in diesem Bereich gesperrt.';
        }
      }
    };
  }
  const titles={hauptadministrator:'Hauptadministrator',administrator:'Administrator',baustellenverantwortlicher:'Baustellenverantwortlicher',mitarbeiter:'Mitarbeiter',techniker:'Techniker',leseberechtigter:'Leseberechtigter'};
  const titleOrder=Object.keys(titles);
  const rolePresets={
    administrator:{benutzer:'edit',fahrzeuge:'none',fahrzeugeUebernehmen:'none',fahrzeugeErstellen:'none',fahrtenbuch:'none',fahrtenbuchExport:'none',baustellen:'edit',materialScannen:'edit',materialvorlagen:'edit',beendete:'edit',archiv:'edit',kabellager:'edit',stangenlager:'edit',kabelreport:'view',logs:'edit',spiel:'edit'},
    baustellenverantwortlicher:{benutzer:'none',fahrzeuge:'none',fahrzeugeUebernehmen:'none',fahrzeugeErstellen:'none',fahrtenbuch:'none',fahrtenbuchExport:'none',baustellen:'edit',materialScannen:'edit',materialvorlagen:'edit',beendete:'edit',archiv:'view',kabellager:'edit',stangenlager:'edit',kabelreport:'view',logs:'none',spiel:'edit'},
    mitarbeiter:{benutzer:'none',fahrzeuge:'none',fahrzeugeUebernehmen:'none',fahrzeugeErstellen:'none',fahrtenbuch:'none',fahrtenbuchExport:'none',baustellen:'edit',materialScannen:'edit',materialvorlagen:'none',beendete:'none',archiv:'none',kabellager:'edit',stangenlager:'edit',kabelreport:'view',logs:'none',spiel:'edit'},
    techniker:{benutzer:'none',fahrzeuge:'none',fahrzeugeUebernehmen:'none',fahrzeugeErstellen:'none',fahrtenbuch:'none',fahrtenbuchExport:'none',baustellen:'none',materialScannen:'none',materialvorlagen:'none',beendete:'none',archiv:'none',kabellager:'edit',stangenlager:'edit',kabelreport:'view',logs:'none',spiel:'edit'},
    leseberechtigter:{benutzer:'none',fahrzeuge:'view',fahrzeugeUebernehmen:'none',fahrzeugeErstellen:'none',fahrtenbuch:'none',fahrtenbuchExport:'none',baustellen:'view',materialScannen:'none',materialvorlagen:'none',beendete:'none',archiv:'view',kabellager:'view',stangenlager:'view',kabelreport:'view',logs:'none',spiel:'view'}
  };

  function effectivePermissions(row){
    const defaults=LagerAccess.defaults(row.id),permissions={...defaults,...row.access?.permissions};
    for(const key of ['beendete','materialvorlagen']){
      if(row.access&&!(key in (row.access.permissions||{})))permissions[key]=defaults[key]==='edit'&&permissions.baustellen==='edit'?'edit':'none';
    }
    if(!row.access?.permissions?.materialScannen)permissions.materialScannen=permissions.baustellen==='edit'?'edit':'none';
    return permissions;
  }
  function titleFor(row){
    if(row.id===LagerAccess.MASTER)return 'hauptadministrator';
    if(titleOrder.includes(row.adminTitle)&&row.adminTitle!=='hauptadministrator')return row.adminTitle;
    const p=effectivePermissions(row);
    if(['kabellager','baustellen','archiv','materialvorlagen','beendete'].every(key=>p[key]==='edit'))return 'administrator';
    if(p.baustellen==='edit'&&p.beendete==='edit')return 'baustellenverantwortlicher';
    if(Object.entries(p).some(([key,value])=>key!=='spiel'&&value==='edit'))return 'mitarbeiter';
    return 'leseberechtigter';
  }
  function compareUsers(a,b){
    return titleOrder.indexOf(titleFor(a))-titleOrder.indexOf(titleFor(b))||
      String(a.username||a.email||a.id).localeCompare(String(b.username||b.email||b.id),'de-CH')||
      a.id.localeCompare(b.id);
  }
  function render(){
    list.replaceChildren();const query=search.value.toLocaleLowerCase('de-CH');
    const filtered=rows.filter(row=>[row.id,row.username,row.email,titles[titleFor(row)]].some(value=>String(value||'').toLocaleLowerCase('de-CH').includes(query))).sort(compareUsers);
    if(!filtered.length){list.append(text('p','Keine Benutzerprofile gefunden.'));return;}
    for(const row of filtered){
      const master=row.id===LagerAccess.MASTER,protectedAccount=master||titleFor(row)==='administrator';
      const isMainAdmin=auth.currentUser?.uid===LagerAccess.MASTER;
      const mayManage=LagerAccess.write('benutzer')&&(isMainAdmin||!protectedAccount);
      const card=document.createElement('details');card.className='user-card';
      const summary=document.createElement('summary');
      summary.append(text('strong',row.username||row.email||'Benutzer ohne Namen'),text('span',titles[titleFor(row)]));
      card.append(summary);
      const date=row.lastSeenAt?.toDate?.();const meta=text('p',(row.email||'Keine E-Mail hinterlegt')+' · UID: '+row.id+' · Letzte Aktivität: '+(date?date.toLocaleString('de-CH'):'Noch nicht erfasst'));meta.className='user-meta';card.append(meta);
      const preference=row.pushPreference,activeUntil=preference?.activeUntil?.toMillis?.();
      const pushState=!pushStatusAvailable?'unknown':preference?.enabled===true?(Number.isFinite(activeUntil)?(activeUntil>Date.now()?'enabled':'expired'):'unknown'):'disabled';
      const pushLabels={enabled:'Aktiviert',disabled:'Nicht aktiviert',expired:'Registrierung abgelaufen',unknown:'Status nicht verfügbar'};
      const pushStatus=text('p','Benachrichtigungen: '+pushLabels[pushState]);pushStatus.className='user-push-status';pushStatus.dataset.state=pushState;
      pushStatus.title='Gespeicherter Status für mindestens ein Gerät. Änderungen in den Browser- oder Smartphone-Einstellungen sind nicht immer erkennbar.';card.append(pushStatus);
      const label=text('label','Benutzername');const input=document.createElement('input');input.type='text';input.maxLength=120;input.value=row.username||'';input.readOnly=!mayManage;label.append(input);card.append(label);
      const titleLabel=text('label','Titel'),titleSelect=document.createElement('select');
      titleSelect.style.cssText='width:100%;max-width:100%;min-width:0;padding:10px;border:1px solid #ccd5df;border-radius:8px;background:white;font:inherit;margin:6px 0 12px';
      for(const [value,name] of Object.entries(titles)){
        if(!master&&value==='hauptadministrator')continue;
        const option=text('option',name);option.value=value;titleSelect.append(option);
      }
      titleSelect.value=titleFor(row);titleSelect.disabled=master||!mayManage;titleLabel.append(titleSelect);card.append(titleLabel);
      const grid=document.createElement('div');grid.className='permission-grid';const selects={},permissionSections=groupPermissions(grid),groupGrids=permissionSections.grids;
      const permissions=effectivePermissions(row);
      const displaySelects={};
      if(master&&isMainAdmin){
        for(const [key,name] of [['fahrzeuge','Fahrzeuge anzeigen'],['fahrtenbuch','Fahrtenbuch anzeigen'],['ausholzenOriginale','Originalnamen der Ortschaften und Leitungen anzeigen']]){
          const label=text('label',name),select=document.createElement('select');
          for(const [value,title] of [['edit','Aktiviert'],['none','Deaktiviert']]){const option=text('option',title);option.value=value;select.append(option);}
          select.value=row.masterDisplay?.[key]===false?'none':'edit';colorPermission(select);displaySelects[key]=select;label.append(select);
          if(key==='ausholzenOriginale'){
            select.id='showClearingOriginals';
            const hint=text('small','Deaktiviert zeigt dir nur die alternativen Namen. Zum Bearbeiten der Originaldaten wieder aktivieren.');
            hint.id='originalsHint';select.setAttribute('aria-describedby',hint.id);
            label.append(hint);groupGrids.ausholzen.append(label);
          }else groupGrids[key].append(label);
        }
      }
      for(const [key,name]of Object.entries(LagerAccess.areas)){const label=text('label',name),select=document.createElement('select');for(const [value,title]of (key==='materialScannen'?[['none','Deaktiviert'],['edit','Aktiviert']]:['fahrtenbuch','fahrtenbuchExport'].includes(key)?[['none','Gesperrt'],['edit','Ansehen und bearbeiten']]:['materialvorlagen','beendete','fahrzeugeErstellen','fahrzeugeUebernehmen'].includes(key)?[['none','Nicht erlaubt'],['edit',key==='fahrzeugeUebernehmen'?'Belegte Fahrzeuge übernehmen':key==='fahrzeugeErstellen'?'Neue Fahrzeuge hinzufügen':key==='beendete'?'Archivieren, bearbeiten, wiederherstellen und löschen':'Erstellen, bearbeiten und löschen']]:[['none','Gesperrt'],['view','Nur ansehen'],['edit','Ansehen und bearbeiten']])){const option=text('option',title);option.value=value;select.append(option);}select.value=master?'edit':permissions[key]||'none';select.disabled=(key==='ausholzen'&&!isMainAdmin)||(protectedAccount&&!isMainAdmin)||master||row.id===auth.currentUser?.uid||!mayManage;colorPermission(select);selects[key]=select;label.append(select);groupGrids[key].append(label);}
      grid.addEventListener('change',()=>permissionSections.updateStatuses(selects));
      permissionSections.updateStatuses(selects);
      const permissionsPanel=document.createElement('details');permissionsPanel.className='permissions-panel';permissionsPanel.append(text('summary','Berechtigungen'),grid);card.append(permissionsPanel);const save=text('button','Änderungen speichern');save.type='button';save.hidden=!mayManage;save.disabled=!mayManage;const feedback=text('p','');feedback.className='user-feedback';feedback.setAttribute('role','status');card.append(save,feedback);
      const remove=text('button','Konto löschen');remove.type='button';remove.className='delete-account';remove.disabled=master||!mayManage||row.id===auth.currentUser?.uid;
      remove.hidden=!mayManage||master;
      remove.title=protectedAccount?'Administratorkonten können nur vom Hauptadministrator gelöscht werden.':'Anmeldekonto dauerhaft löschen';
      card.insertBefore(remove,feedback);
      if(protectedAccount&&!isMainAdmin){
        const notice=text('p','Dieses Administratorkonto kann nur vom Hauptadministrator geändert werden.');
        notice.className='muted';card.insertBefore(notice,feedback);
      }
      // Passwort-Links für Administratoren erstellt ausschliesslich der Hauptadministrator.
      if(mayManage){
        const reset=text('button','Passwort zurücksetzen');reset.type='button';
        const icon=document.createElement('i');icon.className='fa-solid fa-key';icon.setAttribute('aria-hidden','true');reset.prepend(icon);
        reset.disabled=!row.email;reset.title='Link zum Zurücksetzen erzeugen';card.insertBefore(reset,feedback);
        const linkPanel=document.createElement('div');linkPanel.hidden=true;
        const linkLabel=text('label','Passwort-Link für '+(row.email||row.username||row.id));
        const linkInput=document.createElement('input');linkInput.type='text';linkInput.readOnly=true;linkInput.style.width='100%';linkInput.style.boxSizing='border-box';
        linkLabel.append(linkInput);const copy=text('button','Link kopieren');copy.type='button';
        linkPanel.append(linkLabel,copy);card.insertBefore(linkPanel,feedback);
        copy.addEventListener('click',async()=>{
          try{await navigator.clipboard.writeText(linkInput.value);feedback.textContent='Passwort-Link kopiert.';}
          catch(_){linkInput.focus();linkInput.select();feedback.textContent='Bitte den markierten Link kopieren.';}
        });
        reset.addEventListener('click',async()=>{
          if(reset.disabled||!mayManage||!LagerAccess.requireWrite('benutzer'))return;
          reset.disabled=true;linkPanel.hidden=true;linkInput.value='';feedback.style.color='';feedback.textContent='Passwort-Link wird erstellt …';
          try{
            const result=await generateResetLink({uid:row.id}),data=result.data;
            if(data?.uid!==row.id||typeof data.resetLink!=='string'||!data.resetLink.startsWith('https://'))throw Error('Ungültige Serverantwort');
            linkInput.value=data.resetLink;linkPanel.hidden=false;
            feedback.style.color='#1b5e20';feedback.textContent='Link für '+data.email+' erstellt. Kopiere ihn und sende ihn der Person. Es wurde keine E-Mail versendet.';
          }catch(error){
            feedback.style.color='#b3261e';
            feedback.textContent=['functions/not-found','functions/failed-precondition','functions/permission-denied'].includes(error.code)?error.message:'Der Passwort-Link konnte nicht erstellt werden. Prüfe, ob lagerPasswordResetLink in Firebase veröffentlicht ist.';
          }finally{reset.disabled=!row.email;}
        });
      }
      remove.addEventListener('click',async()=>{
        if(master||!mayManage||row.id===auth.currentUser?.uid||!LagerAccess.requireWrite('benutzer'))return;
        const answer=prompt('Konto dauerhaft löschen?\n\n'+(row.email||row.username||row.id)+'\nUID: '+row.id+'\n\nDas Anmeldekonto, Profil und die Rechte werden gelöscht. Baustellen und Protokolle bleiben erhalten.\n\nZum Bestätigen bitte LÖSCHEN eingeben.');
        if(answer?.trim().toLocaleUpperCase('de-CH')!=='LÖSCHEN')return;
        save.disabled=true;remove.disabled=true;refresh.disabled=true;feedback.textContent='Konto wird gelöscht …';
        try{const result=await deleteAccount({uid:row.id,confirmUid:row.id});if(result.data?.deleted!==true||result.data.uid!==row.id)throw Error('Ungültige Serverantwort');rows=rows.filter(entry=>entry.id!==row.id);render();status.textContent='Konto gelöscht.';}catch(error){console.error(error);feedback.style.color='#b3261e';feedback.textContent='Löschen fehlgeschlagen. Prüfe, ob lagerDeleteUser in Firebase veröffentlicht ist. Bei einem Serverfehler kann das Konto bereits gesperrt oder gelöscht sein; bitte erneut versuchen.';}finally{save.disabled=false;remove.disabled=false;refresh.disabled=false;}
      });
      save.addEventListener('click',async()=>{
        if(!mayManage||!LagerAccess.requireWrite('benutzer'))return;
        save.disabled=true;remove.disabled=true;feedback.textContent='Wird gespeichert …';
        try{
          // Profile names and access rights change atomically; metadata stays intact.
          const batch=db.batch(),timestamp=firebase.firestore.FieldValue.serverTimestamp(),username=clean(input.value);
          const masterDisplay=master&&isMainAdmin?Object.fromEntries(Object.entries(displaySelects).map(([key,select])=>[key,select.value==='edit'])):null;
          batch.set(db.collection('users').doc(row.id),{username,adminTitle:master?'hauptadministrator':titleSelect.value,updatedAt:timestamp,...(masterDisplay?{masterDisplay}:{})},{merge:true});
          const selected=Object.fromEntries(Object.entries(selects).map(([key,select])=>[key,select.value]));
          if(!master&&row.id!==auth.currentUser?.uid)batch.set(db.collection('user_access').doc(row.id),{permissions:selected,updatedAt:timestamp,updatedBy:auth.currentUser.uid});
          await batch.commit();if(masterDisplay)row.masterDisplay=masterDisplay;row.username=username;row.adminTitle=master?'hauptadministrator':titleSelect.value;if(!master)row.access={permissions:selected};input.value=username;feedback.style.color='#1b5e20';render();status.textContent='Gespeichert. Die Liste wurde nach Titel sortiert.';
        }catch(error){console.error(error);feedback.style.color='#b3261e';feedback.textContent='Speichern fehlgeschlagen. Prüfe, ob die neuen Firestore-Regeln veröffentlicht sind.';}finally{save.disabled=!mayManage;remove.disabled=master||!mayManage||row.id===auth.currentUser?.uid;}
      });list.append(card);
    }
  }
  async function load(){
    if(busy)return;busy=true;refresh.disabled=true;status.textContent='Benutzer werden geladen …';
    try{
      const [profiles,access]=await Promise.all([db.collection('users').get(),db.collection('user_access').get()]);
      const profileMap=new Map(profiles.docs.map(doc=>[doc.id,doc.data()])),accessMap=new Map(access.docs.map(doc=>[doc.id,doc.data()]));
      let pushMap=new Map();pushStatusAvailable=false;
      try{const preferences=await db.collection('push_preferences').get();pushMap=new Map(preferences.docs.map(doc=>[doc.id,doc.data()]));pushStatusAvailable=true;}
      catch(error){console.error('Benachrichtigungsstatus konnte nicht geladen werden.',error);}
      let complete=true,accounts=[];
      try{let pageToken;const seen=new Set();do{const result=await listAccounts(pageToken?{pageToken}:{});if(!Array.isArray(result.data?.users))throw Error('Ungültige Benutzerliste');accounts.push(...result.data.users);pageToken=result.data.pageToken;if(pageToken){if(seen.has(pageToken))throw Error('Wiederholter Seitenschlüssel');seen.add(pageToken);}}while(pageToken);}
      catch(error){console.error(error);complete=false;accounts=profiles.docs.map(doc=>({uid:doc.id,email:doc.data().email||''}));}
      rows=accounts.map(account=>({...profileMap.get(account.uid),id:account.uid,email:account.email,username:profileMap.get(account.uid)?.username||account.displayName||'',access:accessMap.get(account.uid),pushPreference:pushMap.get(account.uid)})).sort((a,b)=>String(a.username||a.email||a.id).localeCompare(String(b.username||b.email||b.id),'de-CH'));
      loadedUid=complete?auth.currentUser?.uid:null;
      status.textContent=complete?rows.length+' registrierte Konten':rows.length+' Benutzerprofile – unvollständige Liste. Bitte lagerListUsers in Firebase veröffentlichen.';render();
    }catch(error){console.error(error);list.replaceChildren();status.textContent='Benutzer konnten nicht geladen werden. Bitte zuerst die neuen Firestore-Regeln veröffentlichen.';}
    finally{busy=false;refresh.disabled=false;}
  }
  const createAccount=functions.httpsCallable('lagerCreateUser'),newForm=document.getElementById('newUserForm'),newStatus=document.getElementById('newUserStatus'),newSubmit=document.getElementById('newUserSubmit'),newResult=document.getElementById('newUserResult'),newLink=document.getElementById('newUserLink'),newSelects={};
  const newPermissionsContainer=document.getElementById('newUserPermissions'),newSections=groupPermissions(newPermissionsContainer),newGroupGrids=newSections.grids;
  newPermissionsContainer.addEventListener('change',()=>newSections.updateStatuses(newSelects));
  for(const [key,name]of Object.entries(LagerAccess.areas)){
    const label=text('label',name),select=document.createElement('select');
    const choices=key==='materialScannen'?[['none','Deaktiviert'],['edit','Aktiviert']]:['fahrtenbuch','fahrtenbuchExport'].includes(key)?[['none','Gesperrt'],['edit','Ansehen und bearbeiten']]:['materialvorlagen','beendete','fahrzeugeErstellen','fahrzeugeUebernehmen'].includes(key)?[['none','Nicht erlaubt'],['edit','Erlaubt']]:[['none','Gesperrt'],['view','Nur ansehen'],['edit','Ansehen und bearbeiten']];
    for(const [value,title]of choices){const option=text('option',title);option.value=value;select.append(option);}
    if(key==='ausholzen')select.disabled=true;
    colorPermission(select);
    newSelects[key]=select;label.append(select);newGroupGrids[key].append(label);
  }
  const newRole=document.getElementById('newUserRole');
  for(const [key,label] of Object.entries(titles)){
    if(key==='hauptadministrator')continue;
    const option=text('option',label);option.value=key;newRole.append(option);
  }
  function applyNewRolePreset(){
    const preset=rolePresets[newRole.value];
    if(!preset)return;
    for(const [key,select] of Object.entries(newSelects)){
      select.value=preset[key]||'none';
      select.dataset.permission=select.value;
    }
    newSections.updateStatuses(newSelects);
  }
  newRole.addEventListener('change',applyNewRolePreset);
  function resetNewUserPreset(){newRole.value='mitarbeiter';applyNewRolePreset();}
  resetNewUserPreset();
  auth.onAuthStateChanged(user=>{newSelects.ausholzen.disabled=user?.uid!==LagerAccess.MASTER;if(newSelects.ausholzen.disabled){newSelects.ausholzen.value='none';newSelects.ausholzen.dataset.permission='none';newSections.updateStatuses(newSelects);}});
  let creating=false;
  newForm.addEventListener('submit',async event=>{
    event.preventDefault();if(!LagerAccess.requireWrite('benutzer'))return;if(creating||!newForm.reportValidity())return;
    if(auth.currentUser?.uid!==LagerAccess.MASTER&&newRole.value==='administrator'){
      newStatus.textContent='Nur der Hauptadministrator darf Administratoren erstellen.';
      return;
    }
    if(auth.currentUser?.uid!==LagerAccess.MASTER&&['kabellager','baustellen','archiv','materialvorlagen','beendete'].every(key=>newSelects[key]?.value==='edit')){
      newStatus.textContent='Nur der Hauptadministrator darf Konten mit Administratorrechten erstellen.';
      return;
    }
    creating=true;newSubmit.disabled=true;newResult.hidden=true;newLink.value='';newStatus.textContent='Konto wird erstellt …';
    const email=document.getElementById('newUserEmail').value.trim(),username=document.getElementById('newUserName').value.trim(),adminTitle=newRole.value,permissions=Object.fromEntries(Object.entries(newSelects).map(([key,select])=>[key,select.value]));
    try{
      const result=await createAccount({email,username,adminTitle,permissions});if(result.data?.created!==true||!result.data.uid)throw Error('Ungültige Serverantwort');
      newForm.reset();resetNewUserPreset();newLink.value=result.data.setupLink||'';newResult.hidden=!result.data.setupLink;
      newStatus.textContent=result.data.setupLink?'Konto erstellt. Kopiere den Passwort-Link und gib ihn dem neuen Benutzer weiter.':'Konto erstellt. Der Passwort-Link konnte nicht erzeugt werden. Der Benutzer kann auf der Anmeldeseite sein Passwort zurücksetzen.';
      await load();
    }catch(error){newStatus.textContent=error.code==='functions/already-exists'?'Diese E-Mail hat bereits ein Konto.':error.code==='functions/invalid-argument'?'Bitte E-Mail, Benutzername und Rechte prüfen.':error.code==='functions/internal'?(error.message||'Erstellen fehlgeschlagen. Bitte die Kontoliste prüfen.'):'Erstellen fehlgeschlagen. Prüfe, ob lagerCreateUser in Firebase veröffentlicht ist. Bei einem Verbindungsfehler zuerst die Kontoliste aktualisieren.';}
    finally{creating=false;newSubmit.disabled=false;}
  });
  document.getElementById('newUserCopy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(newLink.value);newStatus.textContent='Passwort-Link kopiert.';}catch(_){newLink.focus();newLink.select();newStatus.textContent='Bitte den markierten Link kopieren.';}});
  search.addEventListener('input',render);refresh.addEventListener('click',load);
  LagerAccess.onAuthStateChanged(user=>{if(!user){location.replace('home.html');return;}document.getElementById('openNewUser').hidden=!LagerAccess.write('benutzer');document.getElementById('userAdmin').hidden=false;if(loadedUid===user.uid)return;return load();});
})();



