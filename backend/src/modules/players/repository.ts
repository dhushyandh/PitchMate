import {missingSchema} from '../../core/database-errors.ts';
import type {SupabaseClient} from '@supabase/supabase-js';
import {ApiError,type Row} from '../matches/service.ts';
import type {CricketRepository,ClubRow,RosterMember} from './service.ts';
import type {CricketProfile,CareerStats} from '../../../../shared/cricket/types.ts';
export function createPlayersRepository(client:SupabaseClient){
 const cricketRepo:CricketRepository={
  async profile(userId){const {data,error}=await client.from('cricket_profiles').select('display_name,role,batting_hand,bowling_style,location').eq('user_id',userId).maybeSingle();if(error)throw error;return data?{displayName:data.display_name,role:data.role,battingHand:data.batting_hand,bowlingStyle:data.bowling_style,location:data.location} as CricketProfile:null},
  async saveProfile(userId,p){const {error}=await client.from('cricket_profiles').upsert({user_id:userId,display_name:p.displayName,role:p.role,batting_hand:p.battingHand,bowling_style:p.bowlingStyle,location:p.location,updated_at:new Date().toISOString()});if(error)throw error},
  async getTeam(id){const {data,error}=await client.from('cricket_teams').select('*').eq('id',id).maybeSingle();if(error)throw error;return data as ClubRow|null},
  async getTeamByHash(hash){const {data,error}=await client.from('cricket_teams').select('id,name,owner_id').eq('code_hash',hash).maybeSingle();if(error)throw error;return data as ClubRow|null},
  async teamsFor(userId){
   const [{data:mem,error:mErr},{data:owned,error:oErr}]=await Promise.all([
    client.from('cricket_members').select('team_id').eq('user_id',userId),
    client.from('cricket_teams').select('id,name,owner_id').eq('owner_id',userId),
   ]);
   if(mErr)throw mErr;if(oErr)throw oErr;
   const ownedRows=(owned??[]) as ClubRow[];
   const ownedIds=new Set(ownedRows.map(t=>t.id));
   const extraIds=(mem??[]).map(m=>m.team_id).filter(id=>!ownedIds.has(id));
   let extraRows:ClubRow[]=[];
   if(extraIds.length){
    const r=await client.from('cricket_teams').select('id,name,owner_id').in('id',extraIds);
    if(r.error)throw r.error;
    extraRows=(r.data??[]) as ClubRow[];
   }
   return [...ownedRows,...extraRows].sort((a,b)=>a.name.localeCompare(b.name));
  },
  async roster(id){const {data,error}=await client.from('cricket_members').select('user_id').eq('team_id',id);if(error)throw error;if(!data?.length)return [];const p=await client.from('cricket_profiles').select('user_id,display_name,role').in('user_id',data.map(m=>m.user_id));if(p.error)throw p.error;return p.data.map(r=>({userId:r.user_id,displayName:r.display_name,role:r.role})) as RosterMember[]},
  async createTeam(id,owner,name,hash){const {error}=await client.rpc('create_cricket_team',{p_id:id,p_owner:owner,p_name:name,p_hash:hash});if(error)throw error},
  async joinTeam(userId,hash){const {data,error}=await client.rpc('join_cricket_team',{p_user:userId,p_hash:hash});if(error){if(error.code==='P0001')throw new ApiError(409,'Team is full.');throw error}return data as string|null},
  async deleteTeam(id,owner){
   const {data,error}=await client.from('cricket_teams').delete().eq('id',id).eq('owner_id',owner).select('id').maybeSingle();
   if(error)throw error;return !!data;
  },
  async setRole(id,owner,role,member){
   const col=role==='vice-captain'?'vice_captain_id':role+'_id';
   const {data,error}=await client.from('cricket_teams').update({[col]:member}).eq('id',id).or(`owner_id.eq.${owner},manager_ids.cs.{${owner}}`).select('id').maybeSingle();
   if(error?.code==='23503')return false;
   if(error)throw error;return !!data;
  },
  async transferOwner(id,owner,newOwner){
   const {data,error}=await client.from('cricket_teams').update({owner_id:newOwner}).eq('id',id).eq('owner_id',owner).select('id').maybeSingle();
   if(error)throw error;return !!data;
  },
  async teamMatches(id){
   const {data,error}=await client.from('matches').select('*').contains('config->teams',JSON.stringify([{id}])).eq('scorecard->>phase','completed').order('updated_at',{ascending:false}).order('id').limit(100);
   if(error)throw error;
   return (data??[]) as Row[];
  },
  async renameTeam(id,owner,name){const {data,error}=await client.from('cricket_teams').update({name}).eq('id',id).eq('owner_id',owner).select('id').maybeSingle();if(error)throw error;return !!data},
  async removeMember(id,user){const {data,error}=await client.from('cricket_members').delete().eq('team_id',id).eq('user_id',user).select('user_id').maybeSingle();if(error)throw error;return !!data},
  async rotateCode(id,owner,hash){const {data,error}=await client.from('cricket_teams').update({code_hash:hash}).eq('id',id).eq('owner_id',owner).select('id').maybeSingle();if(error)throw error;return !!data},
  async career(userId){const {data,error}=await client.rpc('read_player_career',{p_user:userId});if(error&&missingSchema(error))return null;if(error)throw error;return data as CareerStats|null},
  async completedMatchesFor(userId){const rows:Row[]=[];const page=50;for(let offset=0;;offset+=page){const {data,error}=await client.from('matches').select('*').contains('player_links',JSON.stringify([{userId}])).eq('scorecard->>phase','completed').order('updated_at',{ascending:false}).order('id').range(offset,offset+page-1);if(error)throw error;rows.push(...(data as Row[]));if(data.length<page)break}return rows}
 };
 return cricketRepo;
}
