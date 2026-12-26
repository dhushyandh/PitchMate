import { ABSOLUTE_MAX_TEAMS, FORMAT_LIMITS } from '../../../../shared/tournament/limits.ts';
import {z} from 'zod';
import {ApiError} from '../matches/service.ts';
import {commandSchema,matchConfigSchema,teamSchema,idSchema,nameSchema} from '../../schemas.ts';
import {validateTournament} from '../../../../shared/tournament/index.ts';
import {derive,type Event} from '../../../../shared/scoring-engine/index.ts';
import {backupKey,sameBackup,validBackupKey,type BackupRecord,type BackupItem,type BackupHead,type BackupPage} from '../../../../shared/backup/types.ts';

const keySchema=z.string().refine(validBackupKey);
const localTeam=teamSchema.extend({players:z.array(nameSchema).max(100)});
const localConfig=matchConfigSchema.extend({teams:z.tuple([localTeam,localTeam]),battingOnly:z.literal(true).optional()});
const localCommand=z.union([commandSchema,z.object({type:z.literal('record-opponent'),runs:z.number().int().min(0).max(2000)}).strict()]);
const eventSchema=z.object({id:idSchema,at:z.string().max(40)}).passthrough().superRefine((e,ctx)=>{
 const {id,at,...command}=e;void id;void at;
 if(!localCommand.safeParse(command).success)ctx.addIssue({code:'custom',message:'Invalid local event'});
}).transform(e=>e as Event);
const fixtureEdit=z.object({durationMinutes:z.number().int().min(30).max(600).optional(),locked:z.literal(true).optional(),date:z.string().max(10).optional(),time:z.string().max(5).optional(),ground:z.string().max(150).optional(),noResult:z.literal(true).optional(),tieWinnerId:idSchema.optional()}).strict();
export const tournamentSchema=z.object({
 registrationDeadline:z.iso.datetime().optional(),groupCount:z.number().int().min(2).max(16).optional(),phase:z.enum(['scheduled','live','paused','cancelled']).optional(),
 disciplinePolicies:z.record(idSchema,z.enum(["preserve-and-walkover","exclude-from-standings"])).optional(),
 excluded:z.array(idSchema).max(ABSOLUTE_MAX_TEAMS).optional(),bracketSeeds:z.array(idSchema).max(ABSOLUTE_MAX_TEAMS).optional(),
 history:z.array(z.object({action:z.string().max(250),reason:z.string().max(200),at:z.string().max(40)}).strict()).max(100).optional(),
 rules:z.literal('eleven').optional(),id:z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),name:z.string().trim().min(1).max(70),format:z.enum(Object.keys(FORMAT_LIMITS) as (keyof typeof FORMAT_LIMITS)[]),teams:z.array(localTeam).min(2).max(ABSOLUTE_MAX_TEAMS),overs:z.number().int().min(1).max(100),playersPerSide:z.number().int().min(2).max(30),ground:z.string().max(150),createdAt:z.string().max(40),edits:z.record(z.string().max(30),fixtureEdit),archived:z.literal(true).optional()}).strict();
export const localMatchSchema=z.object({config:localConfig,events:z.array(eventSchema).max(8000)}).strict();
const recordSchema=z.discriminatedUnion('kind',[
 z.object({kind:z.literal('match'),match:localMatchSchema}).strict(),
 z.object({kind:z.literal('team'),team:localTeam.extend({deleted:z.literal(true).optional()})}).strict(),
 z.object({kind:z.literal('tournament'),tournament:tournamentSchema}).strict(),
 z.object({kind:z.literal('identity'),link:z.object({teamId:idSchema,names:z.array(nameSchema).min(1).max(100)}).strict()}).strict(),
 z.object({kind:z.literal('profile'),name:z.string().max(100)}).strict()
]);
export const backupPutSchema=z.object({expectedVersion:z.number().int().min(0).max(2147483646),record:recordSchema}).strict();
export const backupKeySchema=keySchema;
export const backupListSchema=z.object({after:keySchema.optional()}).strict();
export type BackupRepository={
 list(user:string,after:string|undefined,limit:number):Promise<BackupHead[]>;
 get(user:string,key:string):Promise<BackupItem|null>;
 create(user:string,key:string,record:BackupRecord):Promise<boolean>;
 save(user:string,key:string,version:number,record:BackupRecord):Promise<BackupItem|null>;
};

export class PersonalBackup {
 private repo:BackupRepository;
 constructor(repo:BackupRepository){this.repo=repo}
 async list(user:string,after?:string):Promise<BackupPage>{
  const rows=await this.repo.list(user,after,51);
  const items=rows.slice(0,50);
  return {items,next:rows.length>50?items.at(-1)!.key:null};
 }
 async read(user:string,key:string){
  const item=await this.repo.get(user,key);
  if(!item)throw new ApiError(404,'Backup item not found');
  return item;
 }
 async put(user:string,key:string,record:BackupRecord,expectedVersion:number):Promise<BackupItem>{
  if(backupKey(record)!==key||!validBackupKey(key))throw new ApiError(400,'Backup record does not match its key');
  if(record.kind==='tournament'){try{validateTournament(record.tournament)}catch{throw new ApiError(400,'Invalid tournament fixture data')}}
  if(record.kind==='match'){
   if(new Set(record.match.events.map(e=>e.id)).size!==record.match.events.length)throw new ApiError(400,'Duplicate match event ID');
   try{derive(record.match)}catch{throw new ApiError(400,'Invalid recorded match history')}
  }
  const prior=await this.repo.get(user,key);
  // Lost network responses and retries are safe, even with an older expected version.
  if(prior&&sameBackup(prior.record,record))return prior;
  if((prior?.version??0)!==expectedVersion)throw new ApiError(409,'Backup changed on another phone');
  if(prior){const saved=await this.repo.save(user,key,expectedVersion,record);if(saved)return saved}
  else if(await this.repo.create(user,key,record)){const created=await this.read(user,key);if(sameBackup(created.record,record))return created}
  const latest=await this.repo.get(user,key);
  if(latest&&sameBackup(latest.record,record))return latest;
  throw new ApiError(409,'Backup changed on another phone');
 }
}
