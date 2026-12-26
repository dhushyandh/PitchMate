import {createHmac,randomBytes,randomUUID} from 'node:crypto';
import {derive,type MatchConfig,type Side} from '../../../../shared/scoring-engine/index.ts';
import {clubPrefix,type ClubTeam,type ClubTeamDetail,type CricketProfile,type PlayerPage,type CareerStats,type PlayerLink,type Performance} from '../../../../shared/cricket/types.ts';
import {ApiError,type Row} from '../matches/service.ts';

export type ClubRow={captain_id?:string|null;vice_captain_id?:string|null;keeper_id?:string|null;short_name?:string|null;manager_ids?:string[];id:string;name:string;owner_id:string};
export type RosterMember={role?:CricketProfile['role'];userId:string;displayName:string};
export interface CricketRepository{
 profile(userId:string):Promise<CricketProfile|null>;
 saveProfile(userId:string,profile:CricketProfile):Promise<void>;
 getTeam(id:string):Promise<ClubRow|null>;
 getTeamByHash(hash:string):Promise<ClubRow|null>;
 teamsFor(userId:string):Promise<ClubRow[]>;
 roster(id:string):Promise<RosterMember[]>;
 createTeam(id:string,owner:string,name:string,hash:string):Promise<void>;
 joinTeam(userId:string,hash:string):Promise<string|null>;
 rotateCode(id:string,owner:string,hash:string):Promise<boolean>;
 deleteTeam(id:string,owner:string):Promise<boolean>;
 setRole(id:string,owner:string,role:'captain'|'vice-captain'|'keeper',member:string|null):Promise<boolean>;
 transferOwner?(id:string,owner:string,newOwner:string):Promise<boolean>;
 teamMatches?(id:string):Promise<Row[]>;
 renameTeam(id:string,owner:string,name:string):Promise<boolean>;
 removeMember(id:string,user:string):Promise<boolean>;
 completedMatchesFor(userId:string):Promise<Row[]>;
 career?(userId:string):Promise<CareerStats|null>;
}
const ensure=(ok:unknown,status:number,message:string):void=>{if(!ok)throw new ApiError(status,message)};
const normalize=(s:string)=>s.trim().toLocaleLowerCase();
function roleSnapshot(roster:(RosterMember&{scoreName:string})[]){
 const roles=Object.fromEntries(roster.flatMap(m=>m.role?[[m.scoreName,m.role] as const]:[]));
 return Object.keys(roles).length?{roles}:{};
}
export function rosterLabels(members:RosterMember[]){
 const used=new Set<string>();
 return [...members].sort((a,b)=>a.userId.localeCompare(b.userId)).map(m=>{
  const base=m.displayName.trim();let scoreName=base,number=2;
  while(used.has(normalize(scoreName)))scoreName=base+' ('+(number++)+')';
  used.add(normalize(scoreName));return {...m,scoreName};
 });
}
export function careerStats(rows:Row[],userId:string):CareerStats{
 const result:CareerStats={matches:0,wins:0,runs:0,balls:0,wickets:0,bowledBalls:0,conceded:0,fours:0,sixes:0,highScore:0,recent:[]};
 const playedAt=(r:Row)=>r.events.at(-1)?.at??r.updated_at;
 for(const r of [...rows].sort((a,b)=>playedAt(b).localeCompare(playedAt(a)))){
  if(!r.verified_at&&(!r.representative_a_id||!r.representative_b_id||!r.confirmations.includes(r.representative_a_id)||!r.confirmations.includes(r.representative_b_id)))continue;
  const state=derive({config:r.config,events:r.events});if(state.phase!=='completed')continue;
  const links=(r.player_links??[]).filter(l=>l.userId===userId);
  for(const l of links){
   const own=state.innings.find(i=>i.batting===l.side),other=state.innings.find(i=>i.batting!==l.side);
   const bat=own?.batters.find(b=>normalize(b.name)===normalize(l.scoreName));
   const bowl=other?.bowlers.find(b=>normalize(b.name)===normalize(l.scoreName));
   // An unused roster member is not credited with a match.
   if(!bat&&!bowl)continue;
   const perf:Performance={matchId:r.id,team:r.config.teams[l.side].name,opponent:r.config.teams[1-l.side].name,date:playedAt(r),result:state.result??'',runs:bat?.runs??0,balls:bat?.balls??0,wickets:bowl?.wickets??0,bowledBalls:bowl?.balls??0,conceded:bowl?.runs??0,fours:bat?.fours??0,sixes:bat?.sixes??0,batted:!!bat,bowled:!!bowl};
   result.matches++;if(own&&other&&own.runs>other.runs)result.wins++;
   result.runs+=perf.runs;result.balls+=perf.balls;result.wickets+=perf.wickets;result.bowledBalls+=perf.bowledBalls;result.conceded+=perf.conceded;result.fours+=perf.fours;result.sixes+=perf.sixes;result.highScore=Math.max(result.highScore,perf.runs);
   if(result.recent.length<10)result.recent.push(perf);break;
  }
 }
 return result;
}
export class Cricket{
 private repo:CricketRepository;private pepper:string;
 constructor(repo:CricketRepository,pepper:string){this.repo=repo;this.pepper=pepper}
 private hash(code:string){return createHmac('sha256',this.pepper).update('cricket-team:'+code.trim().toUpperCase()).digest('hex')}
 private code(){return randomBytes(6).toString('hex').toUpperCase()}
 async requireProfile(user:string){ensure(await this.repo.profile(user),409,'Save your cricket profile first.')}
 private async summary(row:ClubRow,user:string):Promise<ClubTeam>{
  const roster=rosterLabels(await this.repo.roster(row.id));
  return {id:clubPrefix+row.id,name:row.name,players:roster.map(m=>m.scoreName),...roleSnapshot(roster),isOwner:row.owner_id===user,isMember:roster.some(m=>m.userId===user)};
 }
 private async row(id:string){if(!/^club:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw new ApiError(400,'Invalid registered team');const r=await this.repo.getTeam(id.slice(clubPrefix.length));if(!r)throw new ApiError(404,'Team not found');return r}
 async profile(user:string):Promise<PlayerPage>{
  const [profile,teams,cached]=await Promise.all([this.repo.profile(user),this.list(user),this.repo.career?.(user)??null]);
  return {profile,teams,stats:cached??careerStats(await this.repo.completedMatchesFor(user),user)};
 }
 async save(user:string,profile:CricketProfile){await this.repo.saveProfile(user,profile);return profile}
 async list(user:string){return Promise.all((await this.repo.teamsFor(user)).map(row=>this.summary(row,user)))}
 async team(user:string,id:string):Promise<ClubTeamDetail>{
  const row=await this.row(id),roster=rosterLabels(await this.repo.roster(row.id));
  const isMember=roster.some(m=>m.userId===user),isOwner=row.owner_id===user;
  ensure(isOwner||isMember,404,'Team not found');
  return {id,name:row.name,...(row.short_name?{shortName:row.short_name}:{}),captain:roster.find(m=>m.userId===row.captain_id)?.scoreName,
   viceCaptain:roster.find(m=>m.userId===row.vice_captain_id)?.scoreName,
   keeper:roster.find(m=>m.userId===row.keeper_id)?.scoreName,
   players:roster.map(m=>m.scoreName),...roleSnapshot(roster),isOwner,isMember,
   ...(isOwner?{members:roster.map(m=>({id:m.userId,scoreName:m.scoreName,isOwner:m.userId===row.owner_id,isManager:(row.manager_ids??[]).includes(m.userId),isViceCaptain:m.userId===row.vice_captain_id,role:m.role}))}:{})};
 }
 async deleteTeam(user:string,id:string){
  const team=await this.row(id);
  ensure(team.owner_id===user,403,'Only the owner can delete this team.');
  ensure(await this.repo.deleteTeam(team.id,user),409,'Team changed. Refresh and retry.');
  return {deleted:true};
 }
 async assign(user:string,id:string,role:'captain'|'vice-captain'|'keeper',member:string|null){
  const team=await this.row(id);
  ensure(team.owner_id===user||(team.manager_ids??[]).includes(user),403,'Only the owner or an authorized manager can assign roles.');
  if(member!==null)ensure((await this.repo.roster(team.id)).some(m=>m.userId===member),400,'Choose a current player.');
  ensure(await this.repo.setRole(team.id,user,role,member),409,'Squad changed. Refresh and retry.');
  return this.team(user,id);
 }
 async transferOwner(user:string,id:string,newOwner:string){
  const team=await this.row(id);
  ensure(team.owner_id===user,403,'Only the current owner can transfer ownership.');
  ensure(newOwner!==user,400,'Select a different team member.');
  ensure((await this.repo.roster(team.id)).some(m=>m.userId===newOwner),400,'New owner must be a current team member.');
  ensure(this.repo.transferOwner,501,'Ownership transfer requires updated storage.');
  ensure(await this.repo.transferOwner!(team.id,user,newOwner),409,'Team changed. Refresh and retry.');
  return this.team(user,id);
 }
 async teamStats(user:string,id:string){
  const r=await this.row(id),roster=rosterLabels(await this.repo.roster(r.id));
  ensure(r.owner_id===user||roster.some(m=>m.userId===user),404,'Team not found');
  const rows=this.repo.teamMatches?await this.repo.teamMatches(id):[];
  let matches=0,wins=0,losses=0,ties=0,runsFor=0,wicketsTaken=0;
  for(const row of rows){
   if(!row.verified_at&&(!row.representative_a_id||!row.representative_b_id||!row.confirmations.includes(row.representative_a_id)||!row.confirmations.includes(row.representative_b_id)))continue;
   const side=row.config.teams.findIndex(t=>t.id===id) as 0|1|-1;
   if(side!==0&&side!==1)continue;
   const state=derive({config:row.config,events:row.events});
   if(state.phase!=='completed')continue;
   const own=state.innings.find(i=>i.batting===side),opp=state.innings.find(i=>i.batting!==side);
   matches++;
   runsFor+=own?.runs??0;
   wicketsTaken+=opp?.wickets??0;
   if(own&&opp){if(own.runs>opp.runs)wins++;else if(own.runs<opp.runs)losses++;else ties++}
  }
  return {matches,wins,losses,ties,runsFor,wicketsTaken};
 }
 async rename(user:string,id:string,name:string){const r=await this.row(id);ensure(r.owner_id===user,403,'Only the team owner can rename the team.');ensure(await this.repo.renameTeam(r.id,user,name),409,'Team changed. Try again.');return this.team(user,id)}
 async remove(user:string,id:string,target:string){const r=await this.row(id);ensure(r.owner_id===user,403,'Only the team owner can remove members.');ensure(target!==r.owner_id,409,'The owner cannot be removed.');ensure((await this.repo.roster(r.id)).some(m=>m.userId===target),404,'Member not found.');ensure(await this.repo.removeMember(r.id,target),409,'Roster changed. Try again.');return this.team(user,id)}
 async leave(user:string,id:string){const r=await this.row(id);ensure(r.owner_id!==user,409,'The owner cannot leave the team.');ensure(await this.repo.removeMember(r.id,user),404,'Team not found.');return {left:true}}

 async lookup(user:string,code:string){const r=await this.repo.getTeamByHash(this.hash(code));if(!r)throw new ApiError(404,'Invalid team code');return this.summary(r,user)}
 async create(user:string,name:string){await this.requireProfile(user);const id=randomUUID(),code=this.code();await this.repo.createTeam(id,user,name,this.hash(code));return {team:await this.team(user,clubPrefix+id),code}}
 async join(user:string,code:string){await this.requireProfile(user);const id=await this.repo.joinTeam(user,this.hash(code));if(!id)throw new ApiError(404,'Invalid team code');return this.team(user,clubPrefix+id)}
 async rotate(user:string,id:string){const r=await this.row(id);ensure(r.owner_id===user,403,'Only the team owner can create a new code.');const code=this.code();ensure(await this.repo.rotateCode(r.id,user,this.hash(code)),403,'Only the team owner can create a new code.');return {code}}
 async prepareMatch(user:string,config:MatchConfig,side:Side){
  const links:PlayerLink[]=[];const teams=[...config.teams] as MatchConfig['teams'];
  for(const s of [0,1] as const){
   const t=teams[s];if(!t.id.startsWith(clubPrefix))continue;
   const row=await this.row(t.id), roster=rosterLabels(await this.repo.roster(row.id));
   if(s===side)ensure(roster.some(m=>m.userId===user),403,'You must belong to the registered team you represent.');
   teams[s]={id:t.id,name:row.name,players:roster.map(m=>m.scoreName),...roleSnapshot(roster),
    captain:roster.find(m=>m.userId===row.captain_id)?.scoreName,
    keeper:roster.find(m=>m.userId===row.keeper_id)?.scoreName};
   links.push(...roster.map(m=>({side:s,userId:m.userId,scoreName:m.scoreName})));
  }
  ensure(teams[0].id!==teams[1].id,400,'Choose two different teams.');
  return {config:{...config,teams},links};
 }
 async requireRepresentative(user:string,config:MatchConfig,side:Side){
  const t=config.teams[side];if(!t.id.startsWith(clubPrefix))return;
  const row=await this.row(t.id);ensure((await this.repo.roster(row.id)).some(m=>m.userId===user),403,'Join the registered team before accepting scoring access.');
 }
}
