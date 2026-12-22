/**
 * Isolated HTTP/SSE load benchmark. Never connects to Supabase or posts to
 * a deployed server. Optional TEST_REDIS_URL must refer to a dedicated
 * local Redis database (loopback only). Test identities and data are synthetic.
 */
import assert from 'node:assert/strict';
import {randomUUID,randomInt} from 'node:crypto';
import {Agent, createServer, get, request, type ClientRequest, type Server} from 'node:http';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {buildApp} from './app.ts';
import {logger} from './logger.ts';
import {LocalRealtimeBus} from './core/realtime.ts';
import {connectRedis} from './core/redis.ts';
import type {LiveRepository,LiveMeta,SlotRow} from './modules/tournaments/service.ts';
import {scoreSummary} from './modules/tournaments/service.ts';
import {generateFixtures,createFixtureMatch,type Tournament} from '../../shared/tournament/index.ts';
import {append,derive} from '../../shared/scoring-engine/index.ts';

type Metrics = {cache:{hits:number;misses:number;coalesced:number;errors:number};realtime:{activeSubscribers:number}};
const percentiles = (samples:number[]) => {
 const a=[...samples].sort((x,y)=>x-y);
 const at=(p:number)=>Math.round((a[Math.max(0,Math.ceil(a.length*p)-1)]??0)*100)/100;
 return {p50:at(.5),p95:at(.95),p99:at(.99)};
};
const progress=(message:string)=>console.error('[load-bench] '+message);
const mb=()=>Math.round(process.memoryUsage().rss/1048576*10)/10;
const fakeRepo={get:async()=>null,list:async()=>[],create:async()=>false,save:async()=>false};
const t:Tournament={id:'bench',name:'Synthetic Pitchmate Cup',format:'league',overs:10,playersPerSide:3,ground:'Test Ground',
 createdAt:'2026-12-22T00:00:00Z',edits:{},teams:Array.from({length:8},(_,i)=>({id:'team'+i,name:'Team '+(i+1),players:['Batter 1','Batter 2','Bowler 1']}))};
