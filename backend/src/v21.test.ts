import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import request from 'supertest';
import {buildApp} from './app.ts';
import {AppCache,MemoryCacheStore} from './core/cache.ts';
import {connectRedis} from './core/redis.ts';
const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002';
test('all migrations: career backfill, fixture CAS/undo, account cleanup and grants',async t=>{
 const db=new PGlite();t.after(()=>db.close());
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
 CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY); CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT null::uuid $$; CREATE TABLE realtime.messages(id bigint,topic text,extension text); CREATE SCHEMA IF NOT EXISTS storage;
 INSERT INTO auth.users VALUES ('${a}'),('${b}');`.replace('CREATE TABLE realtime.messages','CREATE SCHEMA realtime; CREATE TABLE realtime.messages'));
 const dir=new URL('../../supabase/migrations/',import.meta.url);
 // Supabase Realtime is mocked; the remaining application migrations run verbatim.
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')&&!f.startsWith('0003')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 const validated=await db.query(`select conname from pg_constraint where convalidated
   and confrelid='auth.users'::regclass and conname in ('pm_member_account','pm_member_inviter',
   'pm_follower_account','pm_award_confirmer','pm_announcement_author','pm_activity_actor')`);
 assert.equal(validated.rows.length,6);
 const covered=await db.query(`select distinct c.conname from pg_constraint c
   join pg_index i on i.indrelid=c.conrelid and i.indisvalid and i.indpred is null
     and i.indkey[0]=c.conkey[1]
   where c.contype='f' and c.connamespace='public'::regnamespace and c.conname in (
    'matches_active_scorer_id_fkey','matches_previous_scorer_id_fkey','cricket_teams_owner_id_fkey',
    'match_events_actor_id_fkey','match_events_revoked_by_fkey','live_fixture_events_actor_id_fkey',
    'live_fixture_events_revoked_by_fkey','player_match_performances_match_id_fkey')`);
 assert.equal(covered.rows.length,8);
 await db.exec(`begin;
 insert into public.live_tournaments(id,owner_id,source_id,tournament,published) values ('${a}','${a}','test','{"name":"Test","format":"league","listed":true}',true);
 update public.live_tournaments set tournament=tournament||'{"applications":[{"team":{"id":"club:1","name":"Team"},"owner":"${b}","status":"pending"}]}'::jsonb where id='${a}';
 update public.live_tournaments set revision=1,tournament=jsonb_set(tournament,'{applications,0,status}','"approved"') where id='${a}';
 insert into public.live_tournament_fixtures(tournament_id,fixture_key,match,summary) values ('${a}','F1','{"config":{"id":"f","overs":6,"teams":[{"name":"XI"},{"name":"Two"}]}}','{"phase":"scoring"}');
 `);
 assert.equal((await db.query("select * from public.pm_live_feed('xi','short',0,20)")).rows.length,1);
 assert.equal((await db.query('select distinct user_id from public.tournament_notifications')).rows.length,2);
 await db.exec(`
 insert into public.tournament_followers(tournament_id,user_id) values ('${a}','${b}');
 update public.live_tournaments set revision=2,tournament=tournament||'{"phase":"scheduled"}'::jsonb where id='${a}';
 update public.live_tournaments set revision=3,tournament=tournament||'{"excluded":["club:1"]}'::jsonb where id='${a}';
 insert into public.tournament_announcements(tournament_id,author_id,title,body) values ('${a}','${a}','Update','Ground changed');
 update public.live_tournament_fixtures set scorer_id='${b}' where tournament_id='${a}';
 insert into public.tournament_members(tournament_id,user_id,role) values ('${a}','${b}','SCORER');
 insert into public.tournament_awards(tournament_id,award_id,title,player_key,player_name,team_name,value_label,confirmed_by)
 values ('${a}','top','Top scorer','p','Player','XI','15','${a}');
 insert into public.matches(id,owner_id,active_scorer_id,config,scorecard)
 select 'm'||n,'${a}','${a}','{"teams":[{"name":"A","players":["Player"]},{"name":"B","players":["Bowler"]}],"overs":6}',
 '{"phase":"scoring","innings":[{"batting":0,"runs":2,"wickets":0,"balls":1}]}' from generate_series(1,101) n;
 insert into public.player_match_performances(user_id,match_id,team_name,opponent_name,played_at,result)
 select '${a}',id,'A','B','2026-01-01','A won' from public.matches;
 create or replace function auth.uid() returns uuid language sql stable as $$ select current_setting('test.uid')::uuid $$;
 set local test.uid='${a}';
 set local role authenticated;
 `);
 assert.equal((await db.query('select * from public.pm_shared_live()')).rows.length,0);
 await db.query("select public.pm_listing('m1',true)");
 const history=(await db.query<{x:{matchId:string;date:string}}>('select x from public.pm_my_history() x')).rows;
 assert.equal(history.length,100);
 const last=history[99].x;
 assert.equal((await db.query('select * from public.pm_my_history($1,$2)',[last.date,last.matchId])).rows.length,1);
 await db.exec(`set local test.uid='${b}'`);
 assert.equal((await db.query('select * from public.pm_my_history()')).rows.length,0);
 const live=(await db.query<{x:object}>('select x from public.pm_shared_live() x')).rows;
 assert.equal(live.length,1);
 assert.doesNotMatch(JSON.stringify(live),/Player|owner_id|invite/);
 assert.match(JSON.stringify((await db.query("select * from public.pm_shared_live('m1')")).rows),/Player/);
 const cats=(await db.query<{category:string}>('select category from public.tournament_notifications')).rows.map(x=>x.category);
 for(const key of ['team','scoring','fixture','award','registration','discipline','announcement'])assert.ok(cats.includes(key),key);
 await db.exec('savepoint denied');
 await assert.rejects(db.query("select public.pm_listing('m1',false)"),/owner/);
 await db.exec("rollback to savepoint denied; reset role; update public.matches set scorecard='{\"phase\":\"completed\"}' where id='m1'");
 assert.equal((await db.query('select * from public.pm_shared_live()')).rows.length,0);
 await db.exec('rollback');
 await db.exec(`GRANT SELECT ON auth.users TO service_role; INSERT INTO public.cricket_profiles(user_id,display_name,role,batting_hand,bowling_style,location) VALUES
 ('${a}','A','Batter','Not set','',''),('${b}','B','Bowler','Not set','','');`);
 const cfg={teams:[{name:'A'},{name:'B'}]},card={phase:'completed',result:'A won',innings:[{batting:0,runs:10,batters:[{name:'A',runs:10,balls:5,fours:2,sixes:0}],bowlers:[{name:'B',runs:10,balls:6,wickets:1}]},{batting:1,runs:5,batters:[],bowlers:[]}]};
 await db.query('INSERT INTO public.matches(id,owner_id,active_scorer_id,representative_a_id,representative_b_id,config,events,scorecard,confirmations,player_links) VALUES($1,$2,$2,$2,$3,$4,$5,$6,$7,$8)',
 ['m',a,b,cfg,JSON.stringify([]),card,JSON.stringify([a,b]),JSON.stringify([{userId:a,side:0,scoreName:'A'},{userId:b,side:1,scoreName:'B'}])]);
 await db.exec('SET ROLE service_role');
 assert.equal((await db.query<{ok:boolean}>('SELECT public.pitchmate_ready() AS ok')).rows[0].ok,true);
 const career=async(user:string)=>(await db.query<{stats:{matches:number;runs:number;wickets:number}}>('SELECT public.read_player_career($1) AS stats',[user])).rows[0].stats;
 assert.equal((await career(a)).runs,10);assert.equal((await career(b)).wickets,1);
 await db.query('SELECT public.refresh_match_career($1)',['m']);assert.equal((await career(a)).matches,1);
 const reg={id:'00000000-0000-4000-8000-000000000012',owner_id:a,source_id:'registered',published:true,tournament:{phase:'registration',teams:[]}};
 assert.equal((await db.query<{ok:boolean}>('select public.create_live_tournament($1,$2) as ok',[reg,'[]'])).rows[0].ok,true);
 const schedule=()=>db.query<{ok:boolean}>('select public.schedule_tournament($1,0,$2,$3) as ok',[reg.id,{phase:'scheduled'},'["S1","S2","F1"]']);
 assert.equal((await schedule()).rows[0].ok,true);
 assert.equal((await schedule()).rows[0].ok,false);
 assert.equal((await db.query('select * from public.live_tournament_fixtures where tournament_id=$1',[reg.id])).rows.length,3);
 const meta={id:'00000000-0000-4000-8000-000000000011',owner_id:a,source_id:'league',tournament:{format:'league-playoffs'},published:true};
 const publish=(count:number)=>db.query<{ok:boolean}>('SELECT public.create_live_tournament($1,$2) AS ok',[meta,JSON.stringify(Array.from({length:count},(_,i)=>({key:'L'+i})))]);
 await assert.rejects(publish(125),/Invalid fixtures/);
 assert.equal((await publish(124)).rows[0].ok,true);
 assert.equal((await db.query('SELECT fixture_key FROM public.live_tournament_fixtures WHERE tournament_id=$1',[meta.id])).rows.length,124);
 const double={...meta,id:'00000000-0000-4000-8000-000000000013',source_id:'double',tournament:{format:'double-round-robin'}};
 const slots=Array.from({length:132},(_,i)=>({key:'L'+i}));
 assert.equal((await db.query<{ok:boolean}>('SELECT public.create_live_tournament($1,$2) AS ok',[double,JSON.stringify(slots)])).rows[0].ok,true);
 const tournament='00000000-0000-4000-8000-000000000010';
 await db.query('INSERT INTO public.live_tournaments(id,owner_id,source_id,tournament) VALUES($1,$2,$3,$4)',[tournament,a,'source',{teams:[],edits:{}}]);
 await db.query('INSERT INTO public.live_tournament_fixtures(tournament_id,fixture_key,match,summary) VALUES($1,$2,$3,$4)',[tournament,'f1',{events:[{id:'start'}]},{phase:'scoring'}]);
 const event={id:'ball',runs:4};
 const commit=async(version:number,e:object|null,undo:string|null)=>(await db.query<{ok:boolean}>('SELECT public.commit_fixture_score($1,0,$2,$3,$4,$5,$6,$7,false) AS ok',[tournament,'f1',version,a,e,undo,{phase:'scoring'}])).rows[0].ok;
 assert.equal(await commit(0,event,null),true);assert.equal(await commit(0,{id:'stale'},null),false);assert.equal(await commit(1,null,'ball'),true);
 assert.deepEqual((await db.query('SELECT event_id FROM public.live_fixture_events WHERE revoked_at IS NULL')).rows,[{event_id:'start'}]);
 await db.query('INSERT INTO public.account_deletion_requests(user_id) VALUES($1)',[a]);
 await db.exec('RESET ROLE; SET ROLE authenticated');
 await assert.rejects(schedule(),{code:'42501'});
 await assert.rejects(publish(124),{code:'42501'});
 await assert.rejects(db.query('SELECT * FROM public.account_deletion_requests'),{code:'42501'});
 await assert.rejects(db.query('SELECT public.pitchmate_account_active($1)',[a]),{code:'42501'});
 await db.exec('RESET ROLE');
 await db.exec(`
 INSERT INTO public.live_tournaments(id,owner_id,source_id,tournament) VALUES ('${b}','${b}','surviving','{}');
 INSERT INTO public.tournament_members(tournament_id,user_id,role) VALUES ('${b}','${a}','PLAYER');
 INSERT INTO public.tournament_followers VALUES ('${b}','${a}',now());
 INSERT INTO public.tournament_announcements(tournament_id,author_id,title,body) VALUES ('${b}','${a}','Final','Tomorrow');
 INSERT INTO public.tournament_awards(tournament_id,award_id,title,player_key,player_name,team_name,value_label,confirmed_by)
 VALUES ('${b}','runs','Runs','p','Player','XI','10 runs','${a}');
 INSERT INTO public.tournament_activity_logs(tournament_id,actor_id,action,metadata) VALUES ('${b}','${a}','member_removed','{"targetUserId":"${a}","other":1}');
 REVOKE SELECT ON public.tournament_members FROM service_role;
 `);
 assert.equal((await db.query<{ok:boolean}>('SELECT public.pitchmate_ready() AS ok')).rows[0].ok,false);
 await db.exec('GRANT SELECT ON public.tournament_members TO service_role');
 // Deleting an organizer must not silently cascade another member's competition.
 await db.exec(`
 INSERT INTO public.personal_backups(user_id,key,record,size_bytes)
 VALUES ('${a}','local','{}',2),('${b}','local','{}',2);
 INSERT INTO public.cricket_teams(id,owner_id,name,code_hash) VALUES ('${a}','${a}','Local XI','old');
 INSERT INTO public.cricket_members(team_id,user_id) VALUES ('${a}','${a}'),('${a}','${b}');
 INSERT INTO public.tournament_members(tournament_id,user_id,role,invited_by)
 VALUES ('${reg.id}','${b}','ADMIN','${a}');
 `);
 await assert.rejects(db.query('DELETE FROM auth.users WHERE id=$1',[a]),/Shared tournament ownership/);
 assert.equal((await db.query('SELECT * FROM public.personal_backups')).rows.length,2);
 assert.equal((await db.query('SELECT * FROM public.account_deletion_requests')).rows.length,1);
 // Simulate a reviewed transfer, then retry the same pending deletion.
 await db.query('UPDATE public.live_tournaments SET owner_id=$1 WHERE id=$2',[b,reg.id]);
 await db.query('DELETE FROM auth.users WHERE id=$1',[a]);
 assert.deepEqual((await db.query('SELECT user_id FROM public.personal_backups')).rows,[{user_id:b}]);
 assert.deepEqual((await db.query('SELECT user_id FROM public.cricket_profiles')).rows,[{user_id:b}]);
 assert.deepEqual((await db.query("SELECT owner_id,code_hash <> 'old' AS rotated FROM public.cricket_teams")).rows,[{owner_id:b,rotated:true}]);
 assert.deepEqual((await db.query('SELECT user_id,invited_by FROM public.tournament_members WHERE tournament_id=$1',[reg.id])).rows,[{user_id:b,invited_by:null}]);
 assert.equal((await db.query('SELECT * FROM public.live_tournament_fixtures WHERE tournament_id=$1',[reg.id])).rows.length,3);
 assert.equal((await career(b)).wickets,1);
 for(const table of ['members','followers'])assert.equal((await db.query('SELECT * FROM public.tournament_'+table+' WHERE user_id=$1',[a])).rows.length,0);
 assert.deepEqual((await db.query('SELECT actor_id,metadata FROM public.tournament_activity_logs')).rows,[{actor_id:null,metadata:{other:1}}]);
 assert.deepEqual((await db.query('SELECT author_id FROM public.tournament_announcements')).rows,[{author_id:null}]);
 assert.deepEqual((await db.query('SELECT confirmed_by FROM public.tournament_awards')).rows,[{confirmed_by:null}]);
 assert.deepEqual((await db.query('SELECT owner_id,representative_a_id,representative_b_id,verified_at IS NOT NULL AS verified FROM public.matches')).rows,[{owner_id:b,representative_a_id:null,representative_b_id:b,verified:true}]);
 assert.equal((await db.query('SELECT * FROM public.account_deletion_requests')).rows.length,0);
 assert.equal((await career(b)).matches,1);
 assert.equal((await db.query<{ok:boolean}>('SELECT public.pitchmate_account_active($1) AS ok',[a])).rows[0].ok,false);
});
test('deletion route only accepts an authenticated explicit request, does not delete immediately',async()=>{
 let created=0;const deletion={requestId:'test',requestedAt:'2026-12-22T00:00:00Z'};
 const app=buildApp({repo:{get:async()=>null,list:async()=>[],create:async()=>false,save:async()=>false},authenticate:async token=>token==='good'?a:null,pepper:'a'.repeat(32),accountRepo:{active:async()=>true,status:async()=>null,request:async user=>{assert.equal(user,a);created++;return deletion}},env:{NODE_ENV:'test'}});
 await request(app).post('/api/v1/account/deletion').send({confirm:'DELETE'}).expect(401);
 await request(app).post('/api/v1/account/deletion').set('Authorization','Bearer good').send({confirm:'DELETE',userId:b}).expect(400);
 await request(app).post('/api/v1/account/deletion').set('Authorization','Bearer good').send({confirm:'DELETE'}).expect(202);
 assert.equal(created,1);
});
test('invalidate fences an in-flight public cache load',async()=>{
 const app=new AppCache(new MemoryCacheStore());let release!:(value:number)=>void;
 const first=app.getOrSet('score',1000,()=>new Promise<number>(r=>{release=r}));
 await new Promise(r=>setImmediate(r));await app.invalidate('score');assert.equal(await app.getOrSet('score',1000,async()=>2),2);release(1);await first;
 assert.equal(await app.getOrSet('score',1000,async()=>3),2);
});
test('Redis multi-instance cache and fanout',{skip:!process.env.TEST_REDIS_URL},async t=>{
 const x=await connectRedis(process.env.TEST_REDIS_URL!),y=await connectRedis(process.env.TEST_REDIS_URL!);t.after(()=>{x.close();y.close()});
 await x.cache.set('integration', 'score',1000);assert.equal(await y.cache.get('integration'),'score');
 const result=new Promise(resolve=>y.realtimeBus.subscribe('integration',event=>resolve(event.data)));
 x.realtimeBus.publish('integration','update',{version:3});
 assert.deepEqual(await Promise.race([result,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Realtime timeout')),3000))]),{version:3});
});
test('public policy pages offer deletion outside the app without a portal or a session',async()=>{
 const deps={repo:{get:async()=>null,list:async()=>[],create:async()=>false,save:async()=>false},authenticate:async()=>null,pepper:'x'.repeat(32)};
 const app=buildApp({...deps,env:{NODE_ENV:'test'}});
 for(const path of ['/privacy','/terms','/account-deletion','/delete-account']){
  const res=await request(app).get(path).expect(200);
  assert.match(res.text,/mailto:/);
  if(path.includes('account'))assert.match(res.text,/Delete%20my%20PitchMate%20account/);
 }
 await request(buildApp({...deps,env:{NODE_ENV:'test',ACCOUNT_PORTAL_URL:'https://example.org/delete-account'}})).get('/account-deletion').expect(302);
});
