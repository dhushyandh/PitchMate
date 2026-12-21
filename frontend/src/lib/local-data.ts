import type {Tournament} from '../../../shared/tournament/index.ts';
import type {Match,Team} from '../../../shared/scoring-engine/index.ts';
import type {LocalPlayerLink} from '../../../shared/scoring-engine/analytics.ts';
import {battingHands,playerRoles,type CricketProfile} from '../../../shared/cricket/types.ts';
import {EMPTY_BACKUP,readBackupState,type BackupState} from './backup-state.ts';
import {defaultPreferences,readPreferences,type Preferences} from './preferences.ts';
export type SharedRef={id:string;teams:[string,string];userId:string};
export type Data={removedSquads?:(Team&{deleted:true})[];matches:Match[];teams:Team[];tournaments:Tournament[];name:string;localProfile?:CricketProfile;sharedMatches:SharedRef[];preferences:Preferences;playerLinks:LocalPlayerLink[];backup:BackupState};
export const EMPTY:Data={matches:[],teams:[],tournaments:[],name:'',sharedMatches:[],preferences:defaultPreferences,playerLinks:[],backup:EMPTY_BACKUP};
function readLocalProfile(raw:unknown,fallbackName:string):CricketProfile|undefined{
 if(!raw||typeof raw!=='object')return undefined;
 const p=raw as Partial<CricketProfile>;
 const displayName=typeof p.displayName==='string'?p.displayName.slice(0,70):fallbackName.slice(0,70);
 const role=playerRoles.includes(p.role as typeof playerRoles[number])?p.role as typeof playerRoles[number]:'All-rounder';
 const battingHand=battingHands.includes(p.battingHand as typeof battingHands[number])?p.battingHand as typeof battingHands[number]:'Not set';
 const bowlingStyle=typeof p.bowlingStyle==='string'?p.bowlingStyle.slice(0,70):'';
 const location=typeof p.location==='string'?p.location.slice(0,80):'';
 return {displayName,role,battingHand,bowlingStyle,location};
}
export function normalizeData(saved:Partial<Data>):Data{
 const name=typeof saved.name==='string'?saved.name:'';
 return {...EMPTY,...saved,name,localProfile:readLocalProfile(saved.localProfile,name),preferences:readPreferences(saved.preferences),playerLinks:Array.isArray(saved.playerLinks)?saved.playerLinks:[],tournaments:Array.isArray(saved.tournaments)?saved.tournaments:[],backup:readBackupState(saved.backup)};
}
export function linkLocalPlayer(links:LocalPlayerLink[],teamId:string,name:string):LocalPlayerLink[]{
 const clean=name.trim();if(!clean)return links;
 const old=links.find(l=>l.teamId===teamId);
 if(old?.names.some(n=>n.toLocaleLowerCase()===clean.toLocaleLowerCase()))return links;
 return [...links.filter(l=>l.teamId!==teamId),{teamId,names:[...(old?.names??[]),clean]}];
}
