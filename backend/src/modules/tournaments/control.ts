import { getFormatLimit } from '../../../../shared/tournament/limits.ts';
import {applyDisciplineStatus,reinstateTeam} from '../../../../shared/tournament/discipline.ts';
import {changeCompetition} from '../../../../shared/tournament/controls.ts';
import {z} from 'zod';
import {clubIdSchema,idSchema,versionSchema} from '../../schemas.ts';
import {ApiError} from '../../core/errors.ts';
import {tournamentSchema} from '../backups/service.ts';
import type {Team} from '../../../../shared/scoring-engine/index.ts';
import type {Tournament,TournamentView} from '../../../../shared/tournament/index.ts';
import {validateTournament} from '../../../../shared/tournament/index.ts';
import type {Cricket} from '../players/service.ts';

export function registrationDay(zone='UTC',now=new Date()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 return ['year','month','day'].map(k=>parts.find(x=>x.type===k)?.value).join('-');
}
export function registrationState(t:Tournament){
 if(t.registrationDeadline&&Date.now()>=Date.parse(t.registrationDeadline))return 'closed';
 if(t.regStartDate&&registrationDay(t.timeZone)<t.regStartDate)return 'upcoming';
 return 'open';
}
export const openSchema=tournamentSchema.pick({name:true,format:true,overs:true,ground:true,registrationDeadline:true}).extend({
 organizer:z.string().trim().max(70).optional(),
 description:z.string().trim().max(240).optional(),
 groundDetails:z.string().trim().max(200).optional(),
 logoUri:z.string().trim().max(500).optional(),
 bannerUri:z.string().trim().max(500).optional(),
 startDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
 endDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
 timeZone:z.string().trim().max(64).optional(),
 maxTeams:z.number().int().min(2).max(64).optional(),
 squadSize:z.number().int().min(11).max(15).optional(),
 regStartDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
 maxBowlerOvers:z.number().int().min(1).max(50).optional(),
 powerplay:z.enum(['standard','off']).optional(),
 freeHits:z.boolean().optional(),
 tiePolicy:z.enum(['super-over','tie-break','share']).optional(),
 rainPolicy:z.enum(['no-result','reschedule']).optional(),
 eligibility:z.string().trim().max(160).optional(),
 instructions:z.string().trim().max(240).optional(),
 replacementRule:z.enum(['before-lock','approval']).optional(),
}).strict()
.refine(t=>{
 const limit=getFormatLimit(t.format);
 return !t.maxTeams||(t.maxTeams>=limit.minTeams&&t.maxTeams<=limit.maxTeams);
},'Team capacity is outside the competition format limits.')
.refine(t=>{
 try{
  registrationDay(t.timeZone);
  for(const day of [t.startDate,t.endDate,t.regStartDate]){
   if(day&&new Date(day+'T00:00:00Z').toISOString().slice(0,10)!==day)return false;
  }
  return !(t.startDate&&t.endDate&&t.startDate>t.endDate)&&
   !(t.regStartDate&&t.registrationDeadline&&t.regStartDate>registrationDay(t.timeZone,new Date(t.registrationDeadline)));
 }catch{return false}
},'Check the tournament dates, registration window and time zone.')
.refine(t=>!t.registrationDeadline||Date.parse(t.registrationDeadline)>Date.now(),'Choose a future registration deadline.');
const review={revision:versionSchema,team:clubIdSchema};
const reason=z.string().trim().min(3).max(200);
export const controlSchema=z.discriminatedUnion('kind',[
 z.object({kind:z.literal('approve'),...review}),
 z.object({kind:z.literal('reject'),...review,reason}),
 z.object({kind:z.literal('request-changes'),...review,reason}),
 z.object({kind:z.literal('waitlist'),...review,reason:reason.optional()}),
 z.object({kind:z.literal('close'),revision:versionSchema}),
 z.object({kind:z.literal('start'),revision:versionSchema}),
 z.object({kind:z.literal('pause'),revision:versionSchema,reason}),
 z.object({kind:z.literal('resume'),revision:versionSchema}),
 z.object({kind:z.literal('cancel'),revision:versionSchema,reason}),
 z.object({kind:z.literal('disqualify'),revision:versionSchema,team:idSchema,reason,policy:z.enum(['preserve-and-walkover','exclude-from-standings']).optional(),targetStatus:z.enum(['withdrawn','suspended','disqualified']).optional()}),
 z.object({kind:z.literal('reinstate'),revision:versionSchema,team:idSchema,reason}),
 z.object({kind:z.literal('redraw'),revision:versionSchema,order:z.array(idSchema).min(2).max(64)}),
 z.object({kind:z.literal('swap'),revision:versionSchema,a:idSchema,b:idSchema})
]);
export const applySchema=z.object({team:clubIdSchema,players:z.array(idSchema).min(11).max(15)}).strict();
export const withdrawSchema=z.object({team:clubIdSchema}).strict();
export type EntryStatus='pending'|'approved'|'rejected'|'changes-requested'|'waitlisted'|'withdrawn'|'disqualified';
export type StatusNotification={id:string;userId:string;teamId:string;category:'registration'|'discipline';title:string;body:string;createdAt:string};
type Entry={owner:string;ids:string[];team:Team;status:EntryStatus;reason?:string;snapshotVersion?:number;submittedAt?:string;updatedAt?:string};
export type Stored=Tournament&{listed?:boolean;maxTeams?:number;suspendedPlayerIds?:string[];applications?:Entry[];applicationHistory?:Entry[];statusNotifications?:StatusNotification[]};
export function check(condition:unknown,message:string):asserts condition{
 if(!condition)throw new ApiError(409,message);
}
export async function snapshot(cricket:Pick<Cricket,'team'>,user:string,teamId:string,ids:string[],snapshotVersion=1,suspendedPlayerIds?:string[]):Promise<Entry>{
 const club=await cricket.team(user,teamId);
 if(!club.isOwner||!club.members)throw new ApiError(403,'Only the registered team owner can enter a squad.');
 check(ids.length>=11&&ids.length<=15&&new Set(ids).size===ids.length,'Choose 11–15 distinct members.');
 if(suspendedPlayerIds?.length){
  check(!ids.some(id=>suspendedPlayerIds.includes(id)),'A selected player is currently suspended and ineligible.');
 }
 const roster=new Map(club.members.map(m=>[m.id,m.scoreName]));
 const players=ids.map(id=>{const name=roster.get(id);check(name,'Membership changed. Resubmit the squad.');return name});
 const roles=Object.fromEntries(Object.entries(club.roles??{}).filter(([name])=>players.includes(name)));
 const xi=players.slice(0,11);
 check(club.captain&&club.keeper&&xi.includes(club.captain)&&xi.includes(club.keeper),'Include the registered captain and keeper in the starting XI.');
 const ts=new Date().toISOString();
 return {owner:user,ids,team:{id:club.id,name:club.name,players,captain:club.captain,keeper:club.keeper,roles},status:'pending',snapshotVersion,submittedAt:ts,updatedAt:ts};
}
export function visibleTournament(t:Stored,owner:boolean){
 const {applications,applicationHistory,history,statusNotifications,suspendedPlayerIds,...base}=t;
 void statusNotifications;
 void suspendedPlayerIds;
 return owner?{...base,history,entries:applications?.map(({team,status,reason,snapshotVersion})=>({team,status,reason,snapshotVersion})),applicationHistory:applicationHistory?.map(({team,status,reason,snapshotVersion})=>({team,status,reason,snapshotVersion}))}:base;
}
export async function transition(t:Stored,view:TournamentView,p:z.infer<typeof controlSchema>,cricket?:Pick<Cricket,'team'>):Promise<Stored>{
 const phase=t.phase??'live';
 check(!t.archived&&!view.finished&&phase!=='cancelled','Tournament is closed.');
 const next={...t};
 let action:string=p.kind;
 if(p.kind==='approve'||p.kind==='reject'||p.kind==='request-changes'||p.kind==='waitlist'){
  check(phase==='registration','Registration has closed.');
  const entries=t.applications??[],entry=entries.find(e=>e.team.id===p.team);
  check(entry&&entry.status!=='rejected'&&entry.status!=='withdrawn'&&entry.status!=='disqualified','Application unavailable.');
  action+=' · '+entry.team.name;
  const ts=new Date().toISOString();
  if(p.kind==='approve'){
   check((entry.status==='pending'||entry.status==='waitlisted')&&cricket,'Application already reviewed.');
   const current=await snapshot(cricket,entry.owner,p.team,entry.ids,entry.snapshotVersion??1,t.suspendedPlayerIds);
   check(JSON.stringify(current.team.players)===JSON.stringify(entry.team.players)&&current.team.name===entry.team.name,'Squad changed. Request a new application.');
   const approved=entries.filter(e=>e.status==='approved');
   check(entry.ids.length<=(t.squadSize??15),'Squad exceeds the tournament limit.');
   check(approved.length<Math.min(t.maxTeams??64,getFormatLimit(t.format).maxTeams),'Tournament is full.');
   check(!approved.some(e=>e.ids.some(id=>entry.ids.includes(id))),'A member already represents another team.');
   check(!approved.some(e=>e.team.name.toLowerCase()===entry.team.name.toLowerCase()),'A team with this name already qualified.');
   next.applications=entries.map(e=>e===entry?{...current,status:'approved',updatedAt:ts}:e);
  }else if(p.kind==='request-changes'){
   next.applications=entries.map(e=>e===entry?{...e,status:'changes-requested',reason:p.reason,updatedAt:ts}:e);
  }else if(p.kind==='waitlist'){
   next.applications=entries.map(e=>e===entry?{...e,status:'waitlisted',reason:p.reason??'Added to waitlist',updatedAt:ts}:e);
  }else next.applications=entries.map(e=>e===entry?{...e,status:'rejected',reason:p.reason,updatedAt:ts}:e);
  const label=p.kind==='approve'?'approved':p.kind==='request-changes'?'changes requested':p.kind==='waitlist'?'waitlisted':'rejected';
  const note:StatusNotification={
   id:`reg:${t.id}:${entry.team.id}:${p.kind}:${entry.snapshotVersion??1}:${ts}`,
   userId:entry.owner,
   teamId:entry.team.id,
   category:'registration',
   title:`${entry.team.name} — ${label}`,
   body:('reason' in p&&p.reason)?`${t.name}: ${p.reason}`:`Your registration for ${t.name} is now ${label}.`,
   createdAt:ts,
  };
  next.statusNotifications=[note,...(t.statusNotifications??[])].slice(0,200);
 }else if(p.kind==='close'){
  check(phase==='registration','Already closed.');
  check(!t.applications?.some(e=>e.status==='pending'),'Review pending teams first.');
  next.teams=t.applications?.filter(e=>e.status==='approved').map(e=>e.team)??[];
  next.phase='scheduled';
  try{validateTournament(next)}catch(e){throw new ApiError(400,String(e))}
  check(cricket,'Registered teams unavailable.');
  const approved=t.applications?.filter(entry=>entry.status==='approved')??[];
  for(const entry of approved){
   let current:Entry;
   try{
    current=await snapshot(cricket,entry.owner,entry.team.id,entry.ids);
   }catch(e){
    const detail=e instanceof Error?e.message:'Roster changed.';
    throw new ApiError(409,`${entry.team.name}: ${detail} Remove and re-approve this team to refresh its squad.`);
   }
   check(JSON.stringify(current.team.players)===JSON.stringify(entry.team.players)&&current.team.name===entry.team.name&&current.team.captain===entry.team.captain&&current.team.keeper===entry.team.keeper,entry.team.name+' changed. Return the application for review.');
  }
  next.applicationHistory=[...(t.applicationHistory??[]),...(t.applications??[])];
  delete next.applications;
 }else if(p.kind==='disqualify'){
  try{
   return applyDisciplineStatus(t,view,{teamId:p.team,targetStatus:p.targetStatus??'disqualified',reason:p.reason,policy:p.policy}).tournament;
  }catch(e){throw new ApiError(409,e instanceof Error?e.message:'Invalid discipline change')}
 }else if(p.kind==='reinstate'){
  try{
   return reinstateTeam(t,view,p.team,p.reason);
  }catch(e){throw new ApiError(409,e instanceof Error?e.message:'Cannot reinstate team')}
 }else{
  try{const changed:Stored=changeCompetition(t,view,p);if(p.kind==='cancel')delete changed.applications;return changed}catch(e){throw new ApiError(409,e instanceof Error?e.message:'Invalid change')}
 }
 next.history=[...(t.history??[]),{action,reason:'reason' in p?(p.reason??''):'',at:new Date().toISOString()}].slice(-100);
 return next;
}
