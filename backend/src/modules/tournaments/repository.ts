import {registrationState} from './control.ts';
import {missingSchema} from '../../core/database-errors.ts';
import type {SupabaseClient} from '@supabase/supabase-js';
import {ApiError} from '../matches/service.ts';
import type {LiveRepository,LiveBundle,LiveMeta,SlotRow} from './service.ts';
import type {LiveListItem} from '../../../../shared/live-tournament/types.ts';
export function createTournamentsRepository(client:SupabaseClient){
 const liveError=(error:{code?:string;message?:string}):never=>{if(['42P01','42883','PGRST202','PGRST205'].includes(error.code??''))throw new ApiError(503,'Live tournament database migration 0008 is required.');throw error};
 const liveRepo:LiveRepository={
  async liveFeed(q,format,offset,limit){
   const {data,error}=await client.rpc('pm_live_feed',{search_text:q,format_filter:format,page_offset:offset,page_size:limit});
   if(error)throw error;
   return data??[];
  },
  async discover(offset){
   const {data,error}=await client.from('live_tournaments').select('id,tournament').eq('published',true).eq('tournament->>listed','true').order('created_at',{ascending:false}).order('id').range(offset,offset+24);
   if(error)liveError(error);
   return (data??[]).map(({id,tournament:t})=>({id,name:t.name,format:t.format,overs:t.overs,ground:t.ground,
    registrationState:t.phase==='registration'?registrationState(t):undefined,
    phase:!t.phase||t.phase==='live'?'Published':t.phase,count:t.phase==='registration'?t.applications.filter((a:{status:string})=>a.status==='approved').length:t.teams.length}));
  },
  async schedule(id,revision,t,keys){
   const {data,error}=await client.rpc('schedule_tournament',{p_id:id,p_revision:revision,p_tournament:t,p_keys:keys});
   if(error)liveError(error);return data===true;
  },
  async meta(id){const {data,error}=await client.from('live_tournaments').select('id,owner_id,source_id,tournament,published,revision').eq('id',id).maybeSingle();if(error)liveError(error);return data as LiveMeta|null},
  async bundle(id){const {data,error}=await client.rpc('read_live_tournament',{p_id:id});if(error)liveError(error);return data as LiveBundle|null},
  async slot(id,key){const {data,error}=await client.from('live_tournament_fixtures').select('fixture_key,version,match,summary,scorer_id,invite_hash,invite_expires').eq('tournament_id',id).eq('fixture_key',key).maybeSingle();if(error)liveError(error);return data?{...data,key:data.fixture_key,config:data.match?.config??null} as SlotRow:null},
  async list(user,offset){const {data,error}=await client.rpc('list_live_tournaments',{p_user:user,p_offset:offset});if(error)liveError(error);return data as LiveListItem[]},
  async findSource(user,source){const {data,error}=await client.from('live_tournaments').select('id').eq('owner_id',user).eq('source_id',source).maybeSingle();if(error)liveError(error);return data?.id??null},
  async create(meta,slots){const {data,error}=await client.rpc('create_live_tournament',{p_meta:meta,p_slots:slots});if(error?.code==='P0001')throw new ApiError(409,'Live tournament limit reached');if(error)liveError(error);return !!data},
  async change(c){if(c.delta&&c.slot&&c.key){const {data,error}=await client.rpc('commit_fixture_score',{p_id:c.id,p_revision:c.revision,p_key:c.key,p_version:c.version,p_actor:c.delta.actor,p_event:c.delta.event??null,p_undo:c.delta.undo??null,p_summary:c.slot.summary,p_bump:c.bump});if(error?.code==='23505')return false;if(!error)return data===true;if(!missingSchema(error))liveError(error)}const {data,error}=await client.rpc('change_live_tournament',{p_id:c.id,p_revision:c.revision,p_key:c.key??null,p_version:c.version??null,p_slot:c.slot??null,p_tournament:c.tournament??null,p_published:c.published??null,p_bump:c.bump});if(error)liveError(error);return !!data}
 };
 return liveRepo;
}
