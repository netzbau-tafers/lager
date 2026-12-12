'use strict';
// Explicit, non-destructive migration. Run using ADC, never from a website.
const {initializeApp,applicationDefault}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const {isDeepStrictEqual}=require('node:util');
const args=process.argv.slice(2);
const projectArg=args.find(x=>x.startsWith('--project='));
const projectId=projectArg?.split('=')[1];
if(!projectId||args.some(x=>!['--apply','--verify','--reviewed-free-text',projectArg].includes(x))||(args.includes('--apply')&&args.includes('--verify')))throw Error('Usage: node migrate-ausholzen.cjs --project=PROJECT [--apply | --verify] [--reviewed-free-text]');
const apply=args.includes('--apply'),verify=args.includes('--verify');
initializeApp({projectId,...(process.env.FIRESTORE_EMULATOR_HOST?{}:{credential:applicationDefault()})});
const db=getFirestore(),old=db.collection('ausholzen_leitungen'),pub=db.collection('ausholzen_leitungen_v2'),priv=db.collection('ausholzen_originale');
const fields=['gemeindeId','abschnitt','lat','lng','bemerkung','status','startedBy','startedName','startedAt','finishedBy','finishedName','finishedAt','createdAt','updatedAt','groupName'];
const known=new Set([...fields,'nummer','stationsnummer','groupId','verschobenVon']);
const stationKey=d=>JSON.stringify([d.gemeindeId,String(d.stationsnummer??'').trim()]);
async function main(){
 const [source,publicSnap,privateSnap]=await Promise.all([old.get(),pub.get(),priv.get()]);
 const target=new Map(publicSnap.docs.map(x=>[x.id,x.data()])),mapping=new Map(),stations=new Map(),groups=new Map(),sourceMap=new Map(source.docs.map(x=>[x.id,x.data()]));
 for(const row of privateSnap.docs){
  const p=row.data(),d=sourceMap.get(p.legacyId),v=target.get(row.id);
  if(!d||!v||mapping.has(p.legacyId))throw Error('Ziel enthält fremde oder unvollständige Datensätze; Abbruch.');
  if(p.originalNummer!==d.nummer||p.originalStation!==String(d.stationsnummer??'').trim())throw Error('Originaldaten stimmen nicht überein.');
  mapping.set(p.legacyId,row.id);
  const key=stationKey(d);
  if(stations.has(key)&&stations.get(key)!==v.stationKey)throw Error('Stationszuordnung inkonsistent.');
  stations.set(key,v.stationKey);
  if(d.groupId){if(groups.has(d.groupId)&&groups.get(d.groupId)!==v.groupId)throw Error('Gruppenzuordnung inkonsistent.');groups.set(d.groupId,v.groupId);}
 }
 if(target.size!==mapping.size)throw Error('Ziel enthält Datensätze ohne geschützte Zuordnung.');
 let flagged=0;
 const confidential=[...new Set(source.docs.flatMap(x=>[x.data().nummer,String(x.data().stationsnummer??'').trim()]).filter(x=>typeof x==='string'&&x.length>=3))].map(x=>x.toLowerCase());
 const plan=[];
 for(const row of source.docs){
  const d=row.data();
  if(Object.keys(d).some(k=>!known.has(k)))throw Error('Unbekanntes Datenfeld; Migration abgebrochen, damit nichts verloren geht.');
  if(!/^LR(BT|MT)-[0-9][A-Z0-9 /-]{0,35}$/.test(d.nummer)||typeof d.gemeindeId!=='string'||!['offen','inArbeit','erledigt'].includes(d.status))throw Error('Ungültige Quelldaten; keine Änderung.');
  if((d.lat==null)!==(d.lng==null)||d.lat!=null&&(!Number.isFinite(d.lat)||!Number.isFinite(d.lng)||Math.abs(d.lat)>90||Math.abs(d.lng)>180))throw Error('Ungültiges GPS-Paar; keine Änderung.');
  if(['abschnitt','bemerkung','groupName'].some(k=>confidential.some(n=>String(d[k]??'').toLowerCase().includes(n))))flagged++;
  const key=stationKey(d);
  if(!stations.has(key))stations.set(key,pub.doc().id);
  if(d.groupId&&!groups.has(d.groupId))groups.set(d.groupId,pub.doc().id);
  const id=mapping.get(row.id)||pub.doc().id;
  const data=Object.fromEntries(fields.filter(k=>Object.hasOwn(d,k)).map(k=>[k,d[k]]));
  Object.assign(data,{lat:d.lat??null,lng:d.lng??null,abschnitt:d.abschnitt??'',bemerkung:d.bemerkung??'',nummer:'',stationsnummer:'',stationKey:stations.get(key),leitungstyp:d.nummer.slice(0,4)});
  if(d.groupId)data.groupId=groups.get(d.groupId);
  const original={originalNummer:d.nummer,originalStation:String(d.stationsnummer??'').trim(),legacyId:row.id};
  if(mapping.has(row.id)){
   if(!isDeepStrictEqual(target.get(id),data))throw Error('Vorhandene Zieldaten weichen von der Quelle ab; keine Überschreibung.');
  }else plan.push({id,data,original});
 }
 console.log(JSON.stringify({source:source.size,alreadyCopied:mapping.size,toCopy:plan.length,freeTextReview:flagged,gpsPairs:source.docs.filter(x=>x.data().lat!=null).length,mode:apply?'apply':verify?'verify':'dry-run'}));
 if(verify){if(plan.length)throw Error('Migration nicht vollständig.');console.log('Verifiziert: alle operativen Felder einschliesslich GPS und Status stimmen überein.');return;}
 if(!apply)return;
 if(flagged&&!args.includes('--reviewed-free-text'))throw Error('Freitextprüfung erforderlich. Keine Schreiboperation ausgeführt.');
 for(let i=0;i<plan.length;i+=100){
  const batch=db.batch();
  for(const {id,data,original} of plan.slice(i,i+100)){batch.create(pub.doc(id),data);batch.create(priv.doc(id),original);}
  await batch.commit();
 }
 console.log('Kopiert. Quelle nicht verändert. Vor Freigabe --verify ausführen.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
