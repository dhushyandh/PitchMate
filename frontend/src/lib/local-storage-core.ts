import type {Tournament} from '../../../shared/tournament/index.ts';
import type {Event,MatchConfig,Team} from '../../../shared/scoring-engine/index.ts';
import {EMPTY,normalizeData,type Data} from './local-data.ts';
type Bind=string|number|null;
export interface LocalSQL{
 execAsync(sql:string):Promise<void>;
 runAsync(sql:string,...bind:Bind[]):Promise<unknown>;
 getAllAsync<T>(sql:string,...bind:Bind[]):Promise<T[]>;
 getFirstAsync<T>(sql:string,...bind:Bind[]):Promise<T|null>;
}
export const schema=`
 CREATE TABLE IF NOT EXISTS app_data (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS pm_meta (id INTEGER PRIMARY KEY CHECK(id=1),body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS pm_teams (id TEXT PRIMARY KEY, position INTEGER NOT NULL, body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS pm_tournaments (id TEXT PRIMARY KEY, position INTEGER NOT NULL, body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS pm_matches (id TEXT PRIMARY KEY, position INTEGER NOT NULL, config TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS pm_events (match_id TEXT NOT NULL, seq INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY(match_id,seq));
`;
export async function readRows(db:LocalSQL):Promise<Data|null>{
 const meta=await db.getFirstAsync<{body:string}>('SELECT body FROM pm_meta WHERE id=1');if(!meta)return null;
 const teams=await db.getAllAsync<{body:string}>('SELECT body FROM pm_teams ORDER BY position');
 const tournaments=await db.getAllAsync<{body:string}>('SELECT body FROM pm_tournaments ORDER BY position');
 const matches=await db.getAllAsync<{id:string;config:string}>('SELECT id,config FROM pm_matches ORDER BY position');
 const events=await db.getAllAsync<{match_id:string;body:string}>('SELECT match_id,body FROM pm_events ORDER BY match_id,seq');
 const grouped=new Map<string,Event[]>(),unreadable=new Set<string>();
 for(const e of events){const list=grouped.get(e.match_id)??[];try{list.push(JSON.parse(e.body))}catch{unreadable.add(e.match_id)}grouped.set(e.match_id,list)}
 return normalizeData({...JSON.parse(meta.body),teams:teams.map(x=>JSON.parse(x.body) as Team),tournaments:tournaments.map(x=>JSON.parse(x.body) as Tournament),matches:matches.map(x=>{
  try{
   const config=JSON.parse(x.config) as MatchConfig;
   if(!unreadable.has(x.id)&&config.id===x.id)return {config,events:grouped.get(x.id)??[]};
  }catch{ /* keep the original row in SQLite */ }
  // The provider hides this placeholder and protects its ID against writes.
  return {config:{id:x.id} as MatchConfig,events:[]};
 })});
}
export async function writeRows(db:LocalSQL,next:Data,previous:Data|null){
 const prior=previous??EMPTY;
 if(!previous||next.localProfile!==prior.localProfile||next.localPlayers!==prior.localPlayers||next.tournamentOwners!==prior.tournamentOwners||next.tournamentDrafts!==prior.tournamentDrafts||next.tournamentDraft!==prior.tournamentDraft||next.removedSquads!==prior.removedSquads||next.name!==prior.name||next.preferences!==prior.preferences||next.sharedMatches!==prior.sharedMatches||next.playerLinks!==prior.playerLinks||next.backup!==prior.backup){
  const meta={localProfile:next.localProfile,localPlayers:next.localPlayers,tournamentOwners:next.tournamentOwners,tournamentDrafts:next.tournamentDrafts,tournamentDraft:next.tournamentDraft,removedSquads:next.removedSquads,name:next.name,preferences:next.preferences,sharedMatches:next.sharedMatches,playerLinks:next.playerLinks,backup:next.backup};
  await db.runAsync('INSERT INTO pm_meta(id,body) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body',JSON.stringify(meta));
 }
 if(!previous||next.teams!==prior.teams){
  const olds=new Map(prior.teams.map((t,n)=>[t.id,{t,n}]));
  const ids=new Set(next.teams.map(t=>t.id));
  for(const old of prior.teams)if(!ids.has(old.id))await db.runAsync('DELETE FROM pm_teams WHERE id=?',old.id);
  for(const [n,t] of next.teams.entries()){const old=olds.get(t.id);if(old?.t===t&&old.n===n)continue;
   await db.runAsync('INSERT INTO pm_teams(id,position,body) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET position=excluded.position,body=excluded.body',t.id,n,JSON.stringify(t));
  }
 }
 if(!previous||next.tournaments!==prior.tournaments){
  const olds=new Map(prior.tournaments.map((t,n)=>[t.id,{t,n}]));
  const ids=new Set(next.tournaments.map(t=>t.id));
  for(const old of prior.tournaments)if(!ids.has(old.id))await db.runAsync('DELETE FROM pm_tournaments WHERE id=?',old.id);
  for(const [n,t] of next.tournaments.entries()){const old=olds.get(t.id);if(old?.t===t&&old.n===n)continue;
   await db.runAsync('INSERT INTO pm_tournaments(id,position,body) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET position=excluded.position,body=excluded.body',t.id,n,JSON.stringify(t));
  }
 }
 if(previous&&next.matches===prior.matches)return;
 const olds=new Map(prior.matches.map((m,n)=>[m.config.id,{m,n}]));
 const ids=new Set(next.matches.map(m=>m.config.id));
 for(const old of prior.matches)if(!ids.has(old.config.id)){
  await db.runAsync('DELETE FROM pm_events WHERE match_id=?',old.config.id);
  await db.runAsync('DELETE FROM pm_matches WHERE id=?',old.config.id);
 }
 for(const [n,m] of next.matches.entries()){
  const old=olds.get(m.config.id);if(old?.m===m&&old.n===n)continue;
  if(!m.config.teams&&old?.m===m)continue;
  if(!old||old.n!==n||old.m.config!==m.config)await db.runAsync('INSERT INTO pm_matches(id,position,config) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET position=excluded.position,config=excluded.config',m.config.id,n,JSON.stringify(m.config));
  const prev=old?.m.events??[];
  if(prev===m.events)continue;
  // Immutable event arrays share their original prefix during append and undo.
  let prefix=0;while(prefix<prev.length&&prefix<m.events.length&&prev[prefix]===m.events[prefix])prefix++;
  if(prefix<prev.length)await db.runAsync('DELETE FROM pm_events WHERE match_id=? AND seq>=?',m.config.id,prefix);
  for(let j=prefix;j<m.events.length;j++)await db.runAsync('INSERT INTO pm_events(match_id,seq,body) VALUES(?,?,?)',m.config.id,j,JSON.stringify(m.events[j]));
 }
}
export async function migrateRows(db:LocalSQL):Promise<Data>{
 const ready=await readRows(db);if(ready)return ready;
 const legacy=await db.getFirstAsync<{body:string}>('SELECT body FROM app_data WHERE id=1');
 const data=normalizeData(legacy?JSON.parse(legacy.body):{});
 // The caller wraps this in a transaction. Keep the legacy row as a recovery
 // snapshot; don't delete it or rewrite it with the new format.
 await writeRows(db,data,null);
 return data;
}
