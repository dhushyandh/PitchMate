import type {Tournament} from '../../../shared/tournament/index.ts';
import type {Match,Team} from '../../../shared/scoring-engine/index.ts';
import type {LocalPlayerLink} from '../../../shared/scoring-engine/analytics.ts';
import {EMPTY_BACKUP,readBackupState,type BackupState} from './backup-state.ts';
import {defaultPreferences,readPreferences,type Preferences} from './preferences.ts';
export type SharedRef={id:string;teams:[string,string];userId:string};
export type Data={removedSquads?:(Team&{deleted:true})[];matches:Match[];teams:Team[];tournaments:Tournament[];name:string;sharedMatches:SharedRef[];preferences:Preferences;playerLinks:LocalPlayerLink[];backup:BackupState};
export const EMPTY:Data={matches:[],teams:[],tournaments:[],name:'',sharedMatches:[],preferences:defaultPreferences,playerLinks:[],backup:EMPTY_BACKUP};
export function normalizeData(saved:Partial<Data>):Data{return {...EMPTY,...saved,preferences:readPreferences(saved.preferences),playerLinks:Array.isArray(saved.playerLinks)?saved.playerLinks:[],tournaments:Array.isArray(saved.tournaments)?saved.tournaments:[],backup:readBackupState(saved.backup)}}
export function linkLocalPlayer(links:LocalPlayerLink[],teamId:string,name:string):LocalPlayerLink[]{
 const clean=name.trim();if(!clean)return links;
 const old=links.find(l=>l.teamId===teamId);
 if(old?.names.some(n=>n.toLocaleLowerCase()===clean.toLocaleLowerCase()))return links;
 return [...links.filter(l=>l.teamId!==teamId),{teamId,names:[...(old?.names??[]),clean]}];
}
