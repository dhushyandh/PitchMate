import {test} from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {buildApp} from './app.ts';
import {type MatchRepository,type Row} from './collaboration.ts';
import {type CricketRepository,type ClubRow} from './cricket.ts';
import type {CricketProfile} from '../../shared/cricket/types.ts';
import type {Command} from '../../shared/scoring-engine/index.ts';
function fixture(){
 const profiles=new Map<string,CricketProfile>(), clubs=new Map<string,ClubRow&{hash:string}>(),members=new Map<string,Set<string>>(),rows=new Map<string,Row>();
 const repo:MatchRepository={async get(id){return rows.has(id)?structuredClone(rows.get(id)!):null},async list(user,filter,offset,limit){return [...rows.values()].filter(r=>(r.representative_a_id===user||r.representative_b_id===user)&&(filter==='All'||(filter==='Completed')===(r.scorecard.phase==='completed'))).slice(offset,offset+limit)},async create(r){if(rows.has(r.id))return false;rows.set(r.id,structuredClone(r));return true},async save(r,v){if(rows.get(r.id)?.version!==v)return false;rows.set(r.id,structuredClone(r));return true}};
 const cricketRepo:CricketRepository={
  async profile(u){return profiles.get(u)??null},async saveProfile(u,p){profiles.set(u,p)},
  async getTeam(id){return clubs.get(id)??null},async getTeamByHash(h){return [...clubs.values()].find(c=>c.hash===h)??null},
  async teamsFor(u){return [...clubs.values()].filter(t=>members.get(t.id)?.has(u))},async roster(id){return [...(members.get(id)??[])].map(u=>({userId:u,displayName:profiles.get(u)!.displayName}))},
  async createTeam(id,owner,name,hash){clubs.set(id,{id,owner_id:owner,name,hash});members.set(id,new Set([owner]))},
  async joinTeam(u,h){const c=[...clubs.values()].find(c=>c.hash===h);if(!c)return null;members.get(c.id)!.add(u);return c.id},
  async deleteTeam(id,u){if(clubs.get(id)?.owner_id!==u)return false;members.delete(id);return clubs.delete(id)},
  async setRole(id,u,role,target){const c=clubs.get(id);if(!c||c.owner_id!==u)return false;c[role==='captain'?'captain_id':'keeper_id']=target;return true},
  async renameTeam(id,u,name){const c=clubs.get(id);if(!c||c.owner_id!==u)return false;c.name=name;return true},
  async removeMember(id,u){return members.get(id)?.delete(u)??false},
  async rotateCode(id,u,h){const c=clubs.get(id);if(!c||c.owner_id!==u)return false;c.hash=h;return true},
  async completedMatchesFor(u){return [...rows.values()].filter(r=>r.player_links?.some(l=>l.userId===u))}
 };
 const app=buildApp({repo,cricketRepo,pepper:'0123456789abcdef0123456789abcdef',authenticate:async token=>['A','B','C','D','E'].includes(token)?token:null});
 const req=request(app),auth=(u:string)=>({Authorization:'Bearer '+u}),path='/api/v1/cricket';
 async function profile(u:string,name:string){const r=await req.put(path+'/profile').set(auth(u)).send({displayName:name,role:'All-rounder',battingHand:'Right-handed',bowlingStyle:'',location:''});assert.equal(r.status,200,JSON.stringify(r.body));return r.body}
 async function create(u:string,name:string){const r=await req.post(path+'/teams').set(auth(u)).send({name});assert.equal(r.status,201,JSON.stringify(r.body));return r.body}
 async function join(u:string,code:string){return req.post(path+'/teams/join').set(auth(u)).send({code})}
 async function get(u:string){const r=await req.get(path+'/profile').set(auth(u));assert.equal(r.status,200);return r.body}
 return {req,auth,path,profile,create,join,get,rows};
}
test('profile is bound to authenticated account, team codes rotate, membership is idempotent and owner-only',async()=>{
 const f=fixture();assert.equal((await f.req.get(f.path+'/profile')).status,401);
 assert.equal((await f.req.post(f.path+'/teams').set(f.auth('A')).send({name:'Royal XI'})).status,409);
 await f.profile('A','Arun');await f.profile('B','Arun');await f.profile('C','Dev');
 const c=await f.create('A','Royal XI');assert.match(c.code,/^[A-F0-9]{12}$/);
 assert.equal((await f.join('B',c.code)).status,200);assert.equal((await f.join('B',c.code)).body.players.length,2);
 assert.deepEqual((await f.get('B')).teams[0].players,['Arun','Arun (2)']);
 assert.equal((await f.req.get(f.path+'/teams/'+encodeURIComponent(c.team.id)).set(f.auth('C'))).status,404);
 assert.equal((await f.req.post(f.path+'/teams/'+encodeURIComponent(c.team.id)+'/code').set(f.auth('B'))).status,403);
 const n=await f.req.post(f.path+'/teams/'+encodeURIComponent(c.team.id)+'/code').set(f.auth('A'));assert.equal(n.status,200);
 assert.equal((await f.join('C',c.code)).status,404);assert.equal((await f.join('C',n.body.code)).status,200);
 assert.equal((await f.get('C')).teams[0].players.length,3);
 assert.equal((await f.req.put(f.path+'/profile').set(f.auth('B')).send({userId:'A',displayName:'Spoof',role:'Batter',battingHand:'Not set',bowlingStyle:'',location:''})).status,400);
 assert.equal((await f.get('A')).profile.displayName,'Arun');
});
test('registered roster is server-owned; only a legitimate representative may join; verified results credit recorded players even after name change',async()=>{
 const f=fixture();await f.profile('A','Arun');await f.profile('B','Dev');await f.profile('C','Pranav');await f.profile('D','Unused');await f.profile('E','Outsider');
 const a=await f.create('A','Royal XI'),b=await f.create('B','Thunder XI');
 await f.join('C',a.code);await f.join('D',a.code);
 const lookup=await f.req.post(f.path+'/teams/lookup').set(f.auth('A')).send({code:b.code});assert.equal(lookup.status,200);
 assert.equal(lookup.body.isMember,false);assert.equal(lookup.body.owner_id,undefined);
 const cfg={id:'career-match',teams:[{id:a.team.id,name:'Fake team',players:['Imposter']},{id:b.team.id,name:'Fake opponent',players:['Imposter']}],overs:1,playersPerSide:3,battingFirst:0,ground:'',createdAt:'2026-12-20T00:00:00Z'};
 const create=()=>f.req.post('/api/v1/matches');
 assert.equal((await create().set(f.auth('E')).send({config:cfg,representativeSide:0})).status,403);
 let snap=(await create().set(f.auth('A')).send({config:cfg,representativeSide:0})).body;
 assert.equal(snap.config.teams[0].name,'Royal XI');assert.deepEqual(snap.config.teams[0].players,['Arun','Pranav','Unused']);assert.equal(snap.player_links,undefined);
 const mp='/api/v1/matches/career-match',invite=await f.req.post(mp+'/invitations').set(f.auth('A')).send({kind:'representative',expectedVersion:snap.version});
 assert.equal((await f.req.post(mp+'/join').set(f.auth('E')).send({credential:invite.body.token})).status,403);
 snap=(await f.req.post(mp+'/join').set(f.auth('B')).send({credential:invite.body.token})).body;
 let id=0;
 async function event(user:string,command:Command){const r=await f.req.post(mp+'/events').set(f.auth(user)).send({eventId:'event'+id++,expectedVersion:snap.version,scoringEpoch:snap.scoringEpoch,command});assert.equal(r.status,200,JSON.stringify(r.body));snap=r.body}
 await event('A',{type:'start',striker:'Arun',nonStriker:'Pranav',bowler:'Dev'});
 for(const runs of [4,2,0,0,0,0])await event('A',{type:'delivery',runs});
 snap=(await f.req.post(mp+'/confirm-innings').set(f.auth('A')).send({expectedVersion:snap.version,scoringEpoch:snap.scoringEpoch})).body;
 await event('B',{type:'start',striker:'Dev',nonStriker:'Guest',bowler:'Pranav'});
 await event('B',{type:'delivery',runs:0,dismissal:'bowled'});
 await event('B',{type:'new-batter',name:'Guest 2'});await event('B',{type:'delivery',runs:0,dismissal:'bowled'});
 assert.equal(snap.scorecard.phase,'completed');
 assert.equal((await f.get('A')).stats.matches,0);
 snap=(await f.req.post(mp+'/confirm-result').set(f.auth('A')).send({expectedVersion:snap.version})).body;
 assert.equal((await f.get('C')).stats.matches,0);
 snap=(await f.req.post(mp+'/confirm-result').set(f.auth('B')).send({expectedVersion:snap.version})).body;
 assert.equal(snap.access.verified,true);
 const p=await f.get('A'),c=await f.get('C');assert.equal(p.stats.matches,1);assert.equal(p.stats.runs,6);assert.equal(p.stats.fours,1);assert.equal(p.stats.wins,1);assert.equal(c.stats.wickets,2);assert.equal(c.stats.matches,1);
 assert.equal((await f.get('D')).stats.matches,0);assert.equal((await f.get('E')).stats.matches,0);
 await f.profile('A','Arun Renamed');assert.equal((await f.get('A')).stats.runs,6);
 // A viewer must never receive the private account-to-score label mapping.
 const viewCode=await f.req.post(mp+'/invitations').set(f.auth('A')).send({kind:'viewer',expectedVersion:snap.version});
 const v=await f.req.get('/api/v1/public/matches/career-match').set('X-Viewer-Credential',viewCode.body.token);
 assert.equal(v.status,200);assert.equal(v.body.player_links,undefined);assert.equal(v.body.config,undefined);
});
test('the same registered account cannot participate on both sides',async()=>{
 const f=fixture();await f.profile('A','Arun');await f.profile('B','Dev');const a=await f.create('A','Royal XI'),b=await f.create('B','Thunder XI');await f.join('A',b.code);
 const cfg={id:'overlap-match',teams:[a.team,b.team].map(t=>({id:t.id,name:t.name,players:t.players})),overs:1,playersPerSide:2,battingFirst:0,ground:'',createdAt:'2026-12-20T00:00:00Z'};
 const m=await f.req.post('/api/v1/matches').set(f.auth('A')).send({config:cfg,representativeSide:0});assert.equal(m.status,201);
 const r=await f.req.post('/api/v1/matches/overlap-match/events').set(f.auth('A')).send({eventId:'overlap',expectedVersion:m.body.version,scoringEpoch:m.body.scoringEpoch,command:{type:'start',striker:'Arun',nonStriker:'Guest',bowler:'Arun'}});
 assert.equal(r.status,400);assert.match(r.body.error,/both teams/);
});
test('only owners can rename or remove non-owners; members can leave without exposing membership ids',async()=>{
 const f=fixture();await f.profile('A','Arun');await f.profile('B','Bala');await f.profile('C','Chetan');
 const c=await f.create('A','Royal XI'),path=f.path+'/teams/'+encodeURIComponent(c.team.id);
 await f.join('B',c.code);await f.join('C',c.code);
 assert.equal((await f.req.get(path).set(f.auth('B'))).body.members,undefined);
 assert.equal((await f.req.post(f.path+'/teams/lookup').set(f.auth('A')).send({code:c.code})).body.members,undefined);
 const detail=await f.req.get(path).set(f.auth('A'));assert.equal(detail.body.members.length,3);
 assert.equal((await f.req.post(path+'/rename').set(f.auth('B')).send({name:'Fake'})).status,403);
 assert.equal((await f.req.post(path+'/rename').set(f.auth('A')).send({name:'New XI'})).body.name,'New XI');
 assert.equal((await f.req.post(path+'/remove-member').set(f.auth('B')).send({memberId:'C'})).status,403);
 assert.equal((await f.req.post(path+'/remove-member').set(f.auth('A')).send({memberId:'A'})).status,409);
 assert.equal((await f.req.post(path+'/remove-member').set(f.auth('A')).send({memberId:'C'})).body.players.length,2);
 assert.equal((await f.req.get(path).set(f.auth('C'))).status,404);
 assert.equal((await f.req.post(path+'/leave').set(f.auth('A'))).status,409);
 assert.equal((await f.req.post(path+'/leave').set(f.auth('B'))).status,200);
 assert.equal((await f.get('B')).teams.length,0);
});

test('only owners assign squad roles and delete registered teams',async()=>{
 const f=fixture();await f.profile('A','Arjun');await f.profile('B','Kiran');
 const {team,code}=await f.create('A','Stars');await f.join('B',code);
 const path=f.path+'/teams/'+encodeURIComponent(team.id);
 const post=(u:string,action:string,body={})=>f.req.post(path+'/'+action).set(f.auth(u)).send(body);
 for(const u of ['B','C']){
  assert.equal((await post(u,'role',{memberId:'B',role:'captain'})).status,403);
  assert.equal((await post(u,'delete')).status,403);
 }
 assert.equal((await post('A','role',{memberId:'C',role:'keeper'})).status,400);
 for(const role of ['captain','keeper']){
  assert.equal((await post('A','role',{memberId:'B',role})).body[role],'Kiran');
 }
 const view=(await f.req.get(path).set(f.auth('B'))).body;
 assert.equal(view.captain,'Kiran');assert.equal(view.members,undefined);
 assert.equal((await post('A','role',{memberId:null,role:'keeper'})).body.keeper,undefined);
 assert.equal((await post('A','delete')).body.deleted,true);
 assert.equal((await f.req.get(path).set(f.auth('A'))).status,404);
});
