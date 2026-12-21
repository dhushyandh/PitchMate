import type {Tournament} from '../tournament/index.ts';
import type {Match,Team} from '../scoring-engine/index.ts';
import type {LocalPlayerLink} from '../scoring-engine/analytics.ts';

export type BackupRecord =
 | {kind:'match';match:Match}
 | {kind:'team';team:Team&{deleted?:true}}
 | {kind:'tournament';tournament:Tournament}
 | {kind:'identity';link:LocalPlayerLink}
 | {kind:'profile';name:string};
export type BackupHead={key:string;version:number;updatedAt:string};
export type BackupItem=BackupHead & {record:BackupRecord};
export type BackupPage={items:BackupHead[];next:string|null};
export const backupKey=(r:BackupRecord):string=>r.kind==='match'?'match:'+r.match.config.id:r.kind==='team'?'team:'+r.team.id:r.kind==='identity'?'identity:'+r.link.teamId:r.kind==='tournament'?'tournament:'+r.tournament.id:'profile:local';
export const validBackupKey=(v:string)=>/^(match|team|identity|tournament):[A-Za-z0-9_:.~-]{1,100}$/.test(v)||v==='profile:local';
// JSON object key order varies between JavaScript and Postgres jsonb.
export function canonicalJson(value:unknown):string {
 if(value===null||typeof value!=='object')return JSON.stringify(value)??'null';
 if(Array.isArray(value))return '['+value.map(canonicalJson).join(',')+']';
 const obj=value as Record<string,unknown>;
 return '{'+Object.keys(obj).filter(k=>obj[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonicalJson(obj[k])).join(',')+'}';
}
export const sameBackup=(a:BackupRecord,b:BackupRecord)=>canonicalJson(a)===canonicalJson(b);
