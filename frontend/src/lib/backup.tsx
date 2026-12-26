import type {Data} from './local-data';
import {clearRecords} from './clear-records';
import {captureFailure} from './monitoring';
import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {AppState} from 'react-native';
import {api,useCloud} from './cloud';
import {useData} from './data';
import {enableBackup,permitted,pendingCount,recordAt,backupTitle} from './backup-state';
import {resolveBackup,syncBackups,type BackupConflict,type BackupTransport} from './backup-sync';
import type {BackupItem,BackupPage} from '../../../shared/backup/types';

type Status='idle'|'syncing'|'synced'|'pending'|'attention'|'unavailable';
type BackupContext={clearDevice:(review:Data)=>Promise<void>;status:Status;message:string;conflicts:BackupConflict[];syncNow:()=>Promise<void>;enable:()=>Promise<void>;pause:()=>Promise<void>;resolve:(conflict:BackupConflict,choice:'local'|'cloud')=>Promise<void>};
const Context=createContext<BackupContext|null>(null);
function transport(token:string):BackupTransport{
 return {
  list:after=>api<BackupPage>('/backups'+(after?'?after='+encodeURIComponent(after):''),{token}),
  read:key=>api<BackupItem>('/backups/'+encodeURIComponent(key),{token}),
  put:(key,record,expectedVersion)=>api<BackupItem>('/backups/'+encodeURIComponent(key),{method:'PUT',token,body:{record,expectedVersion}})
 };
}
export function BackupProvider({children}:{children:ReactNode}){
 const {session}=useCloud();const {data,ready,getCurrent,commitBackup,commit,actor}=useData();
 const [status,setStatus]=useState<Status>('idle'),[message,setMessage]=useState(''),[conflicts,setConflicts]=useState<BackupConflict[]>([]);
 const current=useRef(session),lock=useRef(false),cursor=useRef<string|null>(null),owner=session?.user.id??null;
 useEffect(()=>{current.current=session;return()=>{current.current=null}},[session]);
 const syncNow=useCallback(async()=>{
  const s=current.current;if(!s||!ready||lock.current||!permitted(getCurrent(),s.user.id))return;
  const user=s.user.id,active=()=>current.current?.user.id===user&&permitted(getCurrent(),user);
  lock.current=true;setStatus('syncing');setMessage('');
  try{
   // Save a sentinel in the same transaction as restored data. If the process
   // exits before finishing the batch, next launch must not replay it unattended.
   const guardedCommit=(fn:Parameters<typeof commitBackup>[0])=>commitBackup(d=>{
    const next=fn(d);
    if(next===d||next.backup.restoring)return next;
    return {...next,backup:{...next.backup,restoring:true}};
   });
   const result=await syncBackups(user,transport(s.access_token),{get:getCurrent,commit:guardedCommit,active},cursor.current);
   if(!active())return;
   await commitBackup(d=>active()&&d.backup.restoring?{...d,backup:{...d.backup,restoring:undefined}}:d);
   if(!active())return;
   cursor.current=result.remaining?result.cursor:null;
   // Retain unresolved conflicts from earlier batches. Remove entries whose versions are now clean.
   setConflicts(prev=>{const map=new Map(prev.filter(c=>getCurrent().backup.markers[c.key]?.dirty).map(c=>[c.key,c]));for(const c of result.conflicts)map.set(c.key,c);return [...map.values()]});
   const pending=pendingCount(getCurrent());
   if(result.errors.length||result.conflicts.length){setStatus('attention');setMessage(result.errors.length?'Could not sync: '+result.errors.slice(0,3).map(key=>{const item=recordAt(getCurrent(),key);return item?backupTitle(item):key}).join(', ')+'. Originals were left unchanged.':'A scorecard or squad was changed on both phones. Review the versions below.')}
   else if(result.remaining||pending){setStatus('pending');setMessage('More records are waiting for the next backup.')}
   else{
    await commitBackup(d=>active()?{...d,backup:{...d.backup,lastSyncedAt:new Date().toISOString()}}:d);
    if(active())setStatus('synced');
   }
  }catch(e){if(active()){if(e instanceof Error&&'status' in e&&Number(e.status)>=500)captureFailure(e,'sync');setStatus('unavailable');setMessage(e instanceof Error&&'status' in e&&e.status===404?'The backup service is not available yet. Update the API.':'Could not connect to backup service. Your local records are safe on this phone.')}}finally{lock.current=false}
 },[ready,getCurrent,commitBackup]);
 useEffect(()=>{
  cursor.current=null;
  const reset=setTimeout(()=>{setConflicts([]);setStatus('idle');setMessage('')},0);
  if(!owner||!ready||!data.backup.enabled||data.backup.ownerId!==owner)return()=>clearTimeout(reset);
  const kick=()=>{if(AppState.currentState==='active'||AppState.currentState===null)void syncNow()};
  const initial=setTimeout(kick,1000),timer=setInterval(kick,45000);
  const sub=AppState.addEventListener('change',state=>{if(state==='active')kick()});
  return()=>{clearTimeout(reset);clearTimeout(initial);clearInterval(timer);sub.remove()};
 },[owner,ready,data.backup.enabled,data.backup.ownerId,syncNow]);
 const enable=useCallback(async()=>{
  const s=current.current;if(!s)throw new Error('Sign in to connect your backup.');
  await commitBackup(d=>enableBackup(d,s.user.id));
 },[commitBackup]);
 const pause=useCallback(async()=>{await commitBackup(d=>({...d,backup:{...d.backup,enabled:false}}));setStatus('idle');setMessage('')},[commitBackup]);
 const clearDevice=useCallback(async(review:Data)=>{
  if(lock.current)throw new Error('Wait for backup to finish.');
  lock.current=true;
  try{
   await commit(d=>{
    if(d!==review)throw new Error('Your records changed. Review the latest counts and try again.');
    return clearRecords(d,actor);
   });
   cursor.current=null;
   setStatus('idle');setConflicts([]);setMessage('');
  }finally{lock.current=false}
 },[actor,commit]);
 const resolve=useCallback(async(conflict:BackupConflict,choice:'local'|'cloud')=>{
  const s=current.current;if(!s||lock.current)throw new Error('Wait for backup to finish.');
  const user=s.user.id,active=()=>current.current?.user.id===user&&permitted(getCurrent(),user);
  lock.current=true;setStatus('syncing');
  try{await resolveBackup(user,conflict,choice,transport(s.access_token),{get:getCurrent,commit:commitBackup,active});if(active()){setConflicts(c=>c.filter(x=>x.key!==conflict.key));setStatus('pending');setMessage('Version saved. Sync again to check remaining records.')}}catch(e){if(active())setStatus('attention');throw e}finally{lock.current=false}
 },[commitBackup,getCurrent]);
 return <Context.Provider value={{status,message,conflicts,syncNow,enable,pause,resolve,clearDevice}}>{children}</Context.Provider>
}
export function useBackup(){const c=useContext(Context);if(!c)throw new Error('BackupProvider missing');return c}
