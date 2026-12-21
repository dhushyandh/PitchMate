import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createCloud} from './repository.ts';
import {Collaboration, type Row} from './collaboration.ts';
import {derive, type Event} from '../../shared/scoring-engine/index.ts';

const actor='00000000-0000-4000-8000-000000000001';
const at='2026-12-20T00:00:00Z';
const start:Event={id:'start',type:'start',striker:'Aman',nonStriker:'Bala',bowler:'Charles',at};
const ball:Event={id:'ball',type:'delivery',runs:4,at};

test('scoring RPC reconciles legacy rows, serializes versions and rolls back failed writes',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
    INSERT INTO auth.users VALUES ('${actor}');
    CREATE TABLE public.live_tournaments(id text,created_at timestamptz,published boolean);`);
  for(const file of ['0001_starter','0002_collaborative_scoring','0005_shared_match_recovery',
    '0009_v16_incremental_scoring_and_stats','0010_atomic_scoring']){
    await db.exec(await readFile(new URL('../../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
  }
  await db.exec(`GRANT SELECT,UPDATE ON public.matches TO service_role;
    INSERT INTO public.matches(id,owner_id,active_scorer_id,representative_a_id,config,events,scorecard)
    VALUES ('test','${actor}','${actor}','${actor}','{}','${JSON.stringify([start])}','{"phase":"scoring"}');
    SET ROLE service_role;`);
  const commit=async(version:number,event:Event|null,correction:unknown=null,epoch=0,card:object|null={phase:'scoring'})=>
    (await db.query<{ok:boolean}>('SELECT public.commit_match_score($1,$2,$3,$4,$5,$6,$7,$8) AS ok',
      ['test',version,epoch,actor,event,correction,card,at])).rows[0].ok;
  assert.equal(await commit(0,ball,null,1),false);
  assert.deepEqual(await Promise.all([commit(0,ball),commit(0,{...ball,id:'rival'})]),[true,false]);
  await assert.rejects(commit(1,ball),{code:'23505'});
  await assert.rejects(commit(1,{...ball,id:'failed'},null,0,null),{code:'23502'});
  const undo={id:'undo',actorId:actor,event:ball,at,version:2};
  assert.equal(await commit(1,null,{...undo,event:start}),false);
  assert.equal(await commit(1,null,undo),true);
  assert.equal(await commit(2,ball),false);
  const replacement={...ball,id:'new',runs:2};
  assert.equal(await commit(2,replacement),true);
  assert.deepEqual((await db.query('SELECT seq,event_id,correction_id FROM match_events ORDER BY seq')).rows,[
    {seq:1,event_id:'start',correction_id:null},{seq:2,event_id:'ball',correction_id:'undo'},
    {seq:3,event_id:'new',correction_id:null}]);
  assert.deepEqual((await db.query('SELECT events,corrections,version,scoring_version FROM matches')).rows,
    [{events:[start,replacement],corrections:[undo],version:3,scoring_version:3}]);
  // An old API rolls back a ball and appends a different one without updating the log.
  const legacyUndo={...undo,id:'legacy-undo',event:replacement,version:4};
  const legacyBall={...ball,id:'legacy-ball'};
  await db.query('UPDATE matches SET version=5,events=$1,corrections=$2',
    [JSON.stringify([start,legacyBall]),JSON.stringify([undo,legacyUndo])]);
  assert.equal(await commit(5,{...ball,id:'next'}),true);
  assert.deepEqual((await db.query('SELECT event_id FROM match_events WHERE revoked_at IS NULL ORDER BY seq')).rows,
    [{event_id:'start'},{event_id:'legacy-ball'},{event_id:'next'}]);
  assert.deepEqual((await db.query('SELECT correction_id FROM match_events WHERE seq=3')).rows,
    [{correction_id:'legacy-undo'}]);
  await db.exec('RESET ROLE; SET ROLE authenticated;');
  await assert.rejects(commit(3,ball),{code:'42501'});
});

test('cloud scoring sends a delta and produces the same score as a cold replay',async t=>{
  const config:Row['config']={id:'test',teams:[{id:'a',name:'Royals',players:[]},{id:'b',name:'Kings',players:[]}],
    overs:1,playersPerSide:3,battingFirst:0,ground:'',createdAt:at};
  const row={id:'test',config,events:[start],scorecard:derive({config,events:[start]}),version:1,
    scoring_version:1,scoring_epoch:0,active_scorer_id:actor,representative_a_id:actor,confirmations:[]};
  const calls:Record<string,unknown>[]=[];
  t.mock.method(globalThis,'fetch',async (url:string,init:RequestInit)=>{
    if(init.method==='GET')return Response.json([row]);
    assert.match(String(url),/\/rpc\/commit_match_score$/);
    calls.push(JSON.parse(String(init.body)));
    return Response.json(true);
  });
  const {repo}=createCloud('https://example.invalid','test');
  const api=new Collaboration(repo,'x'.repeat(32));
  const result=await api.event('test',actor,{eventId:ball.id,command:{type:'delivery',runs:4},expectedVersion:1,scoringEpoch:0});
  assert.equal(calls.length,1);
  assert.deepEqual(calls[0].p_event,result.events.at(-1));
  assert.equal('events' in calls[0],false);
  assert.deepEqual(calls[0].p_scorecard,JSON.parse(JSON.stringify(derive({config,events:[start,ball]}))));
});
