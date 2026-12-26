import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {schema,migrateRows,readRows,writeRows,type LocalSQL} from '../src/lib/local-storage-core.ts';
import {normalizeData,linkLocalPlayer} from '../src/lib/local-data.ts';
import type {Match} from '../../shared/scoring-engine/index.ts';
const legacyMatch:Match={config:{id:'legacy',teams:[{id:'a',name:'A',players:['Dhushyandh']},{id:'b',name:'B',players:[]}],overs:2,playersPerSide:3,battingFirst:0,ground:'',createdAt:'2026-12-20'},events:[{type:'start',striker:'Dhushyandh',nonStriker:'Arun',bowler:'B',id:'one',at:'now'}]};
function adapter(db:DatabaseSync,calls:string[]):LocalSQL{
 return {async execAsync(sql){db.exec(sql)},async runAsync(sql,...bind){calls.push(sql);return db.prepare(sql).run(...bind)},async getAllAsync<T>(sql:string,...bind:(string|number|null)[]){return db.prepare(sql).all(...bind) as T[]},async getFirstAsync<T>(sql:string,...bind:(string|number|null)[]){return (db.prepare(sql).get(...bind)??null) as T|null}};
}
test('legacy match, teams, settings and shared references migrate without changing the backup',async()=>{
 const db=new DatabaseSync(':memory:');const calls:string[]=[];const a=adapter(db,calls);
 await a.execAsync(schema);
 const source=normalizeData({matches:[legacyMatch],teams:[legacyMatch.config.teams[0]],name:'Dhushyandh',sharedMatches:[{id:'cloud',teams:['A','B'],userId:'user'}]});
 await a.runAsync('INSERT INTO app_data(id,body) VALUES(1,?)',JSON.stringify(source));db.exec('BEGIN');
 const loaded=await migrateRows(a);db.exec('COMMIT');assert.deepEqual(loaded,source);assert.deepEqual(await readRows(a),source);
 assert.equal((db.prepare('SELECT body FROM app_data').get() as {body:string}).body,JSON.stringify(source));
 // next delivery persists only a single event, not the full historical data.
 const next={...loaded,matches:[{...loaded.matches[0],events:[...loaded.matches[0].events,{type:'delivery' as const,runs:3,id:'two',at:'now'}]}]};
 calls.length=0;db.exec('BEGIN');await writeRows(a,next,loaded);db.exec('COMMIT');
 assert.equal(calls.length,1);assert.match(calls[0],/INSERT INTO pm_events/);assert.deepEqual(await readRows(a),next);
 calls.length=0;db.exec('BEGIN');await writeRows(a,loaded,next);db.exec('COMMIT');
 assert.equal(calls.length,1);assert.match(calls[0],/DELETE FROM pm_events/);assert.deepEqual(await readRows(a),loaded);
 assert.deepEqual(await migrateRows(a),loaded);
 db.close();
});
test('failed migration is recoverable and a rolled back delivery does not change saved events',async()=>{
 const db=new DatabaseSync(':memory:');const a=adapter(db,[]);await a.execAsync(schema);
 await a.runAsync('INSERT INTO app_data(id,body) VALUES(1,?)',JSON.stringify({matches:[legacyMatch]}));
 db.exec('BEGIN');await migrateRows(a);db.exec('ROLLBACK');assert.equal(await readRows(a),null);
 db.exec('BEGIN');const loaded=await migrateRows(a);db.exec('COMMIT');
 db.exec('BEGIN');await writeRows(a,{...loaded,matches:[]},loaded);db.exec('ROLLBACK');assert.deepEqual(await readRows(a),loaded);db.close();
});
test('link aliases are case-insensitively unique and isolated per squad',()=>{
 let links=linkLocalPlayer([],'a','Dhushyandh');links=linkLocalPlayer(links,'a','DHUSHYANDH');links=linkLocalPlayer(links,'a','D');links=linkLocalPlayer(links,'b','Dhushyandh');
 assert.deepEqual(links,[{teamId:'a',names:['Dhushyandh','D']},{teamId:'b',names:['Dhushyandh']}]);
});
test('account binding and dirty backup revisions survive a SQLite reopen',async()=>{
 const {enableBackup,markLocalChanges}=await import('../src/lib/backup-state.ts');
 const db=new DatabaseSync(':memory:');const a=adapter(db,[]);await a.execAsync(schema);
 const prior=normalizeData({matches:[legacyMatch]});await writeRows(a,prior,null);
 const enabled=enableBackup(prior,'preview-owner');await writeRows(a,enabled,prior);
 let restored=await readRows(a);assert.ok(restored);assert.equal(restored.backup.ownerId,'preview-owner');
 assert.equal(restored.backup.markers['match:legacy'].dirty,true);
 const clean={...restored,backup:{...restored.backup,markers:{'match:legacy':{dirty:false,version:3}}}};
 await writeRows(a,clean,restored);
 const updated=markLocalChanges(clean,{...clean,matches:[{...clean.matches[0],events:[...clean.matches[0].events,{type:'delivery',runs:2,id:'two',at:'now'}]}]});
 await writeRows(a,updated,clean);restored=await readRows(a);
 assert.deepEqual(restored?.backup.markers['match:legacy'],{dirty:true,version:3});assert.equal(restored?.matches[0].events.length,2);
 db.close();
});
test('tournaments migrate alongside existing scorecards and persist independently',async()=>{
 const db=new DatabaseSync(':memory:'),calls:string[]=[],a=adapter(db,calls);await a.execAsync(schema);
 const prior=normalizeData({matches:[legacyMatch]});await writeRows(a,prior,null);
 const tournament={id:'cup',name:'Cup',format:'league' as const,teams:legacyMatch.config.teams,overs:2,playersPerSide:3,ground:'',createdAt:'now',edits:{}};
 const next={...prior,tournaments:[tournament]};calls.length=0;await writeRows(a,next,prior);
 assert.equal(calls.length,1);assert.match(calls[0],/pm_tournaments/);assert.deepEqual(await readRows(a),next);
 const archived={...next,tournaments:[{...tournament,archived:true as const}]};await writeRows(a,archived,next);assert.deepEqual(await readRows(a),archived);
 db.close();
});

