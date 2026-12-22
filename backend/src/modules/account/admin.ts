// Operator-only. Never execute automatically from an API request.
import {createClient} from '@supabase/supabase-js';
import {loadConfig} from '../../config.ts';
const config=loadConfig();
if(!config.cloud)throw new Error('Cloud configuration required');
const client=createClient(config.cloud.supabaseUrl,config.cloud.serviceRoleKey,{auth:{persistSession:false,autoRefreshToken:false}});
const args=process.argv.slice(2);
if(args.length===1&&args[0]==='--list'){
 const {data,error}=await client.from('account_deletion_requests').select('request_id,requested_at,user_id').order('requested_at').limit(100);
 if(error)throw error;console.table(data);
}else if(args.length===3&&args[0]==='--confirm'&&args[2]==='--reviewed-shared-records'&&/^[0-9a-f-]{36}$/i.test(args[1])){
 const {data,error}=await client.from('account_deletion_requests').select('user_id').eq('request_id',args[1]).maybeSingle();
 if(error)throw error;
 if(!data)throw new Error('No pending request matches this ID');
 const result=await client.auth.admin.deleteUser(data.user_id,false);
 if(result.error)throw result.error;
 console.log('Account deleted. Request and private profile/backup rows removed.');
}else{throw new Error('Use --list or --confirm REQUEST_ID --reviewed-shared-records after reviewing account ownership and personal data.')}
