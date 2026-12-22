import {createHmac,randomBytes,randomInt,timingSafeEqual} from 'node:crypto';
import {append,derive,undo,type Event,type Command,type Match,type MatchConfig,type Side} from '../../../../shared/scoring-engine/index.ts';

import type {MatchFilter,SharedMatchSummary,SharedMatchPage} from '../../../../shared/cricket/shared-match.ts';
import type {PlayerLink} from '../../../../shared/cricket/types.ts';
export type Invite={kind:'representative'|'viewer';side?:Side;tokenHash:string;pinHash:string;expiresAt:string};
export type Correction={id:string;actorId:string;event:Event;at:string;version:number};
export type ScoringDelta = {event:Event; correction?:never} | {correction:Correction; event?:never};
export type Row={verified_at?:string|null;scoring_version?:number|null;id:string;owner_id:string;active_scorer_id:string;representative_a_id:string|null;representative_b_id:string|null;config:MatchConfig;events:Match['events'];scorecard:ReturnType<typeof derive>;version:number;scoring_epoch:number;first_innings_confirmed:boolean;previous_scorer_id:string|null;representative_invite:Invite|null;viewer_invite:Invite|null;confirmations:string[];updated_at:string;player_links?:PlayerLink[];corrections?:Correction[]};
export type MatchListRow=Pick<Row,'id'|'config'|'scorecard'|'active_scorer_id'|'representative_a_id'|'representative_b_id'|'confirmations'|'updated_at'|'verified_at'>;
export type ViewerRow=Pick<Row,'id'|'config'|'scorecard'|'version'|'representative_a_id'|'representative_b_id'|'confirmations'|'viewer_invite'|'verified_at'>;
export interface MatchRepository {
 viewerRow?(id:string):Promise<ViewerRow|null>;
 get(id:string):Promise<Row|null>;
 list(user:string,filter:MatchFilter,offset:number,limit:number):Promise<MatchListRow[]>;
 create(row:Row):Promise<boolean>;
 save(row:Row,expectedVersion:number,delta?:ScoringDelta):Promise<boolean>;
}
export class ApiError extends Error {status:number;constructor(status:number,message:string){super(message);this.status=status}}
function requireCondition(ok:unknown,status:number,msg:string):asserts ok {if(!ok)throw new ApiError(status,msg)}
const now=()=>new Date().toISOString();
const member=(r:MatchListRow,u:string)=>r.representative_a_id===u||r.representative_b_id===u;
const rep=(r:Row,side:Side)=>side===0?r.representative_a_id:r.representative_b_id;
function requireMember(r:Row,user:string){requireCondition(member(r,user),404,'Match not found')}
function requireScorer(r:Row,user:string){requireMember(r,user);requireCondition(r.active_scorer_id===user&&r.scorecard.phase!=='completed',403,'Not active scorer')}
function canUndo(r:Row,user:string){
 return member(r,user)&&r.active_scorer_id===user&&r.events.length>0&&r.confirmations.length===0
 &&!(r.first_innings_confirmed&&r.scorecard.innings.length<2);
}
function verified(r:Pick<Row,'verified_at'|'representative_a_id'|'representative_b_id'|'confirmations'>){return !!r.verified_at||!!r.representative_a_id&&!!r.representative_b_id&&r.confirmations.includes(r.representative_a_id)&&r.confirmations.includes(r.representative_b_id)}
function summary(r:MatchListRow,user:string):SharedMatchSummary{
 const score=r.scorecard;
 const scores=([0,1] as const).map(side=>{const i=score.innings.find(x=>x.batting===side);return i?{runs:i.runs,wickets:i.wickets,balls:i.balls}:null}) as SharedMatchSummary['scores'];
 return {id:r.id,teams:[{name:r.config.teams[0].name},{name:r.config.teams[1].name}],ground:r.config.ground,overs:r.config.overs,phase:score.phase,scores,result:score.result,
 role:r.active_scorer_id===user&&score.phase!=='completed'?'active-scorer':'representative',activeSide:score.phase==='completed'?null:r.representative_a_id===r.active_scorer_id?0:1,verified:verified(r),updatedAt:r.updated_at};
}
function expectVersion(r:Row,version:number){requireCondition(r.version===version,409,'Match version changed. Refresh and retry.')}
function expectEpoch(r:Row,epoch:number){requireCondition(r.scoring_epoch===epoch,409,'Scoring control changed. Refresh and retry.')}
function hash(secret:string,value:string){return createHmac('sha256',secret).update(value).digest('hex')}
function equal(a:string,b:string){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
export function snapshot(r:Row,user?:string){
 const representative=!!user&&member(r,user);
 return {matchId:r.id,config:r.config,events:r.events,scorecard:derive({config:r.config,events:r.events}),version:r.version,scoringEpoch:r.scoring_epoch,
 access:{role:representative?(r.active_scorer_id===user&&r.scorecard.phase!=='completed'?'active-scorer':'representative'):'viewer',
   side:representative?(r.representative_a_id===user?0:1):null,
   activeSide:r.scorecard.phase==='completed'?null:r.representative_a_id===r.active_scorer_id?0:1,
   canFallback:representative&&r.previous_scorer_id===user&&r.active_scorer_id!==user&&r.scorecard.phase==='innings-break'&&r.first_innings_confirmed,
   representativeAConnected:!!r.representative_a_id,representativeBConnected:!!r.representative_b_id,
   firstInningsConfirmed:r.first_innings_confirmed,canConfirmInnings:representative&&r.active_scorer_id===user&&r.scorecard.phase==='innings-break'&&!r.first_innings_confirmed,
   canUndo:representative&&canUndo(r,user!),correctionCount:(r.corrections??[]).length,confirmed:representative&&r.confirmations.includes(user!),verified:verified(r)}};
}
export function spectatorSnapshot(r:ViewerRow){
 // Do not expose account IDs, credentials, saved rosters or event identifiers to spectators.
 return {matchId:r.id,teams:r.config.teams.map(t=>({name:t.name})),overs:r.config.overs,ground:r.config.ground,scorecard:r.scorecard,version:r.version,verified:verified(r)};
}
export class Collaboration {
 private repo:MatchRepository;private pepper:string;
 private requireRepresentative?:(user:string,cfg:MatchConfig,side:Side)=>Promise<void>;
 constructor(repo:MatchRepository,pepper:string,requireRepresentative?:(user:string,cfg:MatchConfig,side:Side)=>Promise<void>){requireCondition(pepper.length>=32,503,'Invitation security is not configured');this.repo=repo;this.pepper=pepper;this.requireRepresentative=requireRepresentative}
 private async row(id:string){const r=await this.repo.get(id);requireCondition(r,404,'Match not found');return r}
 private async change(old:Row,next:Row,delta?:ScoringDelta){const version=old.version;next={...next,version:version+1,updated_at:now()};requireCondition(await this.repo.save(next,version,delta),409,'Match changed. Refresh and retry.');return next}
 private inviteMatches(r:Pick<Row,'id'>,invite:Invite|null,kind:'representative'|'viewer',credential:string){
  requireCondition(invite&&invite.kind===kind&&Date.parse(invite.expiresAt)>Date.now(),403,'Invalid or expired invitation');
  const hashed=hash(this.pepper,`${r.id}:${kind}:${credential}`);
  requireCondition(equal(hashed,invite.tokenHash)||equal(hashed,invite.pinHash),403,'Invalid or expired invitation');
  return invite;
 }
 async create(user:string,cfg:MatchConfig,side:Side,links:PlayerLink[]=[]){
  const match:Match={config:cfg,events:[]};let score;try{score=derive(match)}catch(e){throw new ApiError(400,(e as Error).message)}
  const r:Row={id:cfg.id,owner_id:user,active_scorer_id:user,representative_a_id:side===0?user:null,representative_b_id:side===1?user:null,config:cfg,events:[],scorecard:score,version:0,scoring_epoch:0,first_innings_confirmed:false,previous_scorer_id:null,representative_invite:null,viewer_invite:null,confirmations:[],updated_at:now(),player_links:links,corrections:[]};
  requireCondition(await this.repo.create(r),409,'Match already exists');return snapshot(r,user)
 }
 async list(user:string,filter:MatchFilter,offset:number,limit:number):Promise<SharedMatchPage>{
  const rows=await this.repo.list(user,filter,offset,limit+1);
  return {matches:rows.slice(0,limit).filter(r=>member(r,user)).map(r=>summary(r,user)),hasMore:rows.length>limit};
 }
 async read(id:string,user:string){const r=await this.row(id);requireMember(r,user);return snapshot(r,user)}
 async invite(id:string,user:string,kind:'representative'|'viewer',expectedVersion:number){
  const r=await this.row(id);requireMember(r,user);expectVersion(r,expectedVersion);
  requireCondition(r.scorecard.phase!=='completed'||kind==='viewer',400,'Match already completed');
  const side:Side=r.representative_a_id===user?1:0;
  if(kind==='representative')requireCondition(!rep(r,side),409,'Opposition representative has already joined');
  const token=randomBytes(24).toString('base64url'),pin=String(randomInt(0,100000000)).padStart(8,'0');
  const expiresAt=new Date(Date.now()+(kind==='viewer'?7*24*3600000:30*60000)).toISOString();
  const invite:Invite={kind,...(kind==='representative'?{side}:{}),tokenHash:hash(this.pepper,`${id}:${kind}:${token}`),pinHash:hash(this.pepper,`${id}:${kind}:${pin}`),expiresAt};
  const next=await this.change(r,{...r,...(kind==='representative'?{representative_invite:invite}:{viewer_invite:invite})});
  return {matchId:id,kind,pin,token,expiresAt,version:next.version,link:`pitchmate://join?matchId=${encodeURIComponent(id)}&kind=${kind}&credential=${encodeURIComponent(token)}`}
 }
 async join(id:string,user:string,credential:string){
  const r=await this.row(id);
  if(member(r,user))return snapshot(r,user);
  const invite=this.inviteMatches(r,r.representative_invite,'representative',credential);
  requireCondition(invite.side!==undefined&&!rep(r,invite.side)&&r.scorecard.phase!=='completed',409,'Representative slot no longer available');
  if(this.requireRepresentative)await this.requireRepresentative(user,r.config,invite.side);
  let active=r.active_scorer_id,epoch=r.scoring_epoch;
  // Before play, assign whoever represents the batting team. Never transfer mid-innings just by joining.
  if(r.scorecard.phase==='setup'&&invite.side===r.config.battingFirst){active=user;epoch++}
  // If an innings was confirmed before the opposition joined, they may take control before the chase begins.
  if(r.scorecard.phase==='innings-break'&&r.first_innings_confirmed&&invite.side===r.scorecard.batting){active=user;epoch++}
  const next=await this.change(r,{...r,...(invite.side===0?{representative_a_id:user}:{representative_b_id:user}),active_scorer_id:active,scoring_epoch:epoch,representative_invite:null});
  return snapshot(next,user)
 }
 async viewer(id:string,credential:string){const r=this.repo.viewerRow?await this.repo.viewerRow(id):await this.row(id);requireCondition(r,404,'Match not found');this.inviteMatches(r,r.viewer_invite,'viewer',credential);return spectatorSnapshot(r)}
 async event(id:string,user:string,params:{eventId:string;expectedVersion:number;scoringEpoch:number;command:Command}){
  const r=await this.row(id);requireMember(r,user);
  requireCondition(!(r.corrections??[]).some(c=>c.event.id===params.eventId),409,'This event was already undone. Refresh before scoring.');
  const old=r.events.find(e=>e.id===params.eventId);
  if(old){const {id:_id,at:_at,...prior}=old;void _id;void _at;const same=JSON.stringify(Object.entries(prior).sort(([a],[b])=>a.localeCompare(b)))===JSON.stringify(Object.entries(params.command).sort(([a],[b])=>a.localeCompare(b)));requireCondition(same,409,'Event ID already used for a different command');return snapshot(r,user)}
  requireScorer(r,user);expectVersion(r,params.expectedVersion);expectEpoch(r,params.scoringEpoch);
  if(r.scorecard.phase==='innings-break'&&params.command.type==='start')requireCondition(r.first_innings_confirmed,409,'Confirm first innings to transfer scoring access');
  let m:Match;try{m=append({config:r.config,events:r.events},params.command,params.eventId,now(),r.scoring_version===r.version?r.scorecard:undefined)}catch(e){throw new ApiError(400,(e as Error).message)}
  const scorecard=derive(m);
  const participants=new Map<string,Side>();
  for(const link of r.player_links??[]){const own=scorecard.innings.find(i=>i.batting===link.side),other=scorecard.innings.find(i=>i.batting!==link.side);const norm=(v:string)=>v.trim().toLocaleLowerCase();if(!own?.batters.some(b=>norm(b.name)===norm(link.scoreName))&&!other?.bowlers.some(b=>norm(b.name)===norm(link.scoreName)))continue;const prior=participants.get(link.userId);requireCondition(prior===undefined||prior===link.side,400,'A registered player cannot play for both teams in one match.');participants.set(link.userId,link.side)}
  const next=await this.change(r,{...r,events:m.events,scorecard},{event:m.events.at(-1)!});
  return snapshot(next,user)
 }
 async undoLast(id:string,user:string,params:{correctionId:string;targetEventId:string;expectedVersion:number;scoringEpoch:number}){
  const r=await this.row(id);requireMember(r,user);
  const prior=(r.corrections??[]).find(c=>c.id===params.correctionId);
  if(prior){requireCondition(prior.actorId===user&&prior.event.id===params.targetEventId,409,'Correction ID already used');return snapshot(r,user)}
  expectVersion(r,params.expectedVersion);expectEpoch(r,params.scoringEpoch);
  requireCondition(canUndo(r,user),403,'Only the current scorer can undo before handover or result confirmation');
  const event=r.events.at(-1)!;requireCondition(event.id===params.targetEventId,409,'Last action changed. Review the scorecard before undoing.');
  const m=undo({config:r.config,events:r.events});
  const correction:Correction={id:params.correctionId,actorId:user,event,at:now(),version:r.version+1};
  const next=await this.change(r,{...r,events:m.events,scorecard:derive(m),corrections:[...(r.corrections??[]),correction]},{correction});
  return snapshot(next,user);
 }
 async confirmInnings(id:string,user:string,expectedVersion:number,epoch:number){
  const r=await this.row(id);requireScorer(r,user);expectVersion(r,expectedVersion);expectEpoch(r,epoch);
  requireCondition(r.scorecard.phase==='innings-break'&&!r.first_innings_confirmed,409,'First innings is not awaiting confirmation');
  // If the incoming team's representative has not joined, the current scorer remains active.
  const next=await this.change(r,{...r,first_innings_confirmed:true,previous_scorer_id:r.active_scorer_id,active_scorer_id:rep(r,r.scorecard.batting)??r.active_scorer_id,scoring_epoch:r.scoring_epoch+1});
  return snapshot(next,user)
 }
 async fallback(id:string,user:string,expectedVersion:number,epoch:number){
  const r=await this.row(id);requireMember(r,user);expectVersion(r,expectedVersion);expectEpoch(r,epoch);
  requireCondition(r.scorecard.phase==='innings-break'&&r.first_innings_confirmed,409,'Fallback is only available before the second innings starts');requireCondition(r.previous_scorer_id===user,403,'Only the previous scorer may take fallback control');
  const next=await this.change(r,{...r,active_scorer_id:user,scoring_epoch:r.scoring_epoch+1});return snapshot(next,user)
 }
 async confirmResult(id:string,user:string,expectedVersion:number){
  const r=await this.row(id);requireMember(r,user);expectVersion(r,expectedVersion);requireCondition(r.scorecard.phase==='completed',409,'Match not completed');
  if(r.confirmations.includes(user))return snapshot(r,user);
  const next=await this.change(r,{...r,confirmations:[...r.confirmations,user]});return snapshot(next,user)
 }
}