test('recovery keeps invalid scorecards on disk, pauses sync and preserves new scoring after restart',async()=>{
 const {recover,withOriginals}=await import('../src/lib/recovery.ts');
 const {enableBackup}=await import('../src/lib/backup-state.ts');
 const db=new DatabaseSync(':memory:'),a=adapter(db,[]);await a.execAsync(schema);
 const bad={...legacyMatch,config:{...legacyMatch.config,id:'bad',overs:0}};
 const original=enableBackup(normalizeData({matches:[bad,legacyMatch]}),'owner');
 await writeRows(a,original,null);
 const {visible,hidden}=recover((await readRows(a))!);
 assert.equal(visible.backup.enabled,false);
 assert.deepEqual(visible.matches,[legacyMatch]);
 assert.throws(()=>withOriginals(enableBackup(visible,'owner'),hidden));
 const next={...visible,matches:[{...legacyMatch,events:[...legacyMatch.events,{type:'delivery' as const,id:'two',at:'now',runs:4}]}]};
 await writeRows(a,withOriginals(next,hidden),withOriginals(visible,hidden));
 const reopened=recover((await readRows(a))!);
 assert.deepEqual(reopened.hidden,[bad]);
 assert.equal(reopened.visible.matches[0].events.length,2);
 db.close();
});
test('unparseable deliveries cannot break every match or be overwritten during a later insert',async()=>{
 const {recover,withOriginals}=await import('../src/lib/recovery.ts');
 const db=new DatabaseSync(':memory:'),a=adapter(db,[]);await a.execAsync(schema);
 await writeRows(a,normalizeData({matches:[legacyMatch]}),null);
 await a.runAsync("UPDATE pm_events SET body=? WHERE match_id='legacy'",'{bad');
 const {visible,hidden}=recover((await readRows(a))!);
 assert.equal(visible.matches.length,0);
 const next={...visible,matches:[{...legacyMatch,config:{...legacyMatch.config,id:'new'}}]};
 await writeRows(a,withOriginals(next,hidden),withOriginals(visible,hidden));
 assert.equal((await a.getFirstAsync<{body:string}>("SELECT body FROM pm_events WHERE match_id='legacy'"))?.body,'{bad');
 assert.deepEqual(recover((await readRows(a))!).visible.matches,next.matches);
 db.close();
});
test('cold boot pauses interrupted restores even when the internet is unavailable',async()=>{
 const {recover}=await import('../src/lib/recovery.ts');
 const {enableBackup}=await import('../src/lib/backup-state.ts');
 const d=enableBackup(normalizeData({matches:[legacyMatch]}),'owner');
 assert.equal(recover(d).visible.backup.enabled,false);
 const synced={...d,backup:{...d.backup,lastSyncedAt:'2026-12-21'}};
 assert.equal(recover(synced).visible.backup.enabled,true);
 const stopped=recover(normalizeData({...synced,backup:{...synced.backup,restoring:true}}));
 assert.equal(stopped.visible.backup.enabled,false);
 assert.equal(enableBackup(stopped.visible,'owner').backup.restoring,undefined);
});
test('draft progress and squad survive restart and clear only after save',async()=>{
 const db=new DatabaseSync(':memory:'),a=adapter(db,[]);await a.execAsync(schema);
 const prior=normalizeData({});
 await writeRows(a,prior,null);
 const draft={step:3,name:'Cup',ground:'Oval',format:'knockout' as const,selected:[legacyMatch.config.teams[0]],roster:'',quick:'',overs:'5',open:false,manual:false,deadline:''};
 const next={...prior,tournamentDraft:draft};await writeRows(a,next,prior);
 assert.deepEqual((await readRows(a))?.tournamentDraft,draft);
 await writeRows(a,prior,next);assert.equal((await readRows(a))?.tournamentDraft,undefined);db.close();
});

