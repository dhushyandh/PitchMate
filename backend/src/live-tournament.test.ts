import {test} from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {buildApp} from './app.ts';
import type {MatchRepository} from './collaboration.ts';
import type {LiveRepository,LiveMeta,SlotRow,Change} from './live-tournament.ts';
import {generateFixtures,createFixtureMatch,type Tournament} from '../../shared/tournament/index.ts';
import {append,type Match,type Command} from '../../shared/scoring-engine/index.ts';
import type {LiveListItem} from '../../shared/live-tournament/types.ts';

function memory(cricketRepo?:import('./modules/players/service.ts').CricketRepository){
 const metas=new Map<string,LiveMeta>(),slots=new Map<string,SlotRow[]>();
 const copy=<T>(x:T):T=>structuredClone(x);
 const repo:LiveRepository={
  async meta(id){return metas.has(id)?copy(metas.get(id)!):null},
  async bundle(id){const meta=metas.get(id);return meta?copy({meta,slots:slots.get(id)!.map(({match,...rest})=>{void match;return rest})}):null},
  async slot(id,k){const slot=slots.get(id)?.find(s=>s.key===k);return slot?copy(slot):null},
  async list(user,offset){return [...metas.values()].filter(m=>m.owner_id===user||slots.get(m.id)?.some(s=>s.scorer_id===user)).slice(offset,offset+50).map((m):LiveListItem=>({id:m.id,sourceId:m.source_id,name:m.tournament.name,format:m.tournament.format,squadCount:m.tournament.teams.length,public:m.published,role:m.owner_id===user?'owner':'scorer'}))},
  async findSource(user,source){return [...metas.values()].find(m=>m.owner_id===user&&m.source_id===source)?.id??null},
  async discover(offset){return [...metas.values()].filter(m=>m.published&&'listed' in m.tournament&&m.tournament.listed).slice(offset,offset+25).map(m=>({id:m.id,name:m.tournament.name,format:m.tournament.format,overs:m.tournament.overs,ground:m.tournament.ground,phase:m.tournament.phase??'live',count:m.tournament.teams.length}))},
  async schedule(id,rev,t,keys){
   const meta=metas.get(id);if(!meta||meta.revision!==rev)return false;
   meta.tournament=copy(t);meta.revision++;
   slots.set(id,keys.map(key=>({key,version:0,config:null,match:null,summary:null,scorer_id:null,invite_hash:null,invite_expires:null})));
   return true;
  },
  async create(meta,rows){if([...metas.values()].some(m=>m.owner_id===meta.owner_id&&m.source_id===meta.source_id))return false;metas.set(meta.id,copy(meta));slots.set(meta.id,copy(rows));return true},
  async change(c:Change){const meta=metas.get(c.id);if(!meta||meta.revision!==c.revision)return false;if(c.slot){const rows=slots.get(c.id)!,n=rows.findIndex(s=>s.key===c.key&&s.version===c.version);if(n<0)return false;rows[n]=copy({...c.slot,version:rows[n].version+1})}if(c.bump){meta.revision++;if(c.tournament)meta.tournament=copy(c.tournament);if(c.published!==undefined)meta.published=c.published}return true}
 };
 const matchRepo:MatchRepository={async get(){return null},async list(){return []},async create(){return false},async save(){return false}};
 const app=buildApp({repo:matchRepo,liveRepo:repo,cricketRepo,authenticate:async token=>['owner','scorer','other'].includes(token)?token:null,pepper:'p'.repeat(32)});
 return {repo,app,slots,metas};
}
const auth=(u='owner')=>({Authorization:'Bearer '+u});
const base='/api/v1/live-tournaments';
function tour(format:Tournament['format']='league',count=4):Tournament{return {id:'cup',name:'Sunday Cup',format,teams:Array.from({length:count},(_,n)=>({id:'t'+n,name:'Squad '+n,players:['Arun','Ravi']})),overs:1,playersPerSide:2,ground:'Oval',createdAt:'2026-12-21T10:00:00Z',edits:{}}}
async function publish(app:ReturnType<typeof buildApp>,t=tour(),matches:Match[]=[]){const r=await request(app).post(base).set(auth()).send({tournament:t,matches});assert.equal(r.status,201,JSON.stringify(r.body));return r.body}
const fixturePath=(id:string,k:string)=>base+'/'+id+'/fixtures/'+k;
test('public tournament publication is explicit, idempotent and read-only; private metadata never leaks',async()=>{
 const {app}=memory(),t=tour();assert.equal((await request(app).post(base).send({tournament:t,matches:[]})).status,401);
 const d=await publish(app,t),d2=await publish(app,{...t,name:'Not an overwrite'});
 assert.equal(d.id,d2.id);assert.equal(d2.tournament.name,t.name);
 assert.equal((await request(app).get(base+'/'+d.id).set(auth('other'))).status,404);
 const p='/api/v1/public/tournaments/'+d.id,r=await request(app).get(p);
 assert.equal(r.status,200);assert.equal(r.body.name,t.name);assert.equal(r.body.fixtures.length,6);assert.ok(!JSON.stringify(r.body).includes('owner_id'));assert.ok(!JSON.stringify(r.body).includes('invite_hash'));assert.ok(!JSON.stringify(r.body).includes('"players"'));assert.equal(r.headers['cache-control'],'no-store');
 assert.equal((await request(app).get('/tournament/'+d.id)).status,200);assert.match((await request(app).get('/tournament/assets/tournament.js')).text,/textContent/);
 assert.equal((await request(app).post(base+'/'+d.id+'/visibility').set(auth('other')).send({revision:d.revision,published:false})).status,403);
 assert.equal((await request(app).post(base+'/'+d.id+'/visibility').set(auth()).send({revision:d.revision,published:false})).status,400);
 assert.equal((await request(app).get(p)).status,200);
});
test('single-use fixture invitations, owner controls, separate fixture permissions and CAS',async()=>{
 const {app}=memory(),d=await publish(app),[f,g]=d.fixtures;
 const p=fixturePath(d.id,f.key),q=fixturePath(d.id,g.key);
 assert.equal((await request(app).post(p+'/invite').set(auth('other'))).status,403);
 const inv=await request(app).post(p+'/invite').set(auth());assert.equal(inv.status,200);assert.match(inv.body.code,/^[A-F0-9]{16}$/);
 assert.equal((await request(app).post(p+'/join').set(auth('scorer')).send({code:inv.body.code})).status,200);
 assert.equal((await request(app).post(p+'/join').set(auth('other')).send({code:inv.body.code})).status,404);
 assert.equal((await request(app).post(q+'/start').set(auth('scorer')).send({version:g.version,battingFirst:0})).status,403);
 assert.equal((await request(app).post(p+'/start').set(auth()).send({version:2,battingFirst:0})).status,403);
 const start=await request(app).post(p+'/start').set(auth('scorer')).send({version:2,battingFirst:0});assert.equal(start.status,200,JSON.stringify(start.body));
 assert.equal((await request(app).get(base).set(auth('scorer'))).body[0].role,'scorer');
 const c={version:start.body.version,eventId:'e1',command:{type:'start',striker:'Arun',nonStriker:'Ravi',bowler:'Alex'}};
 assert.equal((await request(app).post(p+'/events').set(auth('other')).send(c)).status,403);
 const e=await request(app).post(p+'/events').set(auth('scorer')).send(c);assert.equal(e.status,200);
 assert.equal((await request(app).post(p+'/events').set(auth('scorer')).send(c)).body.version,e.body.version);
 assert.equal((await request(app).post(p+'/events').set(auth('scorer')).send({...c,eventId:'e2',command:{type:'delivery',runs:4}})).status,409);
 assert.equal((await request(app).post(p+'/revoke').set(auth()).send({})).status,200);
 assert.equal((await request(app).get(p+'/match').set(auth('scorer'))).status,404);
 assert.equal((await request(app).post(p+'/events').set(auth('scorer')).send({...c,version:e.body.version+1,eventId:'ball',command:{type:'delivery',runs:4}})).status,403);
 assert.equal((await request(app).get(base).set(auth('scorer'))).body.length,0);
 assert.equal((await request(app).get(p+'/match').set(auth())).body.canScore,true);
});
test('independent fixtures score concurrently and public scores, points and leaders update from events',async()=>{
 const {app}=memory(),t=tour('league',4),d=await publish(app,t),[f,g]=d.fixtures;
 const p=fixturePath(d.id,f.key),q=fixturePath(d.id,g.key),start=async(path:string)=>{const r=await request(app).post(path+'/start').set(auth()).send({version:0,battingFirst:0});assert.equal(r.status,200,JSON.stringify(r.body));return r.body};
 const a=await start(p),b=await start(q),cmd={type:'start',striker:'Arun',nonStriker:'Ravi',bowler:'Alex'};
 const send=(path:string,version:number,eventId:string,command:Command)=>request(app).post(path+'/events').set(auth()).send({version,eventId,command});
 const [r,s]=await Promise.all([send(p,a.version,'s1',cmd as Command),send(q,b.version,'s2',cmd as Command)]);assert.equal(r.status,200);assert.equal(s.status,200);
 const [x,y]=await Promise.all([send(p,r.body.version,'ball1',{type:'delivery',runs:4}),send(q,s.body.version,'ball2',{type:'delivery',runs:2})]);assert.equal(x.status,200);assert.equal(y.status,200);
 let publicData=(await request(app).get('/api/v1/public/tournaments/'+d.id)).body;assert.equal(publicData.fixtures[0].score.innings[0].runs,4);assert.equal(publicData.fixtures[1].score.innings[0].runs,2);assert.deepEqual(publicData.fixtures[0].score.innings[0].history,[]);
 let v=x.body.version;for(const [i,c] of ([{type:'delivery',runs:0,dismissal:'bowled'},{type:'start',striker:'Alex',nonStriker:'Mani',bowler:'Arun'},{type:'delivery',runs:6}] as Command[]).entries()){const r=await send(p,v,'f'+i,c);assert.equal(r.status,200,JSON.stringify(r.body));v=r.body.version}
 publicData=(await request(app).get('/api/v1/public/tournaments/'+d.id)).body;assert.equal(publicData.completed,1);assert.equal(publicData.table[0].points,2);assert.ok(publicData.leaders.some((p:{runs:number})=>p.runs===6));
 const undo=await request(app).post(p+'/undo').set(auth()).send({version:v,targetEventId:'f2'});assert.equal(undo.status,200);
 assert.equal((await request(app).get('/api/v1/public/tournaments/'+d.id)).body.completed,0);
});
test('invalid imported scorecards are refused, completed fixture snapshots can be published and cannot be replaced',async()=>{
 const {app}=memory(),t=tour('league',2),f=generateFixtures(t)[0];let m=createFixtureMatch(t,[],f.key,0,'now');
 m=append(m,{type:'start',striker:'Arun',nonStriker:'Ravi',bowler:'Alex'},'start','now');
 m=append(m,{type:'delivery',runs:4},'ball','now');
 const bad={...m,config:{...m.config,overs:2}};assert.equal((await request(app).post(base).set(auth()).send({tournament:t,matches:[bad]})).status,409);
 const d=await publish(app,t,[m]);const copy=await publish(app,t,[]);assert.equal(d.id,copy.id);assert.equal(copy.fixtures[0].score.innings[0].runs,4);
});
test('a qualifying scorecard is locked once the final has been created',async()=>{
 const {app}=memory(),t=tour('league-final',2),f=generateFixtures(t)[0];let m=createFixtureMatch(t,[],f.key,0,'now');
 const commands:Command[]=[{type:'start',striker:'Arun',nonStriker:'Ravi',bowler:'Alex'},{type:'delivery',runs:4},{type:'delivery',runs:0,dismissal:'bowled'},{type:'start',striker:'Alex',nonStriker:'Mani',bowler:'Arun'},{type:'delivery',runs:6}];
 commands.forEach((c,i)=>{m=append(m,c,'e'+i,'now')});
 const d=await publish(app,t,[m]),final=d.fixtures.at(-1),p=fixturePath(d.id,f.key);assert.equal(final.status,'ready');
 assert.equal((await request(app).post(fixturePath(d.id,final.key)+'/start').set(auth()).send({version:0,battingFirst:0})).status,200);
 assert.equal((await request(app).get(p+'/match').set(auth())).body.canUndo,false);
 assert.equal((await request(app).post(p+'/undo').set(auth()).send({version:0,targetEventId:'e4'})).status,409);
});

