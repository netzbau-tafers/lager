'use strict';
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {initializeApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore,FieldValue,Timestamp}=require('firebase-admin/firestore');
const logger=require('firebase-functions/logger');
const {createService}=require('./service.cjs');
initializeApp();
const service=createService({auth:getAuth(),db:getFirestore(),timestamp:()=>FieldValue.serverTimestamp(),ErrorType:HttpsError});
function callable(handler){return onCall({region:'europe-west1',maxInstances:2},async request=>{try{return await handler(request);}catch(error){if(error instanceof HttpsError)throw error;logger.error('Benutzerverwaltung fehlgeschlagen',{code:error.code||'internal'});throw new HttpsError('internal','Aktion fehlgeschlagen. Beim Löschen kann das Konto bereits gesperrt oder gelöscht sein. Bitte erneut versuchen.');}});}
exports.lagerListUsers=callable(service.list);
exports.lagerDeleteUser=callable(service.remove);

exports.lagerCreateUser=callable(service.create);


const {onSchedule}=require('firebase-functions/v2/scheduler');
const {getMessaging}=require('firebase-admin/messaging');
const {createPush}=require('./push.cjs');
const push=createPush({db:getFirestore(),auth:getAuth(),messaging:getMessaging(),FieldValue,ErrorType:HttpsError,logger});
const pushCall=handler=>onCall({region:'europe-west1',maxInstances:2},handler);
exports.lagerRegisterPush=pushCall(push.register);
exports.lagerUnregisterPush=pushCall(push.unregister);
exports.lagerTestPush=pushCall(push.test);
exports.lagerBobinenPushReminder=onSchedule({schedule:'45 16 * * 1-4',timeZone:'Europe/Zurich',region:'europe-west1',maxInstances:1,timeoutSeconds:540,retryCount:0},push.remind);

exports.lagerPasswordResetLink=callable(service.resetLink);
exports.lagerOwnPasswordResetLink=callable(service.ownResetLink);

const schedulerAdmin=require('./scheduler-admin.cjs');
exports.lagerSchedulerStatus=onCall({region:'europe-west1',maxInstances:2},schedulerAdmin.status);
exports.lagerSchedulerSet=onCall({region:'europe-west1',maxInstances:2},schedulerAdmin.set);

// Monatsabschluss am 1. jedes Monats um 03:30 Schweizer Zeit, auch ohne offenen Browser.
const {createMonthlyCableSnapshot}=require('./cable-monthly-snapshot.cjs');
exports.lagerCableMonthlySnapshot=onSchedule({schedule:'30 3 1 * *',timeZone:'Europe/Zurich',region:'europe-west1',maxInstances:1,timeoutSeconds:540,retryCount:1},createMonthlyCableSnapshot({db:getFirestore(),Timestamp,FieldValue,logger}));

// Gecachte Jahreskennzahlen fuer die Startseite. Bei Bedarf, kein Scheduler.
const {createDashboardGet}=require('./dashboard-stats.cjs');
const dashboardGet=createDashboardGet({db:getFirestore(),Timestamp,logger});
exports.lagerDashboardGet=onCall({region:'europe-west1',maxInstances:2,timeoutSeconds:60},async request=>{
  if(!request.auth)throw new HttpsError('unauthenticated','Bitte anmelden.');
  try{return await dashboardGet(request);}
  catch(error){
    logger.error('Dashboard konnte nicht berechnet werden',{message:error.message});
    throw new HttpsError('internal','Jahresstatistik derzeit nicht verfuegbar.');
  }
});

// Änderungen markieren nur den Jahrescache als veraltet. Die teurere Berechnung
// erfolgt beim nächsten Dashboard-Aufruf, nicht bei jedem Schreibvorgang.
const {onDocumentWritten}=require('firebase-functions/v2/firestore');
const dashboardDb=getFirestore();
async function markDashboardChanged(event){
  const before=event.data?.before?.data();
  const after=event.data?.after?.data();
  const affectedYears=new Set();
  const yearOf=value=>{
    const d=value&&typeof value.toDate==='function'?value.toDate():null;
    return d?Number(new Intl.DateTimeFormat('en',{timeZone:'Europe/Zurich',year:'numeric'}).format(d)):null;
  };
  if(event.params.snapshotId){
    for(const row of [before,after]){
      if(Number.isInteger(Number(row?.year)))affectedYears.add(Number(row.year));
    }
  }else if(event.params.logId){
    if(before?.bereich!=='Kabellager'&&after?.bereich!=='Kabellager')return;
    for(const row of [before,after]){const year=yearOf(row?.createdAt);if(year)affectedYears.add(year);}
  }else{
    const year=Number(new Intl.DateTimeFormat('en',{timeZone:'Europe/Zurich',year:'numeric'}).format(new Date()));
    affectedYears.add(year);
    for(const row of [before,after]){const archived=yearOf(row?.archiviertAm);if(archived)affectedYears.add(archived);}
  }
  await Promise.all([...affectedYears].map(year=>dashboardDb.collection('dashboard_stats').doc(String(year)).set({
    invalidatedAt:FieldValue.serverTimestamp()
  },{merge:true})));
}
exports.lagerDashboardSitesChanged=onDocumentWritten({document:'baustellen/{siteId}',region:'europe-west1',maxInstances:2},markDashboardChanged);
exports.lagerDashboardLogsChanged=onDocumentWritten({document:'logs/{logId}',region:'europe-west1',maxInstances:2},markDashboardChanged);
exports.lagerDashboardSnapshotsChanged=onDocumentWritten({document:'kabel_report_snapshots/{snapshotId}',region:'europe-west1',maxInstances:2},markDashboardChanged);
