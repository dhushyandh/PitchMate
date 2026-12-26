import {canSyncTournamentRecord} from './tournament-access.ts';
import type {Data} from './local-data.ts';
import {backupKey,validBackupKey,sameBackup,type BackupItem,type BackupRecord} from '../../../shared/backup/types.ts';
export type Marker={version:number;dirty:boolean};
export type BackupState={restoring?:true;ownerId:string|null;enabled:boolean;markers:Record<string,Marker>;lastSyncedAt:string|null};
export const EMPTY_BACKUP:BackupState={ownerId:null,enabled:false,markers:{},lastSyncedAt:null};
export function readBackupState(value:unknown):BackupState{
 if(!value||typeof value!=='object')return EMPTY_BACKUP;
 const d=value as Partial<BackupState>;
 if(typeof d.ownerId!=='string'||!d.ownerId)return EMPTY_BACKUP;
 const markers:Record<string,Marker>={};
 if(d.markers&&typeof d.markers==='object')for(const [key,m] of Object.entries(d.markers)){
  if(validBackupKey(key)&&m&&Number.isInteger(m.version)&&m.version>=0&&typeof m.dirty==='boolean')markers[key]=m;
 }
 return {...(d.restoring===true?{restoring:true as const}:{}),ownerId:d.ownerId,enabled:d.enabled===true,markers,lastSyncedAt:typeof d.lastSyncedAt==='string'?d.lastSyncedAt:null};
}
export function records(data:Data):Map<string,BackupRecord>{
 const out=new Map<string,BackupRecord>();
 const put=(record:BackupRecord)=>out.set(backupKey(record),record);
 for(const match of data.matches)put({kind:'match',match});
 for(const team of data.removedSquads??[])put({kind:'team',team});
 for(const team of data.teams)put({kind:'team',team});
 for(const tournament of data.tournaments)put({kind:'tournament',tournament});
 for(const link of data.playerLinks)put({kind:'identity',link});
 if(data.name.trim()||data.backup.markers['profile:local'])put({kind:'profile',name:data.name});
 return out;
}
const indexCache=new WeakMap<readonly unknown[],Map<string,unknown>>();
function findById<T>(list:T[],id:string,getId:(item:T)=>string):T|undefined{
 let map=indexCache.get(list);if(!map){map=new Map(list.map(item=>[getId(item),item]));indexCache.set(list,map)}
 return map.get(id) as T|undefined;
}
export function recordAt(data:Data,key:string):BackupRecord|undefined{
 if(key==='profile:local')return data.name.trim()||data.backup.markers[key]?{kind:'profile',name:data.name}:undefined;
 const idx=key.indexOf(':'),kind=key.slice(0,idx),id=key.slice(idx+1);
 if(kind==='match'){const match=findById(data.matches,id,m=>m.config.id);return match?{kind,match}:undefined}
 if(kind==='team'){const team=findById(data.teams,id,t=>t.id)??findById(data.removedSquads??[],id,t=>t.id);return team?{kind,team}:undefined}
 if(kind==='tournament'){const tournament=findById(data.tournaments,id,t=>t.id);return tournament?{kind,tournament}:undefined}
 if(kind==='identity'){const link=findById(data.playerLinks,id,l=>l.teamId);return link?{kind,link}:undefined}
}
const value=(r:BackupRecord|undefined)=>r?.kind==='match'?r.match:r?.kind==='team'?r.team:r?.kind==='identity'?r.link:r?.kind==='tournament'?r.tournament:r?.name;
export const sameReference=(a:BackupRecord|undefined,b:BackupRecord|undefined)=>value(a)===value(b);
export function enableBackup(data:Data,ownerId:string):Data{
 if(data.backup.ownerId&&data.backup.ownerId!==ownerId)throw new Error('These records are connected to another account.');
 const markers={...data.backup.markers};
 for(const key of records(data).keys())if(!markers[key])markers[key]={version:0,dirty:true};
 return {...data,backup:{...data.backup,ownerId,enabled:true,restoring:undefined,markers}};
}
export function markLocalChanges(prior:Data,next:Data):Data{
 if(!next.backup.ownerId||next.backup.ownerId!==prior.backup.ownerId||
  (prior.matches===next.matches&&prior.teams===next.teams&&prior.tournaments===next.tournaments&&prior.playerLinks===next.playerLinks&&prior.name===next.name))return next;
 const changed:string[]=[];
 const compare=<T,>(kind:string,before:T[],after:T[],key:(item:T)=>string)=>{
  if(before===after)return;const old=new Map(before.map(item=>[key(item),item]));
  for(const item of after)if(old.get(key(item))!==item)changed.push(kind+':'+key(item));
 };
 compare('match',prior.matches,next.matches,m=>m.config.id);
 compare('team',prior.removedSquads??[],next.removedSquads??[],t=>t.id);
 compare('team',prior.teams,next.teams,t=>t.id);
 compare('tournament',prior.tournaments,next.tournaments,t=>t.id);
 compare('identity',prior.playerLinks,next.playerLinks,l=>l.teamId);
 if(prior.name!==next.name)changed.push('profile:local');
 let markers=next.backup.markers;
 for(const key of changed){if(markers[key]?.dirty)continue;if(markers===next.backup.markers)markers={...markers};markers[key]={version:markers[key]?.version??0,dirty:true}}
 return markers===next.backup.markers?next:{...next,backup:{...next.backup,markers}};
}
function setMarker(data:Data,key:string,version:number,dirty:boolean):Data{
 const old=data.backup.markers[key];if(old?.version===version&&old.dirty===dirty)return data;
 return {...data,backup:{...data.backup,markers:{...data.backup.markers,[key]:{version,dirty}}}};
}
export function permitted(data:Data,owner:string){return data.backup.enabled&&data.backup.ownerId===owner}
// A delivery may have been saved while an upload was in flight. Advance its base revision
// but leave it dirty; never replace the latest local event array with the uploaded snapshot.
export function acknowledge(data:Data,owner:string,item:BackupItem,sent:BackupRecord):Data{
 if(!permitted(data,owner)||!canSyncTournamentRecord(data,item.key,owner))return data;
 const current=recordAt(data,item.key);if(!current)return data;
 const unchanged=(sameReference(current,sent)&&sameBackup(sent,item.record))||sameBackup(current,item.record);
 return setMarker(data,item.key,item.version,!unchanged);
}
export function importRemote(data:Data,owner:string,item:BackupItem,observed:BackupRecord|undefined,expected:Marker|undefined,force=false):Data{
 if(!permitted(data,owner)||!canSyncTournamentRecord(data,item.key,owner))return data;
 const current=recordAt(data,item.key),marker=data.backup.markers[item.key];
 if(!sameReference(current,observed)||marker?.version!==expected?.version||marker?.dirty!==expected?.dirty)return data;
 if(current&&sameBackup(current,item.record))return setMarker(data,item.key,item.version,false);
 if(current&&marker?.dirty&&!force)return data;
 let next=data;const r=item.record;
 if(r.kind==='match')next={...data,matches:[r.match,...data.matches.filter(m=>m.config.id!==r.match.config.id)].sort((a,b)=>b.config.createdAt.localeCompare(a.config.createdAt))};
 if(r.kind==='team'){
  const teams=data.teams.filter(t=>t.id!==r.team.id),removed=(data.removedSquads??[]).filter(t=>t.id!==r.team.id);
  next={...data,teams:r.team.deleted?teams:[r.team,...teams],removedSquads:r.team.deleted?[...removed,{...r.team,deleted:true}]:removed};
 }
 if(r.kind==='tournament')next={...data,tournamentOwners:{...data.tournamentOwners,[r.tournament.id]:owner},tournaments:[r.tournament,...data.tournaments.filter(t=>t.id!==r.tournament.id)]};
 if(r.kind==='identity')next={...data,playerLinks:[r.link,...data.playerLinks.filter(l=>l.teamId!==r.link.teamId)]};
 if(r.kind==='profile')next={...data,name:r.name};
 return setMarker(next,item.key,item.version,false);
}
export const backupTitle=(r:BackupRecord)=>r.kind==='match'?r.match.config.teams.map(t=>t.name).join(' vs '):r.kind==='team'?r.team.name:r.kind==='identity'?'Squad identity: '+r.link.names.join(', '):r.kind==='tournament'?r.tournament.name:'Local profile name';
export function pendingCount(data:Data){return Object.entries(data.backup.markers).filter(([k,m])=>m.dirty&&(!data.backup.ownerId||canSyncTournamentRecord(data,k,data.backup.ownerId))&&recordAt(data,k)).length}
