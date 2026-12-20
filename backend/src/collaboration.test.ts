import {test} from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {buildApp} from './app.ts';
import {type MatchRepository,type Row} from './collaboration.ts';
import type {Command} from '../../shared/scoring-engine/index.ts';
// Test-only CAS repository; production is always backed by Supabase.
function appForTest(){
 const map=new Map<string,Row>();
 const repo:MatchRepository={
  async get(id){const r=map.get(id);return r?structuredClone(r):null},
  async list(user,filter,offset,limit){return [...map.values()].filter(r=>(r.representative_a_id===user||r.representative_b_id===user)&&(filter==='All'||(filter==='Completed')===(r.scorecard.phase==='completed'))).sort((a,b)=>b.updated_at.localeCompare(a.updated_at)||a.id.localeCompare(b.id)).slice(offset,offset+limit).map(r=>structuredClone(r))},
  async create(r){if(map.has(r.id))return false;map.set(r.id,structuredClone(r));return true},
  async save(r,version){if(map.get(r.id)?.version!==version)return false;map.set(r.id,structuredClone(r));return true}
 };
 return buildApp({repo,pepper:'0123456789abcdef0123456789abcdef',authenticate:async token=>['A','B','C'].includes(token)?token:null});
}
const cfg={id:'test-match',teams:[{id:'one',name:'Royal XI',players:[]},{id:'two',name:'Thunder XI',players:[]}],overs:1,playersPerSide:3,battingFirst:0,ground:'',createdAt:'2026-12-19T00:00:00Z'};
const path='/api/v1/matches/test-match';
const bearer=(user:string)=>({Authorization:'Bearer '+user});
const start:Command={type:'start',striker:'Arun',nonStriker:'Bala',bowler:'Karthik'};
async function newMatch(app:ReturnType<typeof appForTest>,battingFirst=0){
 const r=await request(app).post('/api/v1/matches').set(bearer('A')).send({config:{...cfg,battingFirst},representativeSide:0});
 assert.equal(r.status,201);return r.body;
}
async function join(app:ReturnType<typeof appForTest>,v:number){
 const inv=await request(app).post(path+'/invitations').set(bearer('A')).send({kind:'representative',expectedVersion:v});assert.equal(inv.status,201);assert.match(inv.body.pin,/^\d{8}$/);assert.ok(inv.body.link.startsWith('pitchmate://'));
 const r=await request(app).post(path+'/join').set(bearer('B')).send({credential:inv.body.pin});assert.equal(r.status,200);return {snapshot:r.body,invite:inv.body};
}
async function event(app:ReturnType<typeof appForTest>,snapshot:any,user:string,id:string,command:Command){
 return request(app).post(path+'/events').set(bearer(user)).send({eventId:id,expectedVersion:snapshot.version,scoringEpoch:snapshot.scoringEpoch,command})
}
test('representative invite: scoped rights, one-time redemption, wrong PIN denied',async()=>{
 const app=appForTest(),m=await newMatch(app);
 const inv=await request(app).post(path+'/invitations').set(bearer('A')).send({kind:'representative',expectedVersion:m.version});
 assert.equal(inv.status,201);
 assert.equal((await request(app).post(path+'/join').set(bearer('C')).send({credential:'wrong-pin'})).status,403);
 const b=await request(app).post(path+'/join').set(bearer('B')).send({credential:inv.body.token});
 assert.equal(b.status,200);assert.equal(b.body.access.role,'representative');
 assert.equal((await request(app).post(path+'/join').set(bearer('C')).send({credential:inv.body.token})).status,403);
 assert.equal((await request(app).get(path).set(bearer('C'))).status,404);
 assert.equal((await event(app,b.body,'B','bad-start',start)).status,403);
});
test('batting first representative receives write access when joining before play',async()=>{
 const app=appForTest(),m=await newMatch(app,1);
 const {snapshot:b}=await join(app,m.version);
 assert.equal(b.access.role,'active-scorer');assert.equal(b.scoringEpoch,1);
 assert.equal((await event(app,b,'A','old-start',start)).status,403);
});
test('automatic handover, old writes rejected, both teams verify result',async()=>{
 const app=appForTest(),m=await newMatch(app);
 let {snapshot:b}=await join(app,m.version);
 let a=(await request(app).get(path).set(bearer('A'))).body;
 let r=await event(app,a,'A','start',start);assert.equal(r.status,200);a=r.body;
 for(let x=0;x<6;x++){r=await event(app,a,'A','first-'+x,{type:'delivery',runs:1});assert.equal(r.status,200);a=r.body;}
 assert.equal(a.scorecard.phase,'innings-break');assert.equal(a.scorecard.target,7);
 assert.equal((await event(app,a,'A','unconfirmed-start',start)).status,409);
 const h=await request(app).post(path+'/confirm-innings').set(bearer('A')).send({expectedVersion:a.version,scoringEpoch:a.scoringEpoch});
 assert.equal(h.status,200);assert.equal(h.body.access.role,'representative');
 b=(await request(app).get(path).set(bearer('B'))).body;
 assert.equal(b.access.role,'active-scorer');assert.equal(b.scoringEpoch,1);
 assert.equal((await event(app,h.body,'A','stale-second',start)).status,403);
 r=await event(app,b,'B','second-start',{type:'start',striker:'Dev',nonStriker:'Eli',bowler:'Finn'});assert.equal(r.status,200);b=r.body;
 for(const [idx,runs] of [6,1].entries()){r=await event(app,b,'B','chase-'+idx,{type:'delivery',runs});assert.equal(r.status,200);b=r.body;}
 assert.equal(b.scorecard.phase,'completed');assert.equal(b.access.verified,false);
 r=await request(app).post(path+'/confirm-result').set(bearer('B')).send({expectedVersion:b.version});assert.equal(r.status,200);assert.equal(r.body.access.verified,false);
 r=await request(app).post(path+'/confirm-result').set(bearer('A')).send({expectedVersion:r.body.version});assert.equal(r.status,200);assert.equal(r.body.access.verified,true);
});
test('concurrent writes: one CAS succeeds, stale version cannot overwrite, duplicate id retry is safe',async()=>{
 const app=appForTest();let a=await newMatch(app);
 a=(await event(app,a,'A','start',start)).body;
 const results=await Promise.all([event(app,a,'A','one',{type:'delivery',runs:4}),event(app,a,'A','two',{type:'delivery',runs:6})]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 const success=results.find(r=>r.status===200)!.body;
 const chosen=success.events.at(-1);
 const retry=await event(app,a,'A',chosen.id,{type:'delivery',runs:chosen.runs});
 assert.equal(retry.status,200);assert.equal(retry.body.events.length,2);
 assert.equal((await event(app,success,'A',chosen.id,{type:'delivery',runs:0})).status,409);
});
test('spectator token is read-only and response excludes saved rosters, events and identities',async()=>{
 const app=appForTest(),a=await newMatch(app);
 const inv=await request(app).post(path+'/invitations').set(bearer('A')).send({kind:'viewer',expectedVersion:a.version});
 assert.equal(inv.status,201);
 const v=await request(app).get('/api/v1/public/matches/test-match').set('X-Viewer-Credential',inv.body.pin);
 assert.equal(v.status,200);assert.equal(v.body.teams[0].name,'Royal XI');assert.equal(v.body.teams[0].players,undefined);assert.equal(v.body.events,undefined);assert.equal(v.body.active_scorer_id,undefined);
 assert.equal((await request(app).get('/api/v1/public/matches/test-match').set('X-Viewer-Credential','wrong-pin')).status,403);
 assert.equal((await request(app).post(path+'/events').set(bearer('C')).send({eventId:'x',expectedVersion:0,scoringEpoch:0,command:start})).status,404);
});
test('single scorer fallback if opposition is not available',async()=>{
 const app=appForTest();let a=await newMatch(app);
 let r=await event(app,a,'A','start',start);a=r.body;
 for(let x=0;x<6;x++){r=await event(app,a,'A','ball-'+x,{type:'delivery',runs:0});assert.equal(r.status,200);a=r.body;}
 r=await request(app).post(path+'/confirm-innings').set(bearer('A')).send({expectedVersion:a.version,scoringEpoch:a.scoringEpoch});assert.equal(r.status,200);assert.equal(r.body.access.role,'active-scorer');assert.equal(r.body.scoringEpoch,1);
});

test('handover snapshot identifies the active side and only the previous scorer can reclaim before chase',async()=>{
 const app=appForTest();let a=await newMatch(app);
 await join(app,a.version);a=(await request(app).get(path).set(bearer('A'))).body;
 assert.equal(a.access.activeSide,0);assert.equal(a.access.canFallback,false);
 a=(await event(app,a,'A','start-h',start)).body;
 for(let x=0;x<6;x++)a=(await event(app,a,'A','h-'+x,{type:'delivery',runs:1})).body;
 const h=await request(app).post(path+'/confirm-innings').set(bearer('A')).send({expectedVersion:a.version,scoringEpoch:a.scoringEpoch});
 assert.equal(h.status,200);assert.equal(h.body.access.activeSide,1);assert.equal(h.body.access.canFallback,true);
 const b=(await request(app).get(path).set(bearer('B'))).body;
 assert.equal(b.access.canFallback,false);
 const f=await request(app).post(path+'/fallback-scorer').set(bearer('A')).send({expectedVersion:b.version,scoringEpoch:b.scoringEpoch});
 assert.equal(f.status,200);assert.equal(f.body.access.activeSide,0);assert.equal(f.body.access.canFallback,false);
});

test('viewer receives detailed over history without event IDs or timestamps',async()=>{
 const app=appForTest();let a=await newMatch(app);
 a=(await event(app,a,'A','start-history',start)).body;
 a=(await event(app,a,'A','secret-event-ident',{type:'delivery',runs:0,extra:'wide'})).body;
 a=(await event(app,a,'A','secret-event-ident2',{type:'delivery',runs:4})).body;
 const invite=await request(app).post(path+'/invitations').set(bearer('A')).send({kind:'viewer',expectedVersion:a.version});
 assert.equal(invite.status,201);
 const v=await request(app).get('/api/v1/public/matches/test-match').set('X-Viewer-Credential',invite.body.pin);
 assert.equal(v.status,200);
 const h=v.body.scorecard.innings[0].history;
 assert.deepEqual(h.map((d:any)=>[d.label,d.over,d.ball,d.totalAfter]),[['1Wd',1,1,1],['4',1,1,5]]);
 assert.equal(h[0].id,undefined);assert.equal(h[0].at,undefined);
 assert.equal(v.body.events,undefined);assert.equal(JSON.stringify(v.body).includes('secret-event-ident'),false);
});

test('account match recovery is private, paginated and filterable from a clean session',async()=>{
 const app=appForTest();
 assert.equal((await request(app).get('/api/v1/matches')).status,401);
 let first=await newMatch(app);
 await join(app,first.version);
 for(let n=0;n<21;n++){
  const r=await request(app).post('/api/v1/matches').set(bearer('A')).send({config:{...cfg,id:'recovery-'+n},representativeSide:0});assert.equal(r.status,201);
 }
 const firstPage=await request(app).get('/api/v1/matches?filter=Live').set(bearer('A'));
 assert.equal(firstPage.status,200);assert.equal(firstPage.body.matches.length,20);assert.equal(firstPage.body.hasMore,true);
 const second=await request(app).get('/api/v1/matches?offset=20').set(bearer('A'));
 assert.equal(second.body.matches.length,2);assert.equal(second.body.hasMore,false);
 assert.equal(new Set([...firstPage.body.matches,...second.body.matches].map(m=>m.id)).size,22);
 const joined=await request(app).get('/api/v1/matches').set(bearer('B'));
 assert.deepEqual(joined.body.matches.map((m:{id:string})=>m.id),['test-match']);
 assert.equal(joined.body.matches[0].role,'representative');assert.equal(joined.body.matches[0].activeSide,0);
 for(const key of ['events','corrections','config','representative_a_id','owner_id','viewer_invite','player_links'])assert.equal(joined.body.matches[0][key],undefined);
 assert.equal((await request(app).get('/api/v1/matches?filter=Completed').set(bearer('B'))).body.matches.length,0);
 assert.equal((await request(app).get('/api/v1/matches').set(bearer('C'))).body.matches.length,0);
 assert.equal((await request(app).get('/api/v1/matches?offset=-1').set(bearer('A'))).status,400);
});

const undoRequest=(app:ReturnType<typeof appForTest>,snap:any,user:string,target:string,correctionId:string)=>request(app).post(path+'/undo').set(bearer(user)).send({targetEventId:target,correctionId,expectedVersion:snap.version,scoringEpoch:snap.scoringEpoch});
test('stale and unauthorized corrections fail; exact retry is idempotent; viewer sees corrected score',async()=>{
 const app=appForTest();let a=await newMatch(app);await join(app,a.version);a=(await request(app).get(path).set(bearer('A'))).body;
 a=(await event(app,a,'A','s',start)).body;a=(await event(app,a,'A','boundary',{type:'delivery',runs:4})).body;
 const v=await request(app).post(path+'/invitations').set(bearer('A')).send({kind:'viewer',expectedVersion:a.version});a=(await request(app).get(path).set(bearer('A'))).body;
 assert.equal(a.access.canUndo,true);
 assert.equal((await undoRequest(app,a,'B','boundary','wrong-actor')).status,403);
 assert.equal((await undoRequest(app,a,'C','boundary','outsider')).status,404);
 assert.equal((await undoRequest(app,a,'A','s','wrong-target')).status,409);
 assert.equal((await undoRequest(app,{...a,version:a.version-1},'A','boundary','stale')).status,409);
 const u=await undoRequest(app,a,'A','boundary','correct-1');assert.equal(u.status,200);assert.equal(u.body.scorecard.innings[0].runs,0);assert.equal(u.body.access.correctionCount,1);assert.equal(u.body.corrections,undefined);
 const again=await undoRequest(app,a,'A','boundary','correct-1');assert.equal(again.status,200);assert.equal(again.body.version,u.body.version);assert.equal(again.body.events.length,1);
 assert.equal((await event(app,u.body,'A','boundary',{type:'delivery',runs:4})).status,409);
 const viewer=await request(app).get('/api/v1/public/matches/test-match').set('X-Viewer-Credential',v.body.pin);
 assert.equal(viewer.status,200);assert.equal(viewer.body.scorecard.innings[0].runs,0);assert.equal(viewer.body.corrections,undefined);assert.equal(JSON.stringify(viewer.body).includes('correct-1'),false);
 const b=await request(app).get(path).set(bearer('B'));assert.equal(b.body.access.correctionCount,1);assert.equal(b.body.scorecard.innings[0].balls,0);
});

test('first innings can be corrected before but never after handover; unconfirmed winning ball can be undone',async()=>{
 const app=appForTest();let a=await newMatch(app);await join(app,a.version);a=(await request(app).get(path).set(bearer('A'))).body;
 a=(await event(app,a,'A','start-a',start)).body;
 for(let x=0;x<6;x++)a=(await event(app,a,'A','ball-'+x,{type:'delivery',runs:1})).body;
 assert.equal(a.scorecard.phase,'innings-break');
 let u=await undoRequest(app,a,'A','ball-5','correct-first');assert.equal(u.status,200);a=u.body;
 assert.equal(a.scorecard.phase,'scoring');assert.equal(a.scorecard.innings[0].runs,5);
 a=(await event(app,a,'A','new-ball',{type:'delivery',runs:0})).body;
 const handover=await request(app).post(path+'/confirm-innings').set(bearer('A')).send({expectedVersion:a.version,scoringEpoch:a.scoringEpoch});
 assert.equal(handover.status,200);assert.equal(handover.body.access.canUndo,false);
 let b=(await request(app).get(path).set(bearer('B'))).body;
 assert.equal(b.access.canUndo,false);
 assert.equal((await undoRequest(app,b,'B','new-ball','undo-handed-over')).status,403);
 b=(await event(app,b,'B','start-b',{type:'start',striker:'Dev',nonStriker:'Eli',bowler:'Finn'})).body;
 u=await undoRequest(app,b,'B','start-b','undo-opening');assert.equal(u.status,200);assert.equal(u.body.scorecard.phase,'innings-break');assert.equal(u.body.access.canUndo,false);
 b=(await event(app,u.body,'B','start-b-again',{type:'start',striker:'Dev',nonStriker:'Eli',bowler:'Finn'})).body;
 b=(await event(app,b,'B','winner',{type:'delivery',runs:6})).body;
 assert.equal(b.scorecard.phase,'completed');assert.equal(b.access.canUndo,true);
 u=await undoRequest(app,b,'B','winner','undo-win');assert.equal(u.status,200);assert.equal(u.body.scorecard.phase,'scoring');
 b=(await event(app,u.body,'B','winner2',{type:'delivery',runs:6})).body;
 const confirm=await request(app).post(path+'/confirm-result').set(bearer('A')).send({expectedVersion:b.version});
 assert.equal(confirm.status,200);
 b=(await request(app).get(path).set(bearer('B'))).body;assert.equal(b.access.canUndo,false);
 assert.equal((await undoRequest(app,b,'B','winner2','undo-confirmed')).status,403);
 const finished=await request(app).get('/api/v1/matches?filter=Completed').set(bearer('B'));assert.equal(finished.body.matches.length,1);assert.equal(finished.body.matches[0].scores[1].runs,6);
});
