import {ABSOLUTE_MAX_FIXTURES} from '../../../../shared/tournament/limits.ts';
import {registrationState,snapshot,transition,visibleTournament,check,type Stored,type openSchema,type applySchema,type controlSchema} from './control.ts';
import type {Cricket} from '../players/service.ts';
import {createHmac,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {z} from 'zod';
import {ApiError} from '../matches/service.ts';
import {commandSchema,idSchema,sideSchema,versionSchema} from '../../schemas.ts';
import {localMatchSchema,tournamentSchema} from '../backups/service.ts';
import {append,derive,undo,type Match,type ScoreState,type Command,type Side,type Event} from '../../../../shared/scoring-engine/index.ts';
import {slotLabel,createFixtureMatch,generateFixtures,hasDependentMatch,tournamentView,updateFixture,validateTournament,type FixtureEdit,type FixtureView,type Tournament} from '../../../../shared/tournament/index.ts';
import {canonicalJson} from '../../../../shared/backup/types.ts';
import {formatTeamSummary, isActiveSpectatorPhase, type LiveMatchCard, type LiveMatchesPage, type NativeSpectatorSnapshot} from '../../../../shared/cricket/spectator.ts';
import type {FixtureInvite,LiveListItem,LiveMatch,LiveTournamentDetail,PublicTournament} from '../../../../shared/live-tournament/types.ts';

export type LiveMeta={id:string;owner_id:string;source_id:string;tournament:Tournament;published:boolean;revision:number};
export type SlotHead={key:string;version:number;config:Match['config']|null;summary:ScoreState|null;scorer_id:string|null;invite_hash:string|null;invite_expires:string|null};
export type SlotRow=SlotHead&{match:Match|null};
export type LiveBundle={meta:LiveMeta;slots:SlotHead[]};
export type Change={id:string;revision:number;key?:string;version?:number;slot?:SlotRow;tournament?:Tournament;published?:boolean;bump:boolean;delta?:{actor:string;event?:Event;undo?:string}};
export interface LiveRepository{
 liveFeed?(q:string,format:string,offset:number,limit:number):Promise<Array<{
  tid:string; title:string; format:Tournament['format']; fixture:string; mid:string; ground:string;
  overs:number; team_a:string; team_b:string; score:ScoreState; started:string;
 }>>;
 schedule?(id:string,revision:number,t:Tournament,keys:string[]):Promise<boolean>;
 discover?(offset:number):Promise<import('../../../../shared/live-tournament/types.ts').Listing[]>;
 meta(id:string):Promise<LiveMeta|null>;
 bundle(id:string):Promise<LiveBundle|null>;
 slot(id:string,key:string):Promise<SlotRow|null>;
 list(user:string,offset:number):Promise<LiveListItem[]>;
 findSource(user:string,source:string):Promise<string|null>;
 create(meta:LiveMeta,slots:SlotRow[]):Promise<boolean>;
 change(change:Change):Promise<boolean>;
}
export const publishSchema=z.object({listed:z.boolean().optional(),tournament:tournamentSchema,matches:z.array(localMatchSchema).max(ABSOLUTE_MAX_FIXTURES)}).strict();
export const fixtureKeySchema=z.string().regex(/^(?:L|K|G[A-P])\d{1,2}-\d{1,2}$|^(?:F1|S[12]|Q[12]|E1)$/);
export const liveEventSchema=z.object({version:versionSchema,eventId:idSchema,command:commandSchema}).strict();
export const liveUndoSchema=z.object({version:versionSchema,targetEventId:idSchema}).strict();
export const liveStartSchema=z.object({version:versionSchema,lineups:z.record(idSchema,z.array(z.string().max(100)).length(11)).optional(),battingFirst:sideSchema}).strict();
export const liveJoinSchema=z.object({code:z.string().trim().regex(/^[0-9a-f]{16}$/i)}).strict();
export const liveVisibilitySchema=z.object({revision:versionSchema,published:z.boolean()}).strict();
export const liveEditSchema=z.discriminatedUnion('kind',[
 z.object({kind:z.literal('schedule'),version:versionSchema,locked:z.boolean().optional(),date:z.string().max(10),time:z.string().max(5),ground:z.string().max(150)}).strict(),
 z.object({kind:z.literal('no-result'),version:versionSchema}).strict(),
 z.object({kind:z.literal('clear-result'),version:versionSchema}).strict(),
 z.object({kind:z.literal('tie-break'),version:versionSchema,winnerId:idSchema}).strict()
]);
const assert:(v:unknown,status:number,message:string)=>asserts v=(v,status,message)=>{if(!v)throw new ApiError(status,message)};
const changed=()=>new ApiError(409,'Fixture or tournament changed. Refresh and try again.');
const blank=(key:string):SlotRow=>({key,version:0,config:null,summary:null,match:null,scorer_id:null,invite_hash:null,invite_expires:null});
// A compact server-derived projection. Never send event logs, invite hashes, account ids or squad roster lists to the public API.
export function scoreSummary(score:ScoreState):ScoreState{return {...score,innings:score.innings.map(i=>({...i,history:[],deliveries:i.deliveries.slice(-12)}))}}
function getView(b:LiveBundle,leaders=true){
 const matches:Match[]=b.slots.filter(s=>s.config).map(s=>({config:s.config!,events:[]}));
 const scores=new Map(b.slots.filter(s=>s.config&&s.summary).map(s=>[s.config!.id,s.summary!] as const));
 return {matches,view:tournamentView(b.meta.tournament,matches,leaders,scores)};
}
const running=(t:Tournament)=>!t.archived&&(!t.phase||t.phase==='live');
const eligible=(f:FixtureView)=>['ready','live','completed','tie-break'].includes(f.status);
function isScorer(meta:LiveMeta,slot:SlotHead,user:string){return (slot.scorer_id??meta.owner_id)===user}
function detail(b:LiveBundle,user:string):LiveTournamentDetail{
 const owner=b.meta.owner_id===user;
 assert(owner||b.slots.some(s=>s.scorer_id===user),404,'Tournament not found');
 const {view}=getView(b),slots=new Map(b.slots.map(s=>[s.key,s]));
 const fixtures = owner ? view.fixtures : view.fixtures.filter(f => slots.get(f.key)?.scorer_id === user);
 const tournament = visibleTournament(b.meta.tournament,owner);
 if (!owner) {
  // Private scorer detail is for assigned fixtures only. The public endpoint
  // supplies standings and leaders without embedded squad records.
  const squads = new Set(fixtures.flatMap(f => f.teams.map(team => team?.id)));
  tournament.teams = tournament.teams.filter(team => squads.has(team.id));
  tournament.edits = Object.fromEntries(fixtures.map(f => [f.key, f.edit]));
 }
 return {...view,...(!owner ? {table:[],leaders:[],champion:undefined} : {}),
  id:b.meta.id,tournament,public:b.meta.published,role:owner?'owner':'scorer',revision:b.meta.revision,fixtures:fixtures.map(f=>{
  const slot=slots.get(f.key)!;const {match,...rest}=f;
  return {...rest,started:!!match,assigned:!!slot.scorer_id,assignedToMe:slot.scorer_id===user,pendingInvite:owner&&!!slot.invite_hash&&Date.parse(slot.invite_expires??'')>Date.now(),canScore:running(b.meta.tournament)&&!f.reason&&eligible(f)&&isScorer(b.meta,slot,user),version:slot.version}
 })};
}
export class LiveTournaments{
 private repo:LiveRepository;private pepper:string;
 private cricket?:Pick<Cricket,'team'>;
 constructor(repo:LiveRepository,pepper:string,cricket?:Pick<Cricket,'team'>){this.cricket=cricket;this.repo=repo;this.pepper=pepper}
 private async bundle(id:string){const b=await this.repo.bundle(id);assert(b,404,'Tournament not found');return b}
 private owner(b:LiveBundle,user:string){assert(b.meta.owner_id===user,403,'Only the tournament organizer can do that.')}
 private async context(id:string,key:string,user:string,role:'owner'|'scorer'|'invite'){
  const b=await this.bundle(id),{matches,view}=getView(b,false),f=view.fixtures.find(x=>x.key===key);
  assert(f,404,'Fixture not found');
  const slot=await this.repo.slot(id,key);assert(slot,404,'Fixture not found');
  if(slot.version!==b.slots.find(x=>x.key===key)?.version)throw changed();
  if(role==='owner')this.owner(b,user);
  else if(role==='scorer')assert(isScorer(b.meta,slot,user),403,'You do not have scoring access for this fixture.');
  return {b,matches,view,f,slot};
 }
 private async change(b:LiveBundle,slot:SlotRow|undefined,bump:boolean,tournament?:Tournament,published?:boolean,delta?:Change["delta"]){
  const ok=await this.repo.change({id:b.meta.id,revision:b.meta.revision,...(slot?{key:slot.key,version:slot.version,slot}:{}),bump,tournament,published,delta});
  if(!ok)throw changed();
 }
 async open(user:string,input:z.infer<typeof openSchema>){
  const id=randomUUID(),t:Stored={...input,id,teams:[],rules:'eleven',playersPerSide:11,edits:{},createdAt:new Date().toISOString(),phase:'registration',listed:true,applications:[]};
  const meta:LiveMeta={id,owner_id:user,tournament:t,published:true,source_id:id,revision:0};
  if(!await this.repo.create(meta,[]))throw changed();
  return detail({meta,slots:[]},user);
 }
 async discover(offset:number){
  if(!this.repo.discover)throw new ApiError(503,'Discovery unavailable');
  return this.repo.discover(offset);
 }
 async apply(id:string,user:string,p:z.infer<typeof applySchema>){
  const b=await this.bundle(id),t:Stored=b.meta.tournament;
  assert(b.meta.published&&t.phase==='registration'&&this.cricket,409,'Registration unavailable.');
  const state=registrationState(t);
  check(state!=='upcoming','Registration has not opened yet.');
  check(p.players.length<=(t.squadSize??15),'Choose at most '+(t.squadSize??15)+' players.');
  check(state!=='closed','Registration deadline has passed.');
  const entries=t.applications??[],prior=entries.find(e=>e.team.id===p.team);
  const editable=!prior||['changes-requested','rejected','withdrawn'].includes(prior.status);
  check(editable,'Already registered or pending.');
  const nextVersion=(prior?.snapshotVersion??0)+1;
  const entry=await snapshot(this.cricket,user,p.team,p.players,nextVersion,t.suspendedPlayerIds);
  const approved=entries.filter(e=>e.status==='approved'&&e!==prior);
  check(!approved.some(e=>e.ids.some(id=>entry.ids.includes(id))),'A selected player already represents another approved team in this tournament.');
  check(prior||entries.length<64,'Application limit reached.');
  const next:Stored={...t,applications:[...entries.filter(e=>e!==prior),entry]};
  await this.change(b,undefined,true,next);
  return {status:'pending',snapshotVersion:nextVersion};
 }
 async withdraw(id:string,user:string,teamId:string){
  const b=await this.bundle(id),t:Stored=b.meta.tournament;
  assert(t.phase==='registration',409,'Cannot withdraw after registration has closed.');
  const entries=t.applications??[],prior=entries.find(e=>e.team.id===teamId&&e.owner===user);
  assert(prior,404,'Application not found.');
  check(prior.status!=='approved'&&prior.status!=='disqualified','Contact the organizer to withdraw an approved team.');
  const next:Stored={...t,applications:entries.map(e=>e===prior?{...e,status:'withdrawn',reason:'Withdrawn by team owner',updatedAt:new Date().toISOString()}:e)};
  await this.change(b,undefined,true,next);
  return {status:'withdrawn'};
 }
 async applications(id:string,user:string){
  const t:Stored=(await this.bundle(id)).meta.tournament;
  return (t.applications??[]).filter(e=>e.owner===user).map(({team,status,reason,snapshotVersion,updatedAt})=>({teamId:team.id,team:team.name,status,reason,snapshotVersion:snapshotVersion??1,playerCount:team.players.length,captain:team.captain,keeper:team.keeper,updatedAt}));
 }
 async manage(id:string,user:string,p:z.infer<typeof controlSchema>){
  const b=await this.bundle(id);this.owner(b,user);
  if(b.meta.revision!==p.revision)throw changed();
  const next=await transition(b.meta.tournament,getView(b,false).view,p,this.cricket);
  if(p.kind==='close'){
   check(this.repo.schedule,'Schedule migration required.');
   if(!await this.repo.schedule(id,p.revision,next,generateFixtures(next).map(f=>f.key)))throw changed();
  }else await this.change(b,undefined,true,next);
  return this.read(id,user);
 }
 async list(user:string,offset:number){return this.repo.list(user,offset)}
 async publish(user:string,t:Tournament,matches:Match[],listed=true){
  assert(listed,409,'Published tournaments must be listed in Discover.');
  const existing=await this.repo.findSource(user,t.id);if(existing)return detail(await this.bundle(existing),user);
  assert(!t.archived&&t.phase!=='cancelled',409,'Restore this local tournament before publishing.');
  try{validateTournament(t)}catch(e){throw new ApiError(400,e instanceof Error?e.message:'Invalid tournament')}
  const fixtures=generateFixtures(t),allowed=new Set(fixtures.map(f=>f.matchId));
  assert(new Set(matches.map(m=>m.config.id)).size===matches.length&&matches.every(m=>allowed.has(m.config.id)),400,'Invalid or duplicate fixture scorecard');
  for(const m of matches){assert(new Set(m.events.map(e=>e.id)).size===m.events.length,400,'Duplicate match event ID');try{derive(m)}catch{throw new ApiError(400,'Invalid recorded match history')}}
  const view=tournamentView(t,matches,false);assert(!view.needsReview&&view.fixtures.every(f=>!f.edit.tieWinnerId||f.score?.phase==='completed'&&f.score.result==='Match tied'&&f.teams.some(t=>t?.id===f.edit.tieWinnerId)),409,'Review conflicting local fixtures before publishing.');
  // A copied event keeps its original scoring history. It is an organizer-published, not verified, result.
  const copy:Stored={...t,listed};
  const meta:LiveMeta={id:randomUUID(),owner_id:user,source_id:t.id,tournament:copy,published:true,revision:0};
  const slots=fixtures.map(f=>{const m=matches.find(x=>x.config.id===f.matchId);return {...blank(f.key),...(m?{match:m,config:m.config,summary:scoreSummary(derive(m))}:{})}});
  if(!await this.repo.create(meta,slots)){const id=await this.repo.findSource(user,t.id);assert(id,409,'Tournament could not be published.');return detail(await this.bundle(id),user)}
  return detail({meta,slots},user);
 }
 // Only called after the V2 router validates manage_awards access.
 async awardLeaders(id:string){return getView(await this.bundle(id)).view.leaders}
 async read(id:string,user:string){return detail(await this.bundle(id),user)}
 async visibility(id:string,user:string,revision:number,published:boolean){const b=await this.bundle(id);this.owner(b,user);if(!published)throw new ApiError(400,'Published tournaments cannot be made private.');assert(b.meta.revision===revision,409,'Tournament changed. Refresh.');await this.change(b,undefined,true,undefined,true);return this.read(id,user)}
 async ensurePublic(id:string){const meta=await this.repo.meta(id);assert(meta?.published,404,'Tournament is not public');}
 async liveMatches(opts:{q?:string;tournamentId?:string;format?:string;offset:number;limit:number}):Promise<LiveMatchesPage>{
  if(opts.tournamentId){
   const b=await this.bundle(opts.tournamentId);
   assert(b.meta.published,404,'Tournament is not public');
   const t=b.meta.tournament,{view}=getView(b,false),cards=this.extractLiveCards(b,view,opts.q,opts.format);
   return {matches:cards.slice(opts.offset,opts.offset+opts.limit),tournaments:[{id:b.meta.id,name:t.name}],hasMore:cards.length>opts.offset+opts.limit,offset:opts.offset};
  }
  if(!this.repo.discover)throw new ApiError(503,'Discovery unavailable');
  if(this.repo.liveFeed){
   const rows=await this.repo.liveFeed(opts.q??'',opts.format??'',opts.offset,opts.limit);
   const matches=rows.slice(0,opts.limit).map((r):LiveMatchCard=>({
    source:'tournament',tournamentId:r.tid,tournamentName:r.title,fixtureKey:r.fixture,round:r.fixture,
    matchId:r.mid,format:r.format,ground:r.ground,overs:r.overs,phase:r.score.phase,result:r.score.result,
    teams:[formatTeamSummary(r.team_a,r.score,0),formatTeamSummary(r.team_b,r.score,1)],updatedAt:r.started
   }));
   const tournaments=Array.from(new Map(matches.map(m=>[m.tournamentId,{id:m.tournamentId,name:m.tournamentName}])).values());
   return {matches,tournaments,offset:opts.offset,hasMore:rows.length>opts.limit};
  }
  const listings=await this.repo.discover(0);
  const tournaments:Array<{id:string;name:string}>=[];
  const allCards:LiveMatchCard[]=[];
  const bundles=await Promise.all(listings.slice(0,25).map(async item=>{try{return await this.repo.bundle(item.id)}catch{return null}}));
  for(const b of bundles){
   if(!b||!b.meta.published||(b.meta.tournament as Stored).archived||(b.meta.tournament as Stored).phase==='cancelled')continue;
   tournaments.push({id:b.meta.id,name:b.meta.tournament.name});
   const {view}=getView(b,false);
   allCards.push(...this.extractLiveCards(b,view,opts.q,opts.format));
  }
  allCards.sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt));
  return {matches:allCards.slice(opts.offset,opts.offset+opts.limit),tournaments,hasMore:allCards.length>opts.offset+opts.limit,offset:opts.offset};
 }
 private extractLiveCards(b:LiveBundle,view:ReturnType<typeof tournamentView>,q?:string,format?:string):LiveMatchCard[]{
  const t=b.meta.tournament,needle=(q??'').trim().toLowerCase(),fmt=(format??'').trim().toLowerCase();
  const out:LiveMatchCard[]=[];
  for(const f of view.fixtures){
   if(!f.score||!isActiveSpectatorPhase(f.score.phase))continue;
   if(fmt&&fmt!=='all'){
    if(fmt==='short'&&t.overs>10)continue;
    else if(fmt==='medium'&&(t.overs<=10||t.overs>20))continue;
    else if(fmt==='long'&&t.overs<=20)continue;
    else if(!['short','medium','long'].includes(fmt)&&t.format.toLowerCase()!==fmt)continue;
   }
   const nameA=f.teams[0]?.name??slotLabel(f.a),nameB=f.teams[1]?.name??slotLabel(f.b);
   if(needle&&!nameA.toLowerCase().includes(needle)&&!nameB.toLowerCase().includes(needle)&&!t.name.toLowerCase().includes(needle)&&!f.roundLabel.toLowerCase().includes(needle))continue;
   out.push({matchId:f.matchId,source:'tournament',tournamentId:b.meta.id,tournamentName:t.name,fixtureKey:f.key,round:f.roundLabel,format:t.format,overs:t.overs,ground:f.edit.ground||t.ground,phase:f.score.phase,teams:[formatTeamSummary(nameA,f.score,0),formatTeamSummary(nameB,f.score,1)],result:f.score.result,updatedAt:f.score.innings.at(-1)?.history.at(-1)?.label?new Date().toISOString():t.createdAt});
  }
  return out;
 }
 async publicMatch(id:string,key:string):Promise<NativeSpectatorSnapshot>{
  const [meta,slot]=await Promise.all([this.repo.meta(id),this.repo.slot(id,key)]);
  assert(meta?.published&&slot?.match,404,'Match is not publicly available');
  const t=meta.tournament,scorecard=derive(slot.match),cfg=slot.match.config;
  const f=generateFixtures(t).find(x=>x.key===key);
  const edit=t.edits[key];
  return {
   matchId:cfg.id,
   source:'tournament',
   tournamentId:meta.id,
   tournamentName:t.name,
   fixtureKey:key,
   round:f?.roundLabel??key,
   format:t.format,
   teams:[{name:cfg.teams[0].name,players:[...cfg.teams[0].players]},{name:cfg.teams[1].name,players:[...cfg.teams[1].players]}],
   overs:cfg.overs,
   ground:edit?.ground||cfg.ground||t.ground,
   scorecard,
   version:slot.version,
   verified:false,
   updatedAt:new Date().toISOString(),
  };
 }
 async public(id:string):Promise<PublicTournament>{
  const b=await this.bundle(id);assert(b.meta.published,404,'Tournament is not public');const t=b.meta.tournament,{view}=getView(b);
  const registration:PublicTournament['registration']=t.phase==='registration'?{
   state:registrationState(t),
   squadSize:t.squadSize??15,regStartDate:t.regStartDate,registrationDeadline:t.registrationDeadline,
   timeZone:t.timeZone,eligibility:t.eligibility,instructions:t.instructions,maxTeams:t.maxTeams,
  }:undefined;
  const teamNames = registration
   ? ((t as Stored).applications ?? []).filter(e => e.status === 'approved').map(e => e.team.name)
   : t.teams.map(team => team.name);
  return {registration,teamNames,phase:view.finished?'completed':t.phase??'live',name:t.name,format:t.format,overs:t.overs,squadCount:teamNames.length,completed:view.completed,total:view.total,finished:view.finished,champion:view.champion?.name,
   fixtures:view.fixtures.map(f=>({key:f.key,round:f.roundLabel,status:f.status,teams:f.teams.map((x,n)=>x?.name??slotLabel(n===0?f.a:f.b)) as [string,string],winner:f.teams.find(x=>x?.id===f.winnerId)?.name,date:f.edit.date,time:f.edit.time,ground:f.edit.ground||t.ground,result:f.reason?.startsWith('Walkover')?f.reason:f.score?.result,score:f.score})),
   table:view.table.map(({team,seed,...r})=>{void seed;return {...r,teamName:team.name}}),leaders:view.leaders.map(({team,key,...r})=>{void key;return {...r,team:team.name}})};
 }
 private hash(id:string,key:string,code:string){return createHmac('sha256',this.pepper).update('live-tournament:'+id+':'+key+':'+code.toUpperCase()).digest('hex')}
 async invite(id:string,key:string,user:string):Promise<FixtureInvite>{
  const {b,f,slot}=await this.context(id,key,user,'owner');assert(b.meta.tournament.phase!=='cancelled'&&!b.meta.tournament.archived&&['ready','live','waiting'].includes(f.status),409,'Fixture is not accepting a scorer.');
  const code=randomBytes(8).toString('hex').toUpperCase(),expiresAt=new Date(Date.now()+86400000).toISOString();
  await this.change(b,{...slot,invite_hash:this.hash(id,key,code),invite_expires:expiresAt},false);
  return {id,fixture:key,code,expiresAt};
 }
 async join(id:string,key:string,user:string,code:string){
  const {b,f,slot}=await this.context(id,key,user,'invite');
  const hash=this.hash(id,key,code),valid=slot.invite_hash&&slot.invite_expires&&Date.parse(slot.invite_expires)>Date.now()&&timingSafeEqual(Buffer.from(slot.invite_hash,'hex'),Buffer.from(hash,'hex'));
  assert(valid&&b.meta.tournament.phase!=='cancelled'&&!b.meta.tournament.archived&&['ready','live','waiting'].includes(f.status),404,'Invalid or expired fixture invite');
  assert(user!==b.meta.owner_id,409,'The organizer already has access.');await this.change(b,{...slot,scorer_id:user,invite_hash:null,invite_expires:null},false);return this.read(id,user)
 }
 async revoke(id:string,key:string,user:string){const {b,slot}=await this.context(id,key,user,'owner');await this.change(b,{...slot,scorer_id:null,invite_hash:null,invite_expires:null},false);return this.read(id,user)}
 async configure(id:string,key:string,user:string,p:z.infer<typeof liveEditSchema>){
  const {b,matches,view,f,slot}=await this.context(id,key,user,'owner');assert(slot.version===p.version,409,'Fixture changed. Refresh.');
  assert(!b.meta.tournament.archived&&b.meta.tournament.phase!=='cancelled'&&(p.kind==='schedule'||running(b.meta.tournament)),409,'Tournament is not editable.');
  let patch:FixtureEdit;
  if(p.kind==='schedule'){assert(!slot.match?.events.length&&!['completed','bye','no-result'].includes(f.status),409,'Fixture is not editable');if(f.edit.locked){
    assert(p.locked===false&&p.date===(f.edit.date??'')&&p.time===(f.edit.time??'')&&p.ground===(f.edit.ground??''),409,'Unlock this fixture before editing.');
   }
   assert(!p.locked||(p.date&&p.time),400,'Set the date and time before locking.');
   patch={locked:p.locked?true:undefined,date:p.date||undefined,time:p.time||undefined,ground:p.ground||undefined};if(slot.match){slot.match={...slot.match,config:{...slot.match.config,ground:p.ground||b.meta.tournament.ground}};slot.config=slot.match.config}}
  else if(p.kind==='no-result'){assert(f.stage==='league'&&['ready','live'].includes(f.status),409,'Fixture is not eligible for no result');patch={noResult:true}}
  else if(p.kind==='clear-result'){assert(f.edit.noResult&&!hasDependentMatch(view,key),409,'Cannot clear this result');patch={noResult:undefined}}
  else{assert(f.status==='tie-break'&&f.teams.some(x=>x?.id===p.winnerId),409,'Fixture is not eligible for tie-break');patch={tieWinnerId:p.winnerId}}
  let next:Tournament;try{next=updateFixture(b.meta.tournament,matches,key,patch,view)}catch(e){throw new ApiError(400,e instanceof Error?e.message:'Invalid fixture update')}
  await this.change(b,slot,true,next);return this.read(id,user)
 }
 async start(id:string,key:string,user:string,version:number,battingFirst:Side,lineups?:Record<string,string[]>){
  const {b,matches,view,f,slot}=await this.context(id,key,user,'scorer');
  assert(running(b.meta.tournament)&&!f.reason&&eligible(f),409,'Fixture is not ready');
  if(slot.match)return this.match(id,key,user);
  assert(slot.version===version&&f.status==='ready',409,'Fixture changed. Refresh.');
  let match:Match;try{match=createFixtureMatch(b.meta.tournament,matches,key,battingFirst,new Date().toISOString(),view,lineups)}catch(e){throw new ApiError(400,e instanceof Error?e.message:'Invalid match')}
  await this.change(b,{...slot,match,config:match.config,summary:scoreSummary(derive(match))},true);return this.match(id,key,user)
 }
 // Fast path: ordinary scoring and scorecard polling read only one fixture and
 // the tiny tournament metadata, not other fixtures' scorecards.
 private async active(id:string,key:string,user:string,write:boolean){
  const [meta,slot]=await Promise.all([this.repo.meta(id),this.repo.slot(id,key)]);
  assert(meta&&slot,404,'Fixture not found');
  assert(write?isScorer(meta,slot,user):meta.owner_id===user||slot.scorer_id===user,write?403:404,write?'You do not have scoring access for this fixture.':'Fixture not found');
  assert(slot.match&&slot.summary,404,'Fixture has not started');
  const blocked=!running(meta.tournament)||slot.match.config.teams.some(team=>meta.tournament.excluded?.includes(team.id))||!!meta.tournament.edits[key]?.noResult;
  return {meta,slot:{...slot,match:slot.match,summary:slot.summary},blocked};
 }
 async match(id:string,key:string,user:string):Promise<LiveMatch>{
  const {meta,slot,blocked}=await this.active(id,key,user,false);
  const allowed=!blocked&&isScorer(meta,slot,user);
  let undoable=allowed&&!meta.tournament.edits[key]?.tieWinnerId;
  if(undoable&&slot.summary.phase==='completed'){const b=await this.bundle(id);undoable=!hasDependentMatch(getView(b,false).view,key)}
  return {match:slot.match,version:slot.version,canScore:allowed&&slot.summary.phase!=='completed',canUndo:undoable,notice:!allowed?'Read-only — a different scorer has access or the fixture is locked.':!undoable?'Result locked by a dependent fixture or tie-break.':'You have scoring control for this fixture.'};
 }
 async event(id:string,key:string,user:string,p:{version:number;eventId:string;command:Command}):Promise<LiveMatch>{
  const {meta,slot,blocked}=await this.active(id,key,user,true);assert(!blocked,409,'Fixture cannot be scored');
  const prior=slot.match.events.find(e=>e.id===p.eventId);
  if(prior){const {id:oldId,at,...cmd}=prior;void oldId;void at;assert(canonicalJson(cmd)===canonicalJson(p.command),409,'Event ID reused');return this.match(id,key,user)}
  assert(p.version===slot.version,409,'Fixture changed. Refresh.');
  assert(slot.match.events.length<8000,409,'Fixture event limit reached');
  let match:Match;try{match=append(slot.match,p.command,p.eventId,new Date().toISOString())}catch(e){throw new ApiError(409,e instanceof Error?e.message:'Invalid scoring action')}
  const summary=scoreSummary(derive(match));if(!await this.repo.change({id,revision:meta.revision,key,version:slot.version,slot:{...slot,match,summary},bump:summary.phase==='completed',delta:{actor:user,event:match.events.at(-1)!}}))throw changed();
  return this.match(id,key,user)
 }
 async undo(id:string,key:string,user:string,p:{version:number;targetEventId:string}){
  const {b,view,f,slot}=await this.context(id,key,user,'scorer');assert(slot.match&&eligible(f)&&!f.reason&&running(b.meta.tournament)&&!f.edit.tieWinnerId&&!hasDependentMatch(view,key),409,'Fixture correction is locked');
  assert(slot.version===p.version&&slot.match.events.at(-1)?.id===p.targetEventId,409,'Last action changed. Refresh.');
  const match=undo(slot.match);await this.change(b,{...slot,match,summary:scoreSummary(derive(match))},f.status==='completed'||f.status==='tie-break',undefined,undefined,{actor:user,undo:p.targetEventId});return this.match(id,key,user)
 }
}