test('16 squads publish 124 games and expose the playoff path without private squad data',async()=>{
 const {app}=memory(),d=await publish(app,tour('league-playoffs',16));
 assert.equal(d.fixtures.length,124);
 const r=await request(app).get('/api/v1/public/tournaments/'+d.id).expect(200);
 assert.deepEqual(r.body.fixtures.slice(-4).map((f:{teams:string[]})=>f.teams),[
  ['League #1','League #2'],['League #3','League #4'],['Loser of Q1','Winner of E1'],['Winner of Q1','Winner of Q2']
 ]);
 assert.ok(!JSON.stringify(r.body).includes('"players"'));
});

test('only qualified fixtures can start online and their prerequisites lock',async()=>{
 const {app}=memory(),t=tour('league-playoffs');
 for(const f of generateFixtures(t).slice(0,-4))t.edits[f.key]={noResult:true};
 const d=await publish(app,t);
 const start=(key:string)=>request(app).post(fixturePath(d.id,key)+'/start').set(auth()).send({version:0,battingFirst:0});
 assert.ok([400,409].includes((await start('Q2')).status));
 assert.ok([400,409].includes((await start('F1')).status));
 await start('Q1').expect(200);
 await start('E1').expect(200);
 await request(app).post(fixturePath(d.id,'L1-1')+'/configure').set(auth()).send({kind:'clear-result',version:0}).expect(409);
});

