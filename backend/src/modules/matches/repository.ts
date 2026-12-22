import {missingSchema} from '../../core/database-errors.ts';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {MatchRepository,MatchListRow,ViewerRow,Row} from './service.ts';
export function createMatchesRepository(client:SupabaseClient){
 const repo:MatchRepository={
  async viewerRow(id){const {data,error}=await client.from('matches').select('id,config,scorecard,version,representative_a_id,representative_b_id,confirmations,viewer_invite,verified_at').eq('id',id).maybeSingle();if(error&&missingSchema(error))return repo.get(id);if(error)throw error;return data as ViewerRow|null},
  async get(id){const {data,error}=await client.from('matches').select('*').eq('id',id).maybeSingle();if(error)throw error;return data as Row|null},
  async list(user,filter,offset,limit){
   const query=async(includeVerified:boolean)=>{
    let q=client.from('matches').select('id,config,scorecard,active_scorer_id,representative_a_id,representative_b_id,confirmations,updated_at'+(includeVerified?',verified_at':'')).or(`representative_a_id.eq.${user},representative_b_id.eq.${user}`);
    if(filter==='Completed')q=q.eq('scorecard->>phase','completed');else if(filter==='Live')q=q.neq('scorecard->>phase','completed');
    return q.order('updated_at',{ascending:false}).order('id').range(offset,offset+limit-1);
   };
   let {data,error}=await query(true);if(error&&missingSchema(error))({data,error}=await query(false));
   if(error)throw error;return data as unknown as MatchListRow[];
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
 return repo;
}
