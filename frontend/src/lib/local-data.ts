import type {Tournament} from '../../../shared/tournament/index.ts';
import type {Match,Team} from '../../../shared/scoring-engine/index.ts';
import type {LocalPlayerLink} from '../../../shared/scoring-engine/analytics.ts';
import {battingHands,playerRoles,type CricketProfile} from '../../../shared/cricket/types.ts';
import {EMPTY_BACKUP,readBackupState,type BackupState} from './backup-state.ts';
import {defaultPreferences,readPreferences,type Preferences} from './preferences.ts';

export type LocalPlayer = {
  id: string;
  name: string;
  role?: typeof playerRoles[number];
  battingHand?: typeof battingHands[number];
  bowlingStyle?: string;
  location?: string;
  teamIds: string[];
  createdAt: string;
  claimedByUserId?: string;
  claimedAt?: string;
};

export type ClaimPreview = {
  playerId: string;
  playerName: string;
  teamIds: string[];
  claimCode: string;
  alreadyClaimed: boolean;
};

export type SharedRef={id:string;teams:[string,string];userId:string};
export type TournamentDraft={
  step:number; name:string; ground:string; format:Tournament['format']; overs:string;
  selected:Team[]; roster:string; quick:string; open:boolean; manual:boolean; deadline:string;
  organizer?:string; description?:string; startDate?:string; endDate?:string; timeZone?:string;
  groundDetails?:string; logoUri?:string; bannerUri?:string; maxTeams?:string; squadSize?:string; regStartDate?:string; waitlist?:boolean;
  maxBowlerOvers?:string; powerplay?:'standard'|'off'; freeHits?:boolean;
  tiePolicy?:'super-over'|'tie-break'|'share'; rainPolicy?:'no-result'|'reschedule';
  eligibility?:string; instructions?:string; replacementRule?:'before-lock'|'approval';
};
export type Data={
  tournamentDraft?:TournamentDraft;
  tournamentDrafts?:Record<string,TournamentDraft>;
  tournamentOwners?:Record<string,string|null>;
  removedSquads?:(Team&{deleted:true})[];
  matches:Match[];
  teams:Team[];
  tournaments:Tournament[];
  name:string;
  localProfile?:CricketProfile;
  localPlayers?:LocalPlayer[];
  sharedMatches:SharedRef[];
  preferences:Preferences;
  playerLinks:LocalPlayerLink[];
  backup:BackupState;
};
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
function readLocalPlayers(raw:unknown):LocalPlayer[]|undefined{
 if(!Array.isArray(raw))return undefined;
 const out:LocalPlayer[]=[];
 const seen=new Set<string>();
 for(const item of raw){
  if(!item||typeof item!=='object')continue;
  const p=item as Partial<LocalPlayer>;
  if(typeof p.id!=='string'||!p.id.trim()||seen.has(p.id))continue;
  if(typeof p.name!=='string'||!p.name.trim())continue;
  seen.add(p.id);
  out.push({
   id:p.id,
   name:p.name.trim().slice(0,100),
   ...(playerRoles.includes(p.role as typeof playerRoles[number])?{role:p.role}:{}),
   ...(battingHands.includes(p.battingHand as typeof battingHands[number])?{battingHand:p.battingHand}:{}),
   ...(typeof p.bowlingStyle==='string'?{bowlingStyle:p.bowlingStyle.slice(0,70)}:{}),
   ...(typeof p.location==='string'?{location:p.location.slice(0,80)}:{}),
   teamIds:Array.isArray(p.teamIds)?p.teamIds.filter((t):t is string=>typeof t==='string'):[],
   createdAt:typeof p.createdAt==='string'?p.createdAt:new Date().toISOString(),
   ...(typeof p.claimedByUserId==='string'?{claimedByUserId:p.claimedByUserId}:{}),
   ...(typeof p.claimedAt==='string'?{claimedAt:p.claimedAt}:{}),
  });
 }
 return out;
}

export function generatePlayerId():string{
 if(typeof globalThis.crypto?.randomUUID==='function'){
  return globalThis.crypto.randomUUID();
 }
 return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{
  const r=Math.floor(Math.random()*16);
  const v=c==='x'?r:(r&0x3)|0x8;
  return v.toString(16);
 });
}

/**
 * Adds a local player with a permanent UUID. Never silently merges players by name.
 * Throws if an exact duplicate exists in the same team unless allowSameName is true.
 */
export function createLocalPlayer(
 existing:readonly LocalPlayer[],
 input:{name:string;teamId?:string;role?:typeof playerRoles[number];battingHand?:typeof battingHands[number];bowlingStyle?:string;location?:string;allowSameName?:boolean}
):{player:LocalPlayer;list:LocalPlayer[]}{
 const clean=input.name.trim().slice(0,100);
 if(!clean)throw new Error('Enter a player name.');
 if(!input.allowSameName){
  const norm=clean.toLocaleLowerCase();
  const clash=existing.find(p=>p.name.trim().toLocaleLowerCase()===norm&&(!input.teamId||p.teamIds.includes(input.teamId)));
  if(clash)throw new Error(`A player named "${clean}" already exists.`);
 }
 const player:LocalPlayer={
  id:generatePlayerId(),
  name:clean,
  ...(input.role?{role:input.role}:{}),
  ...(input.battingHand?{battingHand:input.battingHand}:{}),
  ...(input.bowlingStyle?{bowlingStyle:input.bowlingStyle.slice(0,70)}:{}),
  ...(input.location?{location:input.location.slice(0,80)}:{}),
  teamIds:input.teamId?[input.teamId]:[],
  createdAt:new Date().toISOString()
 };
 return {player,list:[player,...existing]};
}

/** Prevents duplicate claims and requires explicit authenticated user ID. */
export function claimLocalPlayer(
 existing:readonly LocalPlayer[],
 playerId:string,
 userId:string
):{player:LocalPlayer;list:LocalPlayer[]}{
 if(!userId.trim())throw new Error('Sign in required to claim a player profile.');
 const target=existing.find(p=>p.id===playerId);
 if(!target)throw new Error('Local player profile not found.');
 if(target.claimedByUserId&&target.claimedByUserId!==userId){
  throw new Error('This player profile has already been claimed by another account.');
 }
 const claimed:LocalPlayer={
  ...target,
  claimedByUserId:userId,
  claimedAt:target.claimedAt??new Date().toISOString()
 };
 return {player:claimed,list:existing.map(p=>p.id===playerId?claimed:p)};
}

export function normalizeData(saved:Partial<Data>):Data{
 const name=typeof saved.name==='string'?saved.name:'';
 return {
  ...EMPTY,
  ...saved,
  name,
  localProfile:readLocalProfile(saved.localProfile,name),
  localPlayers:readLocalPlayers(saved.localPlayers),
  preferences:readPreferences(saved.preferences),
  playerLinks:Array.isArray(saved.playerLinks)?saved.playerLinks:[],
  tournaments:Array.isArray(saved.tournaments)?saved.tournaments:[],
  backup:readBackupState(saved.backup)
 };
}
export function linkLocalPlayer(links:LocalPlayerLink[],teamId:string,name:string):LocalPlayerLink[]{
 const clean=name.trim();if(!clean)return links;
 const old=links.find(l=>l.teamId===teamId);
 if(old?.names.some(n=>n.toLocaleLowerCase()===clean.toLocaleLowerCase()))return links;
 return [...links.filter(l=>l.teamId!==teamId),{teamId,names:[...(old?.names??[]),clean]}];
}
