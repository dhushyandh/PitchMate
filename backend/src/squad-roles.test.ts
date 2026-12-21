import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('registered roles require membership and clear on departure without altering match snapshots',async t=>{
 const db=new PGlite();t.after(()=>db.close());
 const migration=async(name:string)=>db.exec(await readFile(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
 await db.exec('CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY); CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;');
 await migration('0001_starter');
 await migration('0004_cricket_profiles');
 const id='00000000-0000-4000-8000-000000000001',member='00000000-0000-4000-8000-000000000002';
 await db.exec(`INSERT INTO auth.users VALUES ('${id}'),('${member}');
 INSERT INTO cricket_profiles(user_id,display_name,role,batting_hand,bowling_style,location)
 VALUES ('${id}','Raj','Batter','Not set','',''),('${member}','Mani','Bowler','Not set','','');
 INSERT INTO cricket_teams(id,owner_id,name,code_hash) VALUES ('${id}','${id}','XI','test');
 INSERT INTO cricket_members(team_id,user_id) VALUES ('${id}','${id}');
 INSERT INTO matches(id,owner_id,active_scorer_id,config,scorecard) VALUES ('test','${id}','${id}','{"name":"XI"}','{}');`);
 await migration('0011_squad_roles');
 await assert.rejects(db.query('UPDATE cricket_teams SET captain_id=$1',[member]),{code:'23503'});
 await db.query('INSERT INTO cricket_members(team_id,user_id) VALUES ($1,$2)',[id,member]);
 await db.query('UPDATE cricket_teams SET captain_id=$1,keeper_id=$2',[id,member]);
 await db.query('DELETE FROM cricket_members WHERE user_id=$1',[member]);
 assert.deepEqual((await db.query('SELECT captain_id,keeper_id FROM cricket_teams')).rows,[{captain_id:id,keeper_id:null}]);
 await db.query('DELETE FROM cricket_teams WHERE id=$1',[id]);
 assert.deepEqual((await db.query('SELECT config FROM matches')).rows,[{config:{name:'XI'}}]);
});
