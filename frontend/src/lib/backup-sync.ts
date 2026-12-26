import {canSyncTournamentRecord} from './tournament-access.ts';
import {validBackupKey,sameBackup,type BackupHead,type BackupItem,type BackupPage,type BackupRecord} from '../../../shared/backup/types.ts';
import {acknowledge,importRemote,permitted,recordAt,records,sameReference,type Marker} from './backup-state.ts';
import {checkedItem,InvalidRestore} from './recovery.ts';
import type {Data} from './local-data.ts';

export type BackupTransport={list(after?:string):Promise<BackupPage>;read(key:string):Promise<BackupItem>;put(key:string,record:BackupRecord,version:number):Promise<BackupItem>};
export type BackupConflict={key:string;cloud:BackupItem;local:BackupRecord};
export type SyncReport={conflicts:BackupConflict[];errors:string[];remaining:boolean;transferred:number;cursor:string|null};
export type SyncAccess={get:()=>Data;commit:(fn:(d:Data)=>Data)=>Promise<void>;active:()=>boolean};
const transferLimit=30;
export async function syncBackups(owner:string,transport:BackupTransport,access:SyncAccess,startAfter:string|null=null):Promise<SyncReport>{
 const report:SyncReport={conflicts:[],errors:[],remaining:false,transferred:0,cursor:null};
 const canRun=()=>access.active()&&permitted(access.get(),owner);
 const apply=async(fn:(d:Data)=>Data)=>{if(canRun())await access.commit(d=>canRun()?fn(d):d)};
 if(!canRun())return report;
 const heads=new Map<string,BackupHead>();
 const visited=new Set<string>();
 let cursor:string|undefined;
 do{
  const page=await transport.list(cursor);
  if(!canRun())return report;
  if(!Array.isArray(page.items)||page.items.length>50)throw new Error('Invalid backup page');
  for(const head of page.items){
   if(!head||typeof head.key!=='string'||!validBackupKey(head.key)||heads.has(head.key)||
      !Number.isSafeInteger(head.version)||head.version<1)throw new Error('Invalid backup manifest');
   heads.set(head.key,head);
  }
  if(page.next!==null){
   if(!page.next||visited.has(page.next)||page.next!==page.items.at(-1)?.key)throw new Error('Invalid backup cursor');
   visited.add(page.next);
  }
  cursor=page.next??undefined;
  if(heads.size>2000)throw new Error('Unexpected backup size');
 }while(cursor);
 const allKeys=[...new Set([...heads.keys(),...records(access.get()).keys()])].sort();
 const offset=startAfter?allKeys.findIndex(k=>k>startAfter):-1;
 const keys=offset>=0?[...allKeys.slice(offset),...allKeys.slice(0,offset)]:allKeys;
 for(const key of keys){
  if(!canRun())return report;
  const snapshot=access.get(),local=recordAt(snapshot,key),marker=snapshot.backup.markers[key],head=heads.get(key);
  if(!canSyncTournamentRecord(snapshot,key,owner))continue;
  if(local&&marker&&!marker.dirty&&head?.version===marker.version)continue;
  if(!local&&!head)continue;
  if(report.transferred>=transferLimit){report.remaining=true;break}
  report.transferred++;report.cursor=key;
  try{
   // Reading first when revisions differ protects divergent edits and accounts for lost responses.
   if(head&&(!local||head.version!==(marker?.version??0)||!marker)){
    const remote=checkedItem(key,await transport.read(key));
    if(!canRun())return report;
    // A restored server snapshot or lagging replica must not roll back local scores.
    if(remote.version<head.version||remote.version<(marker?.version??0))throw new InvalidRestore();
    const latest=access.get(),observed=recordAt(latest,key),base=latest.backup.markers[key];
    if(observed&&sameBackup(observed,remote.record)){
     await apply(d=>acknowledge(d,owner,remote,observed));
    }else if(observed&&(base?.dirty||!base||!sameReference(observed,local))){
     report.conflicts.push({key,cloud:remote,local:observed});
    }else await apply(d=>importRemote(d,owner,remote,observed,base));
   }else if(local){
    const saved=checkedItem(key,await transport.put(key,local,marker?.version??0));
    if(saved.version<=(marker?.version??0)||!sameBackup(saved.record,local))throw new InvalidRestore();
    await apply(d=>acknowledge(d,owner,saved,local));
   }
  }catch(e){
   if(e instanceof InvalidRestore){report.errors.push(key);continue}
   const status=typeof e==='object'&&e!==null&&'status' in e?Number(e.status):0;
   // Another device changed this record after the manifest was read.
   if(status===409&&canRun()){
    try{const remote=checkedItem(key,await transport.read(key)),current=recordAt(access.get(),key);
     if(!canRun())return report;
     if(remote.version<(marker?.version??0))throw new InvalidRestore();
     if(current&&sameBackup(current,remote.record))await apply(d=>acknowledge(d,owner,remote,current));
     else if(current)report.conflicts.push({key,cloud:remote,local:current});
    }catch{report.errors.push(key)}
   }else{
    if(!status||status===401||status>=500||status===429)throw e;
    report.errors.push(key);
   }
  }
 }
 return report;
}
export async function resolveBackup(owner:string,conflict:BackupConflict,choice:'local'|'cloud',transport:BackupTransport,access:SyncAccess){
 const data=access.get(),record=recordAt(data,conflict.key),marker:Marker|undefined=data.backup.markers[conflict.key];
 if(!access.active()||!permitted(data,owner)||!canSyncTournamentRecord(data,conflict.key,owner)||!record||!sameReference(record,conflict.local))throw new Error('Record changed. Sync again before choosing a version.');
 const remote=checkedItem(conflict.key,await transport.read(conflict.key));
 if(remote.version!==conflict.cloud.version||remote.version<(marker?.version??0)||!sameBackup(remote.record,conflict.cloud.record))throw new Error('Cloud record changed. Sync again to review it.');
 if(!access.active())return;
 if(choice==='cloud')await access.commit(d=>{
  if(!access.active())return d;
  if(!sameReference(recordAt(d,conflict.key),record))throw new Error('Local record changed. Sync again.');
  return importRemote(d,owner,remote,record,marker,true)
 });
 else{
  if(!sameReference(recordAt(access.get(),conflict.key),record))throw new Error('Local record changed. Sync again.');
  const saved=checkedItem(conflict.key,await transport.put(conflict.key,record,remote.version));
  if(saved.version<=remote.version||!sameBackup(saved.record,record))throw new InvalidRestore();
  if(access.active())await access.commit(d=>access.active()?acknowledge(d,owner,saved,record):d);
 }
}