test('tournament creator and account-specific drafts survive a SQLite restart',async()=>{
 const {authorizeTournamentChanges,canOrganizeLocal,writeDraft,draftFor}=await import('../src/lib/tournament-access.ts');
 const db=new DatabaseSync(':memory:'),a=adapter(db,[]);await a.execAsync(schema);
 const prior=normalizeData({});await writeRows(a,prior,null);
 const t={id:'cup',name:'Cup',format:'league' as const,teams:legacyMatch.config.teams,overs:2,playersPerSide:3,ground:'',createdAt:'now',edits:{}};
 const saved=authorizeTournamentChanges(prior,{...prior,tournaments:[t]},'creator');
 const next=writeDraft(saved,'creator',{name:'Next cup',step:0,format:'league',overs:'6',ground:'',selected:[],roster:'',quick:'',open:false,manual:false,deadline:''});
 await writeRows(a,next,prior);
 const loaded=(await readRows(a))!;
 assert.equal(canOrganizeLocal(loaded,t.id,'creator'),true);
 assert.equal(canOrganizeLocal(loaded,t.id,'other'),false);
 assert.equal(draftFor(loaded,'other'),undefined);
 assert.equal(draftFor(loaded,'creator')?.name,'Next cup');
 db.close();
});

test('a confirmed clear removes local cricket records in SQLite and keeps settings and shared links',async()=>{
 const {clearRecords}=await import('../src/lib/clear-records.ts');
 const {authorizeTournamentChanges}=await import('../src/lib/tournament-access.ts');
 const {enableBackup,markLocalChanges}=await import('../src/lib/backup-state.ts');
 const db=new DatabaseSync(':memory:');
 const sql=adapter(db,[]);
 await sql.execAsync(schema);
 const source=normalizeData({
  matches:[legacyMatch],teams:legacyMatch.config.teams,name:'Aarav',
  playerLinks:linkLocalPlayer([],'a','Aarav'),
  sharedMatches:[{id:'s',userId:'me',teams:['A','B']}],
 });
 const saved=enableBackup(source,'me');
 await writeRows(sql,saved,null);
 const cleared=markLocalChanges(saved,authorizeTournamentChanges(saved,clearRecords(saved,'me'),'me'));
 await writeRows(sql,cleared,saved);
 const reopened=await migrateRows(sql);
 assert.equal(reopened.name,'');
 assert.deepEqual(reopened.matches,[]);
 assert.deepEqual(reopened.teams,[]);
 assert.deepEqual(reopened.playerLinks,[]);
 assert.deepEqual(reopened.preferences,saved.preferences);
 assert.deepEqual(reopened.sharedMatches,saved.sharedMatches);
 assert.equal(reopened.backup.enabled,false);
 assert.deepEqual(reopened.backup.markers,{});
 assert.deepEqual(db.prepare('select * from pm_events').all(),[]);
 assert.throws(()=>clearRecords(saved,'other'),/Sign in/);
 assert.throws(()=>clearRecords(saved,undefined),/sign-in/);
 db.close();
});