test('only the owner may swap seeds, pause, disqualify, resume or cancel and stale actions fail',async()=>{
 const {app}=memory(),d=await publish(app,tour('league-semis'));
 const url=base+'/'+d.id,control=(body:object,user='owner')=>request(app).post(url+'/manage').set(auth(user)).send(body);
 const pause={kind:'pause',reason:'Rain break',revision:0};
 await control(pause,'other').expect(403);
 await control({kind:'swap',a:'t0',b:'t1',revision:0}).expect(200);
 await control(pause).expect(409);
 const path=fixturePath(d.id,'L1-1');
 await request(app).post(path+'/start').set(auth()).send({version:0,battingFirst:0}).expect(200);
 await control({...pause,revision:2}).expect(200);
 const event={version:1,eventId:'x1',command:{type:'start',striker:'Arun',nonStriker:'Ravi',bowler:'Ravi'}};
 const send=()=>request(app).post(path+'/events').set(auth()).send(event);
 await send().expect(409);
 await control({kind:'resume',revision:3}).expect(200);
 await send().expect(200);
 await control({kind:'disqualify',revision:4,team:'t1',reason:'Conduct breach'}).expect(200);
 await send().expect(409);
 await control({kind:'cancel',revision:5,reason:'Severe weather'}).expect(200);
 await control({kind:'resume',revision:6}).expect(409);
 const pub=await request(app).get('/api/v1/public/tournaments/'+d.id).expect(200);
 assert.equal(pub.body.phase,'cancelled');assert.ok(!JSON.stringify(pub.body).includes('Conduct breach'));
 assert.equal(pub.body.table.at(-1).disqualified,true);
});

