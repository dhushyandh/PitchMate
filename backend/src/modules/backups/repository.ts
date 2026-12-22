import type {SupabaseClient} from '@supabase/supabase-js';
import {ApiError} from '../matches/service.ts';
import type {BackupRepository} from './service.ts';
import type {BackupRecord,BackupItem,BackupHead} from '../../../../shared/backup/types.ts';
export function createBackupsRepository(client:SupabaseClient){
 const head=(r:{key:string;version:number;updated_at:string}):BackupHead=>({key:r.key,version:r.version,updatedAt:r.updated_at});
 const item=(r:{key:string;version:number;updated_at:string;record:BackupRecord}):BackupItem=>({...head(r),record:r.record});
 const putBackup=async(user:string,key:string,version:number,record:BackupRecord)=>{const {data,error}=await client.rpc('put_personal_backup',{p_user_id:user,p_key:key,p_expected_version:version,p_record:record});if(error?.code==='P0001')throw new ApiError(409,'Personal backup limit reached');if(error)throw error;return data?item(data):null};
 const backupRepo:BackupRepository={
  async list(user,after,limit){let q=client.from('personal_backups').select('key,version,updated_at').eq('user_id',user).order('key').limit(limit);if(after)q=q.gt('key',after);const {data,error}=await q;if(error)throw error;return data.map(head)},
  async get(user,key){const {data,error}=await client.from('personal_backups').select('key,version,updated_at,record').eq('user_id',user).eq('key',key).maybeSingle();if(error)throw error;return data?item(data):null},
  async create(user,key,record){return !!(await putBackup(user,key,0,record))},
  async save(user,key,version,record){return putBackup(user,key,version,record)}
 };
 return backupRepo;
}