const slots:SlotRow[]=generateFixtures(t).map((f,i)=>{
 let config=null,summary=null,match=null;
 if(i<10){
  let m=createFixtureMatch(t,[],f.key,0,t.createdAt);
  m=append(m,{type:'start',striker:'Batter 1',nonStriker:'Batter 2',bowler:'Bowler 1'},'start',t.createdAt);
  m=append(m,{type:'delivery',runs:4},'ball',t.createdAt);
  config=m.config;summary=scoreSummary(derive(m));match=m;
 }
 return {key:f.key,version:0,config,summary,match,scorer_id:i<10?'scorer-'+i:null,invite_hash:null,invite_expires:null};
});
const metas=new Map<string,LiveMeta>();
const rows=new Map<string,SlotRow[]>();
let metaReads=0,bundleReads=0;
const repo:LiveRepository={
 async meta(id){metaReads++;await delay(8);return metas.get(id)??null},
 async bundle(id){bundleReads++;await delay(15);const meta=metas.get(id);return meta?structuredClone({meta,slots:rows.get(id)!.map(({match,...head})=>{void match;return head})}):null},
 async slot(id,key){return structuredClone(rows.get(id)?.find(s=>s.key===key)??null)},async list(){return []},async findSource(){return null},
 async create(){return false},
 async change(c){const meta=metas.get(c.id);if(!meta||meta.revision!==c.revision)return false;
  if(c.slot){const current=rows.get(c.id)!,n=current.findIndex(s=>s.key===c.key&&s.version===c.version);if(n<0)return false;current[n]=structuredClone({...c.slot,version:c.slot.version+1})}
  if(c.bump){meta.revision++;if(c.tournament)meta.tournament=structuredClone(c.tournament);if(c.published!==undefined)meta.published=c.published}
  return true;
 }
};
function fixture(){
 const id=randomUUID();metas.set(id,{id,owner_id:'synthetic',source_id:'bench',tournament:t,published:true,revision:0});
 rows.set(id,structuredClone(slots));return id;
}
const ipBlock=randomInt(1,250);
const fakeIp=(n:number)=>'10.'+ipBlock+'.'+Math.floor(n/250)%245+'.'+(n%250+1);
function json(url:string,agent:Agent,ip:string,post?:{token:string;body:unknown}):Promise<{status:number;body:unknown;ms:number}>{
 return new Promise((resolve,reject)=>{
  const started=performance.now();
  const data=post?JSON.stringify(post.body):undefined;
  const req=request(url,{method:post?'POST':'GET',agent,headers:{'X-Forwarded-For':ip,...(post?{'Authorization':'Bearer '+post.token,'Content-Type':'application/json','Content-Length':Buffer.byteLength(data!)}:{})}},res=>{
   const chunks:Buffer[]=[];res.on('data',c=>chunks.push(Buffer.from(c)));
   res.on('error',reject);res.on('end',()=>{
    const text=Buffer.concat(chunks).toString();let body:unknown;try{body=JSON.parse(text)}catch{body=text}
    resolve({status:res.statusCode??0,body,ms:performance.now()-started});
   });
  });
  req.on('error',reject);req.setTimeout(10000,()=>req.destroy(new Error('HTTP timeout')));req.end(data);
 });
}
async function main(){
 let redisUrl=process.env.TEST_REDIS_URL;
 if(redisUrl){const u=new URL(redisUrl);assert(['redis:','rediss:'].includes(u.protocol)&&['127.0.0.1','localhost','[::1]'].includes(u.hostname),'Benchmark accepts only dedicated local Redis');redisUrl=u.href;}
 const maxClients=Number(process.env.BENCH_MAX_CLIENTS??'500');
 assert([25,50,100,250,500].includes(maxClients),'BENCH_MAX_CLIENTS must be 25, 50, 100, 250 or 500');
 const runtimes:({realtimeBus:LocalRealtimeBus}|Awaited<ReturnType<typeof connectRedis>>)[]=[];
 if(redisUrl)progress('Connecting to dedicated local Redis on port '+(new URL(redisUrl).port||'6379'));
 try{
  if(redisUrl){runtimes.push(await connectRedis(redisUrl));runtimes.push(await connectRedis(redisUrl));progress('Redis connected: two command/subscriber pairs')}
  else runtimes.push({realtimeBus:new LocalRealtimeBus()});
 }catch(error){for(const runtime of runtimes)if('close' in runtime)runtime.close();throw error}
 const servers:Server[]=[],urls:string[]=[],streams:ClientRequest[]=[];
 const agent=new Agent({keepAlive:true,maxSockets:maxClients,maxFreeSockets:maxClients});
 // Suppress successful access-log output; the benchmark does not measure log transport overhead.
 const originalInfo=logger.info;logger.info=()=>{};
 let phase='HTTP listener startup';
 try{
  for(const runtime of runtimes){
   const app=buildApp({repo:fakeRepo,authenticate:async token=>/^scorer-[0-9]$/.test(token)?token:null,pepper:'bench'.repeat(8),liveRepo:repo,readyCheck:async()=>{},
    env:{NODE_ENV:'test',ENABLE_METRICS:'true',TRUST_PROXY:'1'}},runtime);
   // Attach listeners before binding and explicitly allow a large accept backlog.
   // Open benchmark listeners only on loopback: never proxy to the deployed API.
   const server=createServer(app);servers.push(server);
   const listening=once(server,'listening');server.listen({port:0,host:'127.0.0.1',backlog:2048});await listening;
   const address=server.address();assert(address&&typeof address==='object');const url='http://127.0.0.1:'+address.port;urls.push(url);
   progress('API '+urls.length+' listening on '+url);
   let healthy=false,lastError:unknown;
   for(let attempt=0;attempt<4&&!healthy;attempt++){
    try{const check=await json(url+'/health',agent,fakeIp(urls.length));assert.equal(check.status,200);healthy=true}
    catch(error){lastError=error;if(attempt<3)await delay(150)}
   }
   if(!healthy)throw new Error('Loopback health probe failed for '+url,{cause:lastError});
   progress('API '+urls.length+' health check passed');
  }
  const metrics=async()=>await Promise.all(urls.map(async (url,i)=>(await json(url+'/metrics',agent,fakeIp(i))).body as Metrics));
  const summaries=[];
  for(const concurrency of [25,50,100,250,500].filter(n=>n<=maxClients)){
   phase='HTTP tier '+concurrency;progress(phase+' clients');
   const id=fixture();const path='/api/v1/public/tournaments/'+id;
   const before={metaReads,bundleReads};const start=performance.now();
   const cold=await Promise.all(Array.from({length:concurrency},(_,i)=>json(urls[i%urls.length]+path,agent,fakeIp(i))));
   const coldMs=performance.now()-start;const warmStart=performance.now();
   const warm=await Promise.all(Array.from({length:concurrency},(_,i)=>json(urls[i%urls.length]+path,agent,fakeIp(i))));
   const warmMs=performance.now()-warmStart;const responses=[...cold,...warm];
   const ok=responses.filter(r=>r.status===200&&typeof r.body==='object'&&r.body!==null&&'name' in r.body&&r.body.name===t.name).length;
   assert.equal(ok,responses.length,'Wrong HTTP response');
   summaries.push({concurrentClients:concurrency,requests:responses.length,successful:ok,
    coldLatencyMs:percentiles(cold.map(r=>r.ms)),warmLatencyMs:percentiles(warm.map(r=>r.ms)),
    observedRequestsPerSecond:Math.round(responses.length/((coldMs+warmMs)/1000)),visibilityReads:metaReads-before.metaReads,
    snapshotLoads:bundleReads-before.bundleReads,rssMb:mb()});
  }
  // Ten independent synthetic fixtures, one assigned scorer each, and
  // 100 spectator requests per round. Replays use an identical event ID.
  phase='Mixed scoring and spectator traffic';progress(phase);
  const mixedId=fixture(),keys=rows.get(mixedId)!.slice(0,10).map(s=>s.key);
  const writeMs:number[]=[],readMs:number[]=[];let writeOk=0,readOk=0,duplicateOk=0;
  for(let round=0;round<5;round++){
   const writes=keys.map((key,i)=>json(urls[i%urls.length]+'/api/v1/live-tournaments/'+mixedId+'/fixtures/'+key+'/events',agent,fakeIp(1000+i),
    {token:'scorer-'+i,body:{version:round,eventId:'mixed-'+round,command:{type:'delivery',runs:1}}}));
   const reads=Array.from({length:100},(_,i)=>json(urls[i%urls.length]+'/api/v1/public/tournaments/'+mixedId,agent,fakeIp(i)));
   const [w,r]=await Promise.all([Promise.all(writes),Promise.all(reads)]);
   assert.ok(w.every(x=>x.status===200),JSON.stringify(w.filter(x=>x.status!==200)));
   assert.ok(r.every(x=>x.status===200));writeOk+=w.length;readOk+=r.length;writeMs.push(...w.map(x=>x.ms));readMs.push(...r.map(x=>x.ms));
  }
  for(let i=0;i<keys.length;i++){
   const replay=await json(urls[(i+1)%urls.length]+'/api/v1/live-tournaments/'+mixedId+'/fixtures/'+keys[i]+'/events',agent,fakeIp(1000+i),
    {token:'scorer-'+i,body:{version:4,eventId:'mixed-4',command:{type:'delivery',runs:1}}});
   assert.equal(replay.status,200);duplicateOk++;
  }
  const final=rows.get(mixedId)!.slice(0,10);
  assert.ok(final.every(s=>s.version===5&&s.summary?.innings[0].runs===9&&s.match?.events.length===7),'Duplicate or missing score');
  const mixed={simultaneousScorers:10,spectatorsPerRound:100,successfulScoreWrites:writeOk,successfulSpectatorReads:readOk,
   duplicateRetriesSafelyHandled:duplicateOk,scoringLatencyMs:percentiles(writeMs),spectatorLatencyMs:percentiles(readMs),finalScoresCorrect:true};
  // Hold up to 500 real HTTP SSE connections on one tournament, split across backends if using Redis.
  const id=fixture(),count=maxClients,eventCount=20,topic='tournament:'+id;
  phase='SSE connection setup';progress(phase+' ('+count+' persistent connections)');
  const received:number[]=Array(count).fill(0),latencies:number[]=[];
  // Establish persistent streams in small waves to avoid exhausting the TCP
  // handshake backlog on Windows. All streams stay open for the fanout test.
  for(let offset=0;offset<count;offset+=25){
   await Promise.all(Array.from({length:Math.min(25,count-offset)},(_,j)=>new Promise<void>((resolve,reject)=>{
   const i=offset+j;
   let pending='';let ready=false;const req=get(urls[i%urls.length]+'/api/v1/public/tournaments/'+id+'/stream',
    {agent:false,headers:{'X-Forwarded-For':fakeIp(i)}},res=>{
    if(res.statusCode!==200){reject(new Error('SSE status '+res.statusCode));res.resume();return}
    res.setEncoding('utf8');res.on('data',(chunk:string)=>{
     pending+=chunk;let n:number;while((n=pending.indexOf('\n\n'))>=0){
      const frame=pending.slice(0,n);pending=pending.slice(n+2);
      if(!ready&&frame.includes('event: ready')){ready=true;resolve()}
      if(frame.includes('event: update')){const line=frame.split('\n').find(l=>l.startsWith('data: '));if(line){const d=JSON.parse(line.slice(6));if(typeof d.sentAt==='number'){received[i]++;latencies.push(performance.now()-d.sentAt)}}}
     }
    });res.on('error',e=>{if(!ready)reject(e)});
   });streams.push(req);req.on('error',e=>{if(!ready)reject(e)});
   req.setTimeout(10000,()=>{if(!ready)req.destroy(new Error('SSE handshake timeout'))});
  })));
   if((offset+25)%100===0||offset+25>=count)progress('SSE connected '+Math.min(offset+25,count)+'/'+count);
  }
  phase='SSE delivery';progress(phase);
  const active=(await metrics()).reduce((n,m)=>n+m.realtime.activeSubscribers,0);assert.equal(active,count);
  for(let i=0;i<eventCount;i++){runtimes[0].realtimeBus.publish(topic,'update',{version:i+1,sentAt:performance.now()});await delay(20)}
  const deadline=performance.now()+10000;
  while(received.some(n=>n<eventCount)&&performance.now()<deadline)await delay(25);
  const sse={connections:active,updates:eventCount,expectedDeliveries:count*eventCount,received:received.reduce((a,b)=>a+b,0),
   clientsReceivingEveryUpdate:received.filter(n=>n===eventCount).length,latencyMs:percentiles(latencies),rssMb:mb()};
  assert.equal(sse.received,sse.expectedDeliveries);assert.equal(sse.clientsReceivingEveryUpdate,count);
  for(const req of streams)req.destroy();
  const cleanupDeadline=performance.now()+3000;let remaining=count;
  while(remaining&&performance.now()<cleanupDeadline){await delay(20);remaining=(await metrics()).reduce((n,m)=>n+m.realtime.activeSubscribers,0)}
  assert.equal(remaining,0,'SSE subscription leak');
  // All requests appear from one shared internet IP; keep the production limiter enabled.
  phase='Shared-IP rate limit';progress(phase);
  const path='/api/v1/public/tournaments/'+fixture();const sameIp=fakeIp(60000);
  const codes:Record<number,number>={};for(let start=0;start<260;start+=20){
   const batch=await Promise.all(Array.from({length:Math.min(20,260-start)},(_,i)=>json(urls[(start+i)%urls.length]+path,agent,sameIp)));
   for(const r of batch)codes[r.status]=(codes[r.status]??0)+1;
  }
  assert.equal(codes[200],240);assert.equal(codes[429],20);
  console.log(JSON.stringify({node:process.version,mode:redisUrl?'local-redis-two-api-instances':'single-api-memory-cache',
   dataSource:'synthetic repositories; 8ms visibility and 15ms snapshot latency; no Supabase or production traffic',
   httpTiers:summaries,mixed,sse:{...sse,subscriptionsAfterDisconnect:remaining},sameIpRequests:260,sameIpStatusCounts:codes,cacheStats:(await metrics()).map(m=>m.cache)},null,2));
 }catch(error){throw new Error('Benchmark failed during '+phase,{cause:error})}finally{
  logger.info=originalInfo;
  for(const r of streams)r.destroy();agent.destroy();
  for(const server of servers){server.closeAllConnections();if(server.listening)await new Promise<void>(resolve=>server.close(()=>resolve()))}
  for(const r of runtimes)if('close' in r&&typeof r.close==='function')r.close();
 }
}
main().catch(error=>{console.error(error);process.exitCode=1});
