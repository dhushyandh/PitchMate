import {createClient} from '@supabase/supabase-js';
import {ApiError,type MatchRepository,type MatchListRow,type Row} from './collaboration.ts';
import type {CricketRepository,ClubRow,RosterMember} from './cricket.ts';
import type {BackupRepository} from './backup.ts';
import type {BackupRecord,BackupItem,BackupHead} from '../../shared/backup/types.ts';
import type {LiveRepository,LiveBundle,LiveMeta,SlotRow} from './live-tournament.ts';
import type {LiveListItem} from '../../shared/live-tournament/types.ts';
import type {CricketProfile} from '../../shared/cricket/types.ts';
export function createCloud(url:string,key:string){
 const client=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
 const repo:MatchRepository={
  async get(id){const {data,error}=await client.from('matches').select('*').eq('id',id).maybeSingle();if(error)throw error;return data as Row|null},
  async list(user,filter,offset,limit){
   let q=client.from('matches').select('id,config,scorecard,active_scorer_id,representative_a_id,representative_b_id,confirmations,updated_at').or(`representative_a_id.eq.${user},representative_b_id.eq.${user}`);
   if(filter==='Completed')q=q.eq('scorecard->>phase','completed');else if(filter==='Live')q=q.neq('scorecard->>phase','completed');
   const {data,error}=await q.order('updated_at',{ascending:false}).order('id').range(offset,offset+limit-1);
   if(error)throw error;return data as MatchListRow[];
  },
  async create(row){const {error}=await client.from('matches').insert(row);if(error?.code==='23505')return false;if(error)throw error;return true},
  async save(row,version,delta){
   if(delta){
    const {data,error}=await client.rpc('commit_match_score',{
     p_id:row.id,p_version:version,p_epoch:row.scoring_epoch,p_actor:row.active_scorer_id,
     p_event:delta.event??null,p_correction:delta.correction??null,
     p_scorecard:row.scorecard,p_updated:row.updated_at
    });
    if(error?.code==='23505')return false;
    if(error)throw error;
    return data===true;
   }
   const {id,owner_id,...patch}=row;void owner_id;
   const {data,error}=await client.from('matches').update(patch).eq('id',id).eq('version',version).select('version').maybeSingle();
   if(error)throw error;return !!data
  }
 };
 const authenticate=async(token:string)=>{const {data,error}=await client.auth.getUser(token);return !error?data.user?.id??null:null};
 const cricketRepo:CricketRepository={
  async profile(userId){const {data,error}=await client.from('cricket_profiles').select('display_name,role,batting_hand,bowling_style,location').eq('user_id',userId).maybeSingle();if(error)throw error;return data?{displayName:data.display_name,role:data.role,battingHand:data.batting_hand,bowlingStyle:data.bowling_style,location:data.location} as CricketProfile:null},
  async saveProfile(userId,p){const {error}=await client.from('cricket_profiles').upsert({user_id:userId,display_name:p.displayName,role:p.role,batting_hand:p.battingHand,bowling_style:p.bowlingStyle,location:p.location,updated_at:new Date().toISOString()});if(error)throw error},
  async getTeam(id){const {data,error}=await client.from('cricket_teams').select('*').eq('id',id).maybeSingle();if(error)throw error;return data as ClubRow|null},
  async getTeamByHash(hash){const {data,error}=await client.from('cricket_teams').select('id,name,owner_id').eq('code_hash',hash).maybeSingle();if(error)throw error;return data as ClubRow|null},
  async teamsFor(userId){const {data,error}=await client.from('cricket_members').select('team_id').eq('user_id',userId);if(error)throw error;if(!data?.length)return [];const r=await client.from('cricket_teams').select('id,name,owner_id').in('id',data.map(m=>m.team_id)).order('name');if(r.error)throw r.error;return r.data as ClubRow[]},
  async roster(id){const {data,error}=await client.from('cricket_members').select('user_id').eq('team_id',id);if(error)throw error;if(!data?.length)return [];const p=await client.from('cricket_profiles').select('user_id,display_name').in('user_id',data.map(m=>m.user_id));if(p.error)throw p.error;return p.data.map(r=>({userId:r.user_id,displayName:r.display_name})) as RosterMember[]},
  async createTeam(id,owner,name,hash){const {error}=await client.rpc('create_cricket_team',{p_id:id,p_owner:owner,p_name:name,p_hash:hash});if(error)throw error},
  async joinTeam(userId,hash){const {data,error}=await client.rpc('join_cricket_team',{p_user:userId,p_hash:hash});if(error){if(error.code==='P0001')throw new ApiError(409,'Team is full.');throw error}return data as string|null},
  async deleteTeam(id,owner){
   const {data,error}=await client.from('cricket_teams').delete().eq('id',id).eq('owner_id',owner).select('id').maybeSingle();
   if(error)throw error;return !!data;
  },
  async setRole(id,owner,role,member){
   const {data,error}=await client.from('cricket_teams').update({[role+'_id']:member}).eq('id',id).eq('owner_id',owner).select('id').maybeSingle();
   if(error?.code==='23503')return false;
   if(error)throw error;return !!data;
  },
  async renameTeam(id,owner,name){const {data,error}=await client.from('cricket_teams').update({name}).eq('id',id).eq('owner_id',owner).select('id').maybeSingle();if(error)throw error;return !!data},
  async removeMember(id,user){const {data,error}=await client.from('cricket_members').delete().eq('team_id',id).eq('user_id',user).select('user_id').maybeSingle();if(error)throw error;return !!data},
  async rotateCode(id,owner,hash){const {data,error}=await client.from('cricket_teams').update({code_hash:hash}).eq('id',id).eq('owner_id',owner).select('id').maybeSingle();if(error)throw error;return !!data},
  async completedMatchesFor(userId){const rows:Row[]=[];const page=50;for(let offset=0;;offset+=page){const {data,error}=await client.from('matches').select('*').contains('player_links',JSON.stringify([{userId}])).eq('scorecard->>phase','completed').order('updated_at',{ascending:false}).order('id').range(offset,offset+page-1);if(error)throw error;rows.push(...(data as Row[]));if(data.length<page)break}return rows}
 };
 const head=(r:{key:string;version:number;updated_at:string}):BackupHead=>({key:r.key,version:r.version,updatedAt:r.updated_at});
 const item=(r:{key:string;version:number;updated_at:string;record:BackupRecord}):BackupItem=>({...head(r),record:r.record});
 const putBackup=async(user:string,key:string,version:number,record:BackupRecord)=>{const {data,error}=await client.rpc('put_personal_backup',{p_user_id:user,p_key:key,p_expected_version:version,p_record:record});if(error?.code==='P0001')throw new ApiError(409,'Personal backup limit reached');if(error)throw error;return data?item(data):null};
 const backupRepo:BackupRepository={
  async list(user,after,limit){let q=client.from('personal_backups').select('key,version,updated_at').eq('user_id',user).order('key').limit(limit);if(after)q=q.gt('key',after);const {data,error}=await q;if(error)throw error;return data.map(head)},
  async get(user,key){const {data,error}=await client.from('personal_backups').select('key,version,updated_at,record').eq('user_id',user).eq('key',key).maybeSingle();if(error)throw error;return data?item(data):null},
  async create(user,key,record){return !!(await putBackup(user,key,0,record))},
  async save(user,key,version,record){return putBackup(user,key,version,record)}
 };
 const liveError=(error:{code?:string;message?:string}):never=>{if(['42P01','42883','PGRST202','PGRST205'].includes(error.code??''))throw new ApiError(503,'Live tournament database migration 0008 is required.');throw error};
 const liveRepo:LiveRepository={
  async meta(id){const {data,error}=await client.from('live_tournaments').select('id,owner_id,source_id,tournament,published,revision').eq('id',id).maybeSingle();if(error)liveError(error);return data as LiveMeta|null},
  async bundle(id){const {data,error}=await client.rpc('read_live_tournament',{p_id:id});if(error)liveError(error);return data as LiveBundle|null},
  async slot(id,key){const {data,error}=await client.from('live_tournament_fixtures').select('fixture_key,version,match,summary,scorer_id,invite_hash,invite_expires').eq('tournament_id',id).eq('fixture_key',key).maybeSingle();if(error)liveError(error);return data?{...data,key:data.fixture_key,config:data.match?.config??null} as SlotRow:null},
  async list(user,offset){const {data,error}=await client.rpc('list_live_tournaments',{p_user:user,p_offset:offset});if(error)liveError(error);return data as LiveListItem[]},
  async findSource(user,source){const {data,error}=await client.from('live_tournaments').select('id').eq('owner_id',user).eq('source_id',source).maybeSingle();if(error)liveError(error);return data?.id??null},
  async create(meta,slots){const {data,error}=await client.rpc('create_live_tournament',{p_meta:meta,p_slots:slots});if(error?.code==='P0001')throw new ApiError(409,'Live tournament limit reached');if(error)liveError(error);return !!data},
  async change(c){const {data,error}=await client.rpc('change_live_tournament',{p_id:c.id,p_revision:c.revision,p_key:c.key??null,p_version:c.version??null,p_slot:c.slot??null,p_tournament:c.tournament??null,p_published:c.published??null,p_bump:c.bump});if(error)liveError(error);return !!data}
 };
 return {repo,authenticate,cricketRepo,backupRepo,liveRepo,ping:async()=>{const {error}=await client.from('matches').select('id').limit(1);if(error)throw error}};
}
