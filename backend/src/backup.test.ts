import {test} from 'node:test';
import assert from 'node:assert/strict';
import request,{type Response} from 'supertest';
import {buildApp} from './app.ts';
import {type BackupRepository} from './backup.ts';
import {type BackupRecord,type BackupItem} from '../../shared/backup/types.ts';
import {type MatchRepository,type Row} from './collaboration.ts';

const mkTeam=(name:string):BackupRecord=>({kind:'team',team:{id:'squad',name,players:['Arun','Kumar']}});
function fixture(){
 const backups=new Map<string,BackupItem>(),matches=new Map<string,Row>();
 const key=(u:string,k:string)=>u+'|'+k;
 const backupRepo:BackupRepository={
  async list(user,after,limit){return [...backups.entries()].filter(([k,v])=>k.startsWith(user+'|')&&(!after||v.key>after)).map(([,x])=>({key:x.key,version:x.version,updatedAt:x.updatedAt})).sort((a,b)=>a.key.localeCompare(b.key)).slice(0,limit)},
  async get(user,k){return backups.get(key(user,k))??null},
  async create(user,k,record){if(backups.has(key(user,k)))return false;backups.set(key(user,k),{key:k,version:1,record,updatedAt:'2026-12-21'});return true},
  async save(user,k,version,record){const old=backups.get(key(user,k));if(old?.version!==version)return null;const row={key:k,version:version+1,record,updatedAt:'2026-12-21'};backups.set(key(user,k),row);return row}
 };
 const repo:MatchRepository={async get(id){return matches.get(id)??null},async list(){return []},async create(r){if(matches.has(r.id))return false;matches.set(r.id,r);return true},async save(r,v){if(matches.get(r.id)?.version!==v)return false;matches.set(r.id,r);return true}};
 return {app:buildApp({repo,backupRepo,authenticate:async token=>['A','B'].includes(token)?token:null,pepper:'p'.repeat(32)}),backups};
}
const auth=(u='A')=>({Authorization:'Bearer '+u});
const path='/api/v1/backups/team%3Asquad';
test('private backups require auth, isolate users and reject forged keys',async()=>{
 const {app}=fixture();assert.equal((await request(app).get('/api/v1/backups')).status,401);
 const r=await request(app).put(path).set(auth()).send({record:mkTeam('Kings'),expectedVersion:0});assert.equal(r.status,200);assert.equal(r.body.version,1);
 assert.equal((await request(app).get(path).set(auth('B'))).status,404);
 assert.equal((await request(app).get('/api/v1/backups').set(auth('B'))).body.items.length,0);
 assert.equal((await request(app).put('/api/v1/backups/team%3Aother').set(auth()).send({record:mkTeam('Kings'),expectedVersion:0})).status,400);
 assert.equal((await request(app).put(path).set(auth()).send({record:mkTeam('Kings'),expectedVersion:0,userId:'B'})).status,400);
 assert.equal((await request(app).put(path).set(auth('B')).send({record:mkTeam('Others'),expectedVersion:0})).status,200);
 assert.equal((await request(app).get(path).set(auth())).body.record.team.name,'Kings');
});
test('retry is idempotent, concurrent stale writes cannot overwrite, listing is metadata only',async()=>{
 const {app}=fixture(),rec=mkTeam('Kings');await request(app).put(path).set(auth()).send({record:rec,expectedVersion:0});
 const retry=await request(app).put(path).set(auth()).send({record:rec,expectedVersion:0});assert.equal(retry.body.version,1);
 const [a,b]=await Promise.all([request(app).put(path).set(auth()).send({record:mkTeam('A'),expectedVersion:1}),request(app).put(path).set(auth()).send({record:mkTeam('B'),expectedVersion:1})]);
 assert.deepEqual([a.status,b.status].sort(),[200,409]);
 const heads=await request(app).get('/api/v1/backups').set(auth());assert.equal(heads.body.items[0].version,2);assert.equal('record' in heads.body.items[0],false);
 assert.equal(heads.headers['cache-control'],'no-store');
});
test('paginated manifest never returns duplicate keys or other account items',async()=>{
 const {app,backups}=fixture();
 for(let n=0;n<103;n++){const id='team:'+String(n).padStart(3,'0');backups.set('A|'+id,{key:id,version:1,record:mkTeam('Example'),updatedAt:'2026-12-21'})}
 backups.set('B|team:private',{key:'team:private',version:1,record:mkTeam('Private'),updatedAt:'2026-12-21'});
 const keys:string[]=[];let next:string|null=null;
 do{const page:Response=await request(app).get('/api/v1/backups'+(next?'?after='+encodeURIComponent(next):'')).set(auth());assert.equal(page.status,200);keys.push(...page.body.items.map((x:{key:string})=>x.key));next=page.body.next}while(next);
 assert.equal(keys.length,103);assert.equal(new Set(keys).size,103);assert.ok(!keys.includes('team:private'));
});
test('invalid local histories and repeated events cannot enter backups; local-only commands remain supported',async()=>{
 const {app}=fixture(),config={id:'local',teams:[{id:'ours',name:'Kings',players:['A','B']},{id:'theirs',name:'XI',players:[]}],overs:1,playersPerSide:3,battingFirst:0,ground:'',createdAt:'2026-12-21',battingOnly:true};
 const p='/api/v1/backups/match%3Alocal';
 const start={id:'s',at:'now',type:'start',striker:'A',nonStriker:'B',bowler:'C'};
 const balls=Array.from({length:6},(_,n)=>({id:'b'+n,at:'now',type:'delivery',runs:1}));
 const result={id:'end',at:'now',type:'record-opponent',runs:5};
 const put=(events:unknown[])=>request(app).put(p).set(auth()).send({record:{kind:'match',match:{config,events}},expectedVersion:0});
 assert.equal((await put([{type:'delivery',id:'x',at:'now',runs:1}])).status,400);
 assert.equal((await put([start,start])).status,400);
 assert.equal((await put([start,...balls,result])).status,200);
});
test('browser viewer page contains no credentials, and only a viewer invitation can read scores',async()=>{
 const {app}=fixture();const cfg={id:'demo-watch',teams:[{id:'a',name:'Kings',players:[]},{id:'b',name:'XI',players:[]}],overs:2,playersPerSide:3,battingFirst:0,ground:'',createdAt:'2026-12-21'};
 const created=await request(app).post('/api/v1/matches').set(auth()).send({config:cfg,representativeSide:0});assert.equal(created.status,201);
 const invite=await request(app).post('/api/v1/matches/demo-watch/invitations').set(auth()).send({kind:'viewer',expectedVersion:0});assert.equal(invite.status,201);
 const page=await request(app).get('/watch/demo-watch');assert.equal(page.status,200);assert.match(page.text,/Live scorecard/);assert.ok(!page.text.includes(invite.body.token));assert.equal(page.headers['referrer-policy'],'no-referrer');
 assert.equal((await request(app).get('/watch/assets/watch.js')).status,200);
 assert.equal((await request(app).get('/api/v1/public/matches/demo-watch')).status,400);
 const view=await request(app).get('/api/v1/public/matches/demo-watch').set('X-Viewer-Credential',invite.body.token);assert.equal(view.status,200);assert.equal(view.body.teams[0].name,'Kings');assert.equal('owner_id' in view.body,false);
 assert.equal((await request(app).post('/api/v1/matches/demo-watch/events').set('X-Viewer-Credential',invite.body.token).send({})).status,401);
});
test('authenticated backup accepts a match payload larger than the standard 64 KB API limit',async()=>{
 const {app}=fixture(),config={id:'large',teams:[{id:'ours',name:'Kings',players:[]},{id:'theirs',name:'XI',players:[]}],overs:100,playersPerSide:3,battingFirst:0,ground:'',createdAt:'2026-12-21'};
 const events:unknown[]=[{id:'start',at:'2026-12-21T00:00:00Z',type:'start',striker:'A',nonStriker:'B',bowler:'C'}];
 for(let n=0;n<600;n++){
  if(n&&n%6===0)events.push({id:'bowler'+n,at:'2026-12-21T00:00:00Z',type:'new-bowler',name:(n/6)%2?'D':'C'});
  events.push({id:'event'+n+'x'.repeat(80),at:'2026-12-21T00:00:00Z',type:'delivery',runs:1});
 }
 const body={expectedVersion:0,record:{kind:'match',match:{config,events}}};
 assert.ok(JSON.stringify(body).length>65536);
 assert.equal((await request(app).put('/api/v1/backups/match%3Alarge').send(body)).status,401);
 const r=await request(app).put('/api/v1/backups/match%3Alarge').set(auth()).send(body);assert.equal(r.status,200);
 assert.equal(r.body.record.match.events.length,events.length);
});
test('personal tournament backup validates rules, fixture edits and account isolation',async()=>{
 const {app}=fixture(),t={id:'cup',name:'Cup',format:'league',teams:[{id:'a',name:'A',players:[]},{id:'b',name:'B',players:[]}],overs:2,playersPerSide:3,ground:'Oval',createdAt:'now',edits:{'L1-1':{date:'2026-12-22',time:'10:00'}}};
 const p='/api/v1/backups/tournament%3Acup',put=(tournament:unknown)=>request(app).put(p).set(auth()).send({record:{kind:'tournament',tournament},expectedVersion:0});
 assert.equal((await put({...t,teams:[t.teams[0],t.teams[0]]})).status,400);
 assert.equal((await put({...t,edits:{oops:{noResult:true}}})).status,400);
 assert.equal((await put(t)).status,200);assert.equal((await request(app).get(p).set(auth('B'))).status,404);
 assert.deepEqual((await request(app).get(p).set(auth())).body.record.tournament,t);
});
