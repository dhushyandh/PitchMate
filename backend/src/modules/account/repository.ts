import {missingSchema} from '../../core/database-errors.ts';
import {ApiError} from '../../core/errors.ts';
import type {SupabaseClient} from '@supabase/supabase-js';
export type DeletionRequest={requestId:string;requestedAt:string};
export interface AccountRepository {
 active(user:string):Promise<boolean|null>;
 status(user:string):Promise<DeletionRequest|null>;
 request(user:string):Promise<DeletionRequest>;
}
export function createAccountRepository(client:SupabaseClient):AccountRepository {
 const status=async(user:string)=>{
  const {data,error}=await client.from('account_deletion_requests').select('request_id,requested_at').eq('user_id',user).maybeSingle();
  if(error&&missingSchema(error))throw new ApiError(503,'Account deletion migration required');if(error)throw error;
  return data?{requestId:data.request_id as string,requestedAt:data.requested_at as string}:null;
 };
 return {
  async active(user){const {data,error}=await client.rpc('pitchmate_account_active',{p_user:user});if(error&&missingSchema(error))return null;if(error)throw error;return data===true},
  status,
  async request(user){
   const {error}=await client.from('account_deletion_requests').upsert({user_id:user},{onConflict:'user_id',ignoreDuplicates:true});
   if(error&&missingSchema(error))throw new ApiError(503,'Account deletion migration required');if(error)throw error;
   const result=await status(user);if(!result)throw new Error('Account deletion request missing');return result;
  }
 };
}
