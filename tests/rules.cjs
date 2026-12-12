const fs=require('fs');
const {initializeTestEnvironment,assertFails,assertSucceeds}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,getDocs,collection,updateDoc,deleteDoc,serverTimestamp,writeBatch}=require('firebase/firestore');
const MASTER='pmyu29TlC3QM7JIysmy2EmiHSWW2';
const areas=['kabellager','baustellen','archiv','kabelreport','logs','spiel','gespart'];
const levels=value=>Object.fromEntries(areas.map(key=>[key,value]));
(async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-lager-access',firestore:{host:'127.0.0.1',port:8089,rules:fs.readFileSync(__dirname+'/../firestore.rules','utf8')}});
 try{
  await env.withSecurityRulesDisabled(async context=>{const db=context.firestore();for(const [path,data]of Object.entries({'users/worker':{username:'Max',email:'max@example.com'},'user_access/worker':{permissions:levels('view')},'bobinen/a':{status:'Lager'},'baustellen/a':{status:'aktiv'},'baustellen/b':{status:'archiviert'},'baustellen/c':{status:'rausschreiben'},'baustellen_material/c':{baustelleId:'c'},'baustellen_material/a':{baustelleId:'b'},'logs/a':{aktion:'test'},'material_vorlagen/a':{material:'test'},'kabel_report_snapshots/a':{year:2026},'strommastRanking/a':{score:10},'gespart_tarife/a':{tarif:1}}))await setDoc(doc(db,path),data);});
  const master=env.authenticatedContext(MASTER,{email:'martin@example.com'}).firestore(),worker=env.authenticatedContext('worker',{email:'max@example.com'}).firestore(),other=env.authenticatedContext('other',{email:'other@example.com'}).firestore(),anon=env.unauthenticatedContext().firestore();
  await assertSucceeds(getDocs(collection(master,'users')));await assertFails(getDocs(collection(worker,'users')));await assertFails(getDoc(doc(worker,'users/other')));
  await assertSucceeds(updateDoc(doc(master,'users/worker'),{username:'Renamed'}));
  await assertFails(setDoc(doc(worker,'user_access/worker'),{permissions:levels('edit')}));await assertFails(setDoc(doc(other,'user_access/other'),{permissions:levels('edit')}));
  await assertFails(updateDoc(doc(worker,'users/worker'),{username:'Own name',updatedAt:serverTimestamp()}));await assertSucceeds(setDoc(doc(worker,'users/worker'),{email:'max@example.com',lastSeenAt:serverTimestamp()},{merge:true}));
  await assertFails(updateDoc(doc(worker,'users/worker'),{email:'forged@example.com'}));await assertFails(updateDoc(doc(worker,'users/worker'),{permissions:levels('edit')}));
  await assertSucceeds(setDoc(doc(other,'users/other'),{email:'other@example.com',lastSeenAt:serverTimestamp()},{merge:true}));
  for(const path of ['bobinen/a','baustellen/a','baustellen_material/a','material_vorlagen/a','logs/a','kabel_report_snapshots/a','strommastRanking/a','gespart_tarife/a']){await assertSucceeds(getDoc(doc(worker,path)));await assertFails(updateDoc(doc(worker,path),{test:true}));await assertFails(deleteDoc(doc(worker,path)));await assertFails(getDoc(doc(anon,path)));}
  const setRights=async permissions=>assertSucceeds(setDoc(doc(master,'user_access/worker'),{permissions,updatedAt:serverTimestamp(),updatedBy:MASTER}));
  await setRights(levels('none'));for(const path of ['bobinen/a','baustellen/a','logs/a','strommastRanking/a'])await assertFails(getDoc(doc(worker,path)));
  await setRights({...levels('none'),archiv:'view'});await assertSucceeds(getDoc(doc(worker,'baustellen/b')));await assertFails(deleteDoc(doc(worker,'baustellen/b')));await assertFails(getDoc(doc(worker,'bobinen/a')));
  await setRights({...levels('none'),kabelreport:'view'});await assertSucceeds(getDoc(doc(worker,'logs/a')));await assertSucceeds(getDoc(doc(worker,'kabel_report_snapshots/a')));await assertFails(updateDoc(doc(worker,'kabel_report_snapshots/a'),{test:true}));
  await setRights({...levels('edit'),materialvorlagen:'edit'});for(const path of ['bobinen/a','baustellen/a','baustellen_material/a','material_vorlagen/a','kabel_report_snapshots/a','gespart_tarife/a'])await assertSucceeds(updateDoc(doc(worker,path),{test:true}));await assertFails(updateDoc(doc(worker,'logs/a'),{test:true}));await assertSucceeds(deleteDoc(doc(worker,'baustellen/b')));
  // Ausholzen: default deny, explicit grant and ownership.
  const clearingPath='ausholzen_leitungen_v2/ABCDEFGHIJKLMNOPQRST', originalPath='ausholzen_originale/ABCDEFGHIJKLMNOPQRST';
  await assertSucceeds(setDoc(doc(master,'ausholzen_gemeinden/test'),{name:'Testgemeinde',createdAt:serverTimestamp()}));
  const pair=writeBatch(master);
  pair.set(doc(master,clearingPath),{gemeindeId:'test',nummer:'NS Dorf',stationsnummer:'Dorf',stationKey:'abcdefghijklmnopqrst',leitungstyp:'LRBT',abschnitt:'',lat:46.8,lng:7.2,bemerkung:'',status:'offen',startedBy:null,startedName:'',startedAt:null,finishedBy:null,finishedName:'',finishedAt:null,updatedAt:serverTimestamp(),createdAt:serverTimestamp()});
  pair.set(doc(master,originalPath),{originalNummer:'LRBT-123',originalStation:'STMT-5'});
  await assertSucceeds(pair.commit());
  for(const db of [anon,other,worker]){await assertFails(getDoc(doc(db,clearingPath)));await assertFails(getDocs(collection(db,'ausholzen_gemeinden')));}
  await setRights({...levels('none'),ausholzen:'view'});
  await assertSucceeds(getDoc(doc(worker,clearingPath)));
  await assertSucceeds(getDoc(doc(master,originalPath)));
  await assertFails(getDoc(doc(worker,originalPath)));
  await assertFails(updateDoc(doc(worker,clearingPath),{bemerkung:'Verboten',updatedAt:serverTimestamp()}));
  await setRights({...levels('none'),ausholzen:'edit'});
  await assertSucceeds(updateDoc(doc(worker,clearingPath),{bemerkung:'Test',updatedAt:serverTimestamp()}));
  await assertFails(updateDoc(doc(worker,clearingPath),{status:'erledigt',finishedBy:'worker',finishedName:'Max',finishedAt:serverTimestamp(),updatedAt:serverTimestamp()}));
  await assertFails(updateDoc(doc(worker,clearingPath),{status:'inArbeit',startedBy:'other',startedName:'Max',startedAt:serverTimestamp(),updatedAt:serverTimestamp()}));
  await assertSucceeds(updateDoc(doc(worker,clearingPath),{status:'inArbeit',startedBy:'worker',startedName:'Max',startedAt:serverTimestamp(),updatedAt:serverTimestamp()}));
  await assertSucceeds(updateDoc(doc(worker,clearingPath),{status:'erledigt',finishedBy:'worker',finishedName:'Max',finishedAt:serverTimestamp(),updatedAt:serverTimestamp()}));
  await assertFails(deleteDoc(doc(worker,clearingPath)));
  const preserved=(await getDoc(doc(master,clearingPath))).data();if(preserved.lat!==46.8||preserved.lng!==7.2)throw Error('GPS changed');
  const removal=writeBatch(master);removal.delete(doc(master,clearingPath));removal.delete(doc(master,originalPath));await assertSucceeds(removal.commit());
  await setRights({...levels('edit'),materialvorlagen:'edit'});
  // Stangenlager: explicit opt-in, no read/write escalation, no reservation overwrite.
  const itemPath='stangenlager/test';
  const item=()=>({name:'BVK',infos:'Occasion',image:'data:image/jpeg;base64,AAAA',createdAt:serverTimestamp(),updatedAt:serverTimestamp(),reservation:null});
  await assertSucceeds(setDoc(doc(master,itemPath),item()));
  await assertFails(getDoc(doc(anon,itemPath)));
  await assertFails(getDoc(doc(other,itemPath)));
  await assertFails(getDoc(doc(worker,itemPath)));
  await setRights({...levels('none'),stangenlager:'view'});
  await assertSucceeds(getDoc(doc(worker,itemPath)));
  await assertFails(setDoc(doc(worker,'stangenlager/new'),item()));
  await assertFails(updateDoc(doc(worker,itemPath),{name:'Verboten',updatedAt:serverTimestamp()}));
  await assertFails(deleteDoc(doc(worker,itemPath)));
  await setRights({...levels('none'),stangenlager:'edit'});
  await assertSucceeds(setDoc(doc(worker,'stangenlager/new'),item()));
  await assertFails(setDoc(doc(worker,'stangenlager/invalid'),{...item(),image:'https://example.test/photo.jpg'}));
  await assertSucceeds(updateDoc(doc(worker,itemPath),{name:'BVK 2',updatedAt:serverTimestamp()}));
  const reservation={site:'Testbaustelle',person:'Max',uid:'worker',date:serverTimestamp()};
  await assertFails(updateDoc(doc(worker,itemPath),{reservation:{...reservation,uid:'other'},updatedAt:serverTimestamp()}));
  await assertSucceeds(updateDoc(doc(worker,itemPath),{reservation,updatedAt:serverTimestamp()}));
  await assertFails(updateDoc(doc(worker,itemPath),{reservation:{...reservation,site:'Andere Baustelle'},updatedAt:serverTimestamp()}));
  await assertSucceeds(updateDoc(doc(worker,itemPath),{reservation:null,updatedAt:serverTimestamp()}));
  await assertSucceeds(deleteDoc(doc(worker,'stangenlager/new')));
  await assertSucceeds(deleteDoc(doc(master,itemPath)));
  await assertFails(setDoc(doc(master,'user_access/worker'),{permissions:{...levels('none'),stangenlager:'invalid'},updatedAt:serverTimestamp(),updatedBy:MASTER}));
  await setRights({...levels('edit'),materialvorlagen:'edit'});
  // Mast Runner 2.0: players may only save their own improving record;
  // only the master may delete ranking documents.
  const runnerEntry=score=>({name:'Max',score,distance:100,obstacles:3,createdAt:serverTimestamp()});
  await assertSucceeds(setDoc(doc(worker,'strommastRankingV2/worker'),runnerEntry(20)));
  await assertSucceeds(getDoc(doc(worker,'strommastRankingV2/worker')));
  await assertFails(setDoc(doc(worker,'strommastRankingV2/other'),runnerEntry(999)));
  await assertFails(deleteDoc(doc(worker,'strommastRankingV2/worker')));
  await assertFails(updateDoc(doc(worker,'strommastRankingV2/worker'),{score:19,createdAt:serverTimestamp()}));
  await assertSucceeds(updateDoc(doc(worker,'strommastRankingV2/worker'),{score:21,createdAt:serverTimestamp()}));
  await assertFails(getDoc(doc(anon,'strommastRankingV2/worker')));
  await assertSucceeds(deleteDoc(doc(master,'strommastRankingV2/worker')));
  await setRights({...levels('edit'),materialvorlagen:'none'});await assertSucceeds(getDoc(doc(worker,'material_vorlagen/a')));await assertFails(setDoc(doc(worker,'material_vorlagen/new'),{material:'Neu'}));await assertFails(updateDoc(doc(worker,'material_vorlagen/a'),{material:'Geändert'}));await assertFails(deleteDoc(doc(worker,'material_vorlagen/a')));
  await setRights({...levels('edit'),materialvorlagen:'edit'});await assertSucceeds(setDoc(doc(worker,'material_vorlagen/new'),{material:'Neu'}));await assertSucceeds(updateDoc(doc(worker,'material_vorlagen/new'),{material:'Geändert'}));await assertSucceeds(deleteDoc(doc(worker,'material_vorlagen/new')));
  await assertFails(setDoc(doc(master,'user_access/'+MASTER),{permissions:levels('none'),updatedAt:serverTimestamp(),updatedBy:MASTER}));await assertFails(setDoc(doc(master,'user_access/worker'),{permissions:{...levels('edit'),kabellager:'invalid'},updatedAt:serverTimestamp(),updatedBy:MASTER}));
  const admin=env.authenticatedContext('smnnQd4RhEQZR3uuNN0otNALUqi1').firestore();await assertFails(getDocs(collection(admin,'users')));await assertFails(updateDoc(doc(admin,'users/worker'),{username:'forged'}));
  await setRights({...levels('edit'),beendete:'none'});await assertSucceeds(updateDoc(doc(worker,'baustellen/a'),{name:'Aktiv bearbeitet'}));await assertSucceeds(getDoc(doc(worker,'baustellen/c')));await assertFails(updateDoc(doc(worker,'baustellen/c'),{name:'Verboten'}));await assertFails(updateDoc(doc(worker,'baustellen/c'),{status:'aktiv'}));await assertFails(updateDoc(doc(worker,'baustellen/c'),{status:'archiviert'}));await assertFails(deleteDoc(doc(worker,'baustellen/c')));await assertFails(updateDoc(doc(worker,'baustellen_material/c'),{anzahl:2}));await assertFails(deleteDoc(doc(worker,'baustellen_material/c')));await assertFails(updateDoc(doc(worker,'baustellen/a'),{status:'archiviert'}));
  await setRights({...levels('edit'),beendete:'edit'});await assertSucceeds(updateDoc(doc(worker,'baustellen/c'),{name:'Erlaubt'}));await assertSucceeds(updateDoc(doc(worker,'baustellen_material/c'),{anzahl:2}));await assertSucceeds(updateDoc(doc(worker,'baustellen/c'),{status:'aktiv'}));await assertSucceeds(updateDoc(doc(worker,'baustellen/c'),{status:'rausschreiben'}));await assertSucceeds(updateDoc(doc(worker,'baustellen/c'),{status:'archiviert'}));await assertSucceeds(deleteDoc(doc(worker,'baustellen_material/c')));await assertSucceeds(deleteDoc(doc(worker,'baustellen/c')));
  // Delegated user administrators must not modify, delete, promote or demote administrator accounts.
  await env.withSecurityRulesDisabled(async context=>{
    const db=context.firestore();
    for(const [path,data]of Object.entries({
      'users/editor':{username:'Editor',adminTitle:'mitarbeiter'},
      'user_access/editor':{permissions:{...levels('view'),benutzer:'edit'}},
      'users/protectedAdmin':{username:'Admin',adminTitle:'administrator'},
      'user_access/protectedAdmin':{permissions:{...levels('view'),benutzer:'edit'}},
      'users/subordinate':{username:'Techniker',adminTitle:'techniker'},
      'user_access/subordinate':{permissions:levels('view')},
      'users/implicitAdmin':{username:'Legacy Admin'},
      'user_access/implicitAdmin':{permissions:{...levels('edit'),materialvorlagen:'edit',beendete:'edit'}},
      'users/untitled':{username:'Ohne Titel'},
      'user_access/untitled':{permissions:levels('view')}
    }))await setDoc(doc(db,path),data);
  });
  const editor=env.authenticatedContext('editor',{email:'editor@example.com'}).firestore();
  const fullAdminRights={...levels('edit'),materialvorlagen:'edit',beendete:'edit'};
  await assertSucceeds(getDoc(doc(editor,'users/protectedAdmin')));
  await assertFails(updateDoc(doc(editor,'users/protectedAdmin'),{username:'Geändert'}));
  await assertFails(updateDoc(doc(editor,'users/protectedAdmin'),{adminTitle:'mitarbeiter'}));
  await assertFails(deleteDoc(doc(editor,'users/protectedAdmin')));
  await assertFails(setDoc(doc(editor,'user_access/protectedAdmin'),{permissions:levels('view'),updatedAt:serverTimestamp(),updatedBy:'editor'}));
  await assertFails(deleteDoc(doc(editor,'user_access/protectedAdmin')));
  await assertFails(updateDoc(doc(editor,'users/implicitAdmin'),{username:'Geändert'}));
  await assertFails(setDoc(doc(editor,'user_access/implicitAdmin'),{permissions:levels('view'),updatedAt:serverTimestamp(),updatedBy:'editor'}));
  await assertFails(updateDoc(doc(editor,'users/subordinate'),{adminTitle:'administrator'}));
  await assertFails(setDoc(doc(editor,'user_access/untitled'),{permissions:fullAdminRights,updatedAt:serverTimestamp(),updatedBy:'editor'}));
  await assertSucceeds(updateDoc(doc(editor,'users/subordinate'),{username:'Geändert'}));
  await assertSucceeds(setDoc(doc(editor,'user_access/subordinate'),{permissions:levels('view'),updatedAt:serverTimestamp(),updatedBy:'editor'}));
  const roleBatch=writeBatch(editor);
  roleBatch.set(doc(editor,'users/protectedAdmin'),{adminTitle:'mitarbeiter'},{merge:true});
  roleBatch.set(doc(editor,'user_access/protectedAdmin'),{permissions:levels('view'),updatedAt:serverTimestamp(),updatedBy:'editor'});
  await assertFails(roleBatch.commit());
  await assertSucceeds(updateDoc(doc(master,'users/protectedAdmin'),{username:'Durch Hauptadministrator geändert'}));
  await assertSucceeds(setDoc(doc(master,'user_access/protectedAdmin'),{permissions:levels('view'),updatedAt:serverTimestamp(),updatedBy:MASTER}));

  const sixRights=levels('view');delete sixRights.gespart;await setRights(sixRights);await assertFails(getDoc(doc(worker,'gespart_tarife/a')));await assertSucceeds(getDoc(doc(worker,'bobinen/a')));
  const batch=writeBatch(master);batch.set(doc(master,'users/worker'),{username:'Batch name'},{merge:true});batch.set(doc(master,'user_access/worker'),{permissions:levels('view'),updatedAt:serverTimestamp(),updatedBy:MASTER});await assertSucceeds(batch.commit());

  // New vehicle rights are opt-in, even for legacy administrators.
  await env.withSecurityRulesDisabled(async context=>{const db=context.firestore();for(const [path,data]of Object.entries({'fahrzeuge/bus':{name:'Bus',plate:'FR123',km:100,status:'frei'},'fahrzeuge/bus/verlauf/session':{actor:{uid:'worker',name:'Max'},start:serverTimestamp(),end:null},'fahrzeuge/bus/aktionen/request':{action:'start'},'fahrzeug_nutzung/worker':{vehicleId:'bus'},'fahrzeug_favoriten/other/fahrzeuge/bus':{updatedAt:serverTimestamp()}}))await setDoc(doc(db,path),data);});
  await assertFails(getDoc(doc(worker,'fahrzeuge/bus')));await assertFails(getDoc(doc(admin,'fahrzeuge/bus')));await assertFails(getDoc(doc(anon,'fahrzeuge/bus')));
  for(const level of ['view','edit']){
    await setRights({...levels('none'),fahrzeuge:level,fahrzeugeErstellen:'edit'});
    await assertSucceeds(getDocs(collection(worker,'fahrzeuge')));await assertSucceeds(getDoc(doc(worker,'fahrzeuge/bus')));await assertSucceeds(getDocs(collection(worker,'fahrzeuge/bus/verlauf')));
    await assertFails(updateDoc(doc(worker,'fahrzeuge/bus'),{active:{uid:'forged'}}));await assertFails(setDoc(doc(worker,'fahrzeuge/new'),{name:'Forged'}));await assertFails(deleteDoc(doc(worker,'fahrzeuge/bus')));await assertFails(updateDoc(doc(worker,'fahrzeuge/bus/verlauf/session'),{end:serverTimestamp()}));
    await assertSucceeds(setDoc(doc(worker,'fahrzeug_favoriten/worker/fahrzeuge/bus'),{updatedAt:serverTimestamp()}));await assertSucceeds(getDocs(collection(worker,'fahrzeug_favoriten/worker/fahrzeuge')));
    await assertFails(setDoc(doc(worker,'fahrzeug_favoriten/worker/fahrzeuge/unknown'),{updatedAt:serverTimestamp()}));await assertFails(setDoc(doc(worker,'fahrzeug_favoriten/worker/fahrzeuge/bus'),{updatedAt:serverTimestamp(),extra:true}));
    await assertFails(getDoc(doc(worker,'fahrzeug_favoriten/other/fahrzeuge/bus')));await assertFails(setDoc(doc(worker,'fahrzeug_favoriten/other/fahrzeuge/bus'),{updatedAt:serverTimestamp()}));await assertFails(deleteDoc(doc(worker,'fahrzeug_favoriten/other/fahrzeuge/bus')));
    await assertFails(getDoc(doc(worker,'fahrzeug_nutzung/worker')));await assertFails(setDoc(doc(worker,'fahrzeug_nutzung/worker'),{vehicleId:null}));await assertFails(getDoc(doc(worker,'fahrzeuge/bus/aktionen/request')));
    await assertSucceeds(deleteDoc(doc(worker,'fahrzeug_favoriten/worker/fahrzeuge/bus')));
  }
  await assertSucceeds(getDoc(doc(master,'fahrzeuge/bus')));await assertFails(updateDoc(doc(master,'fahrzeuge/bus'),{km:1}));
  await assertFails(setDoc(doc(master,'user_access/worker'),{permissions:{...levels('view'),fahrzeugeErstellen:'view'},updatedAt:serverTimestamp(),updatedBy:MASTER}));
  await assertFails(setDoc(doc(master,'user_access/worker'),{permissions:{...levels('view'),fahrzeuge:'all'},updatedAt:serverTimestamp(),updatedBy:MASTER}));
  await assertFails(setDoc(doc(master,'user_access/worker'),{permissions:{...levels('view'),fahrzeugeUebernehmen:'view'},updatedAt:serverTimestamp(),updatedBy:MASTER}));
  await setRights({...levels('view'),fahrzeuge:'edit',fahrzeugeUebernehmen:'edit'});
  await env.withSecurityRulesDisabled(async context=>{await setDoc(doc(context.firestore(),'account_deletions/worker'),{deletedAt:serverTimestamp(),deletedBy:MASTER});});
  // The same authenticated context represents an already-issued ID token.
  for(const path of ['bobinen/a','users/worker','user_access/worker','logs/a','fahrzeuge/bus','fahrzeuge/bus/verlauf/session'])await assertFails(getDoc(doc(worker,path)));
  await assertFails(setDoc(doc(worker,'users/worker'),{username:'Recreated',email:'max@example.com'},{merge:true}));
  await assertFails(deleteDoc(doc(worker,'account_deletions/worker')));
  await assertFails(deleteDoc(doc(master,'account_deletions/worker')));
  await assertFails(setDoc(doc(master,'users/worker'),{username:'Stale save'},{merge:true}));
  console.log('Firestore authorization scenarios passed.');
 }finally{await env.cleanup();}
})().catch(error=>{console.error(error);process.exitCode=1;});