test('registered owners submit real members, organizer reviews privately and closes registration once',async()=>{
 const a='10000000-0000-4000-8000-000000000001',b='20000000-0000-4000-8000-000000000001';
 const ids=(id:string)=>[id===a?'other':'scorer',...Array.from({length:10},(_,n)=>id+'-'+n)];
 const clubs={
  async getTeam(id:string){return {id,name:id===a?'Knights':'Royals',owner_id:ids(id)[0],captain_id:ids(id)[0],keeper_id:ids(id)[1]}},
  async roster(id:string){return ids(id).map((userId,i)=>({userId,displayName:'Player '+i,role:'Batter'}))}
 } as unknown as import('./modules/players/service.ts').CricketRepository;
 const {app}=memory(clubs);
 const created=await request(app).post(base+'/open').set(auth()).send({name:'Cup',ground:'Park',format:'league',overs:5}).expect(201);
 const url=base+'/'+created.body.id;
 const submit=(id:string,players=ids(id))=>request(app).post(url+'/apply').set(auth(ids(id)[0])).send({team:'club:'+id,players});
 const act=(kind:string,revision:number,id?:string)=>request(app).post(url+'/manage').set(auth()).send({kind,revision,team:id?'club:'+id:undefined});
 await submit(a,ids(a).slice(1)).expect(400);
 await submit(a).expect(200);await submit(a).expect(409);
 await act('approve',1,a).expect(200);
 await submit(b).expect(200);
 await act('close',3).expect(409);
 const pub=await request(app).get('/api/v1/public/tournaments/'+created.body.id).expect(200);
 assert.ok(!JSON.stringify(pub.body).includes('Player 0'));
 assert.equal(pub.body.squadCount,1);
 await act('approve',3,b).expect(200);
 const schedule=await act('close',4).expect(200);
 assert.equal(schedule.body.fixtures.length,1);
 assert.equal(schedule.body.tournament.teams[0].roles['Player 0'],'Batter');
 assert.equal(schedule.body.fixtures[0].canScore,false);
 await submit(b).expect(409);
 await act('start',5).expect(200);
 await request(app).post(fixturePath(created.body.id,'L1-1')+'/start').set(auth()).send({version:0,battingFirst:0}).expect(200);
});

test('published tournaments stay discoverable after a rejected hide request',async()=>{
 const {app}=memory();
 const old=await publish(app);
 const directory='/api/v1/public/tournaments';
 await request(app).get(directory+'/'+old.id).expect(200);
 assert.ok((await request(app).get(directory).expect(200)).body.some((row:{id:string})=>row.id===old.id));
 const event=await request(app).post(base+'/open').set(auth()).send({name:'Summer league',ground:'Oval',format:'league-semis',overs:10}).expect(201);
 const listing=await request(app).get(directory).expect(200);
 assert.equal(listing.body.length,2);assert.equal(listing.body[1].id,event.body.id);
 await request(app).post(base+'/'+event.body.id+'/visibility').set(auth()).send({published:false,revision:0}).expect(400);
 assert.ok((await request(app).get(directory).expect(200)).body.some((row:{id:string})=>row.id===old.id));
 await request(app).get(directory+'/'+event.body.id).expect(200);
});
