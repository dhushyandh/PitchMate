// Local, operator-invoked setup tool; never imported into the Expo app or deployed Express API.
import {pathToFileURL} from 'node:url';

export type GoogleConfiguration={projectRef:string;clientId:string;clientSecret:string;accessToken:string;redirects:string[]};
export function readGoogleConfig(env:Record<string,string|undefined>):GoogleConfiguration{
 const projectRef=env.SUPABASE_PROJECT_REF?.trim()??'';
 const clientId=env.GOOGLE_CLIENT_ID?.trim()??'',clientSecret=env.GOOGLE_CLIENT_SECRET?.trim()??'';
 const accessToken=env.SUPABASE_ACCESS_TOKEN?.trim()??'';
 if(!/^[a-z0-9]{20}$/.test(projectRef))throw new Error('Set SUPABASE_PROJECT_REF to your 20-character project reference.');
 if(!/^[\w.-]+\.apps\.googleusercontent\.com$/.test(clientId)||!clientSecret||/^(your|replace|example|<)/i.test(clientSecret))throw new Error('Set your Google Web application Client ID and Secret.');
 const redirects=['pitchmate://auth-callback'];
 for(const origin of (env.PITCHMATE_WEB_ORIGINS??'').split(',').map(s=>s.trim()).filter(Boolean)){
  let url:URL;try{url=new URL(origin)}catch{throw new Error('PITCHMATE_WEB_ORIGINS must contain valid exact web origins.')}
  if(url.username||url.password||url.pathname!=='/'||url.search||url.hash||origin.includes('*')||!(url.protocol==='https:'||(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname))))throw new Error('Use exact HTTPS web origins (HTTP allowed only on localhost).');
  redirects.push(url.origin+'/auth-callback');
 }
 return {projectRef,clientId,clientSecret,accessToken,redirects:[...new Set(redirects)]}
}
export function buildGooglePatch(config:GoogleConfiguration,existing:string|null){
 // Preserve all existing allowlist entries, including those unrelated to Google.
 const allowList=[...new Set([...(existing??'').split(',').map(s=>s.trim()).filter(Boolean),...config.redirects])];
 return {external_google_enabled:true,external_google_client_id:config.clientId,external_google_secret:config.clientSecret,uri_allow_list:allowList.join(',')}
}
export async function applyGoogle(config:GoogleConfiguration,request:typeof fetch=fetch):Promise<void>{
 if(!config.accessToken)throw new Error('Set SUPABASE_ACCESS_TOKEN for --apply, or configure Google in the dashboard.');
 const endpoint='https://api.supabase.com/v1/projects/'+config.projectRef+'/config/auth';
 const headers={Authorization:'Bearer '+config.accessToken,'Content-Type':'application/json'};
 const current=await request(endpoint,{headers,signal:AbortSignal.timeout(15000)});
 if(!current.ok)throw new Error('Could not read Supabase Auth settings (HTTP '+current.status+'). Check project reference and token access.');
 const existing=await current.json() as {uri_allow_list?:unknown};
 if(!('uri_allow_list' in existing)||(existing.uri_allow_list!==null&&typeof existing.uri_allow_list!=='string'))throw new Error('Unexpected Supabase Auth allowlist format; configure via dashboard instead.');
 const updated=await request(endpoint,{method:'PATCH',headers,body:JSON.stringify(buildGooglePatch(config,existing.uri_allow_list)),signal:AbortSignal.timeout(15000)});
 if(!updated.ok)throw new Error('Supabase Auth update failed (HTTP '+updated.status+'). Check provider credentials and token permissions.');
 // Do not log management response: it may contain confidential provider configuration.
 await updated.body?.cancel();
}
async function main(){
 const config=readGoogleConfig(process.env);
 console.log('Google authorized redirect URI: https://'+config.projectRef+'.supabase.co/auth/v1/callback');
 console.log('App redirect allowlist entries:\n'+config.redirects.map(v=>'  '+v).join('\n'));
 if(!process.argv.includes('--apply')){console.log('Dry run only. Add --apply to configure the selected Supabase project.');return}
 await applyGoogle(config);
 console.log('Google provider enabled. Confirm Supabase Auth Site URL in the dashboard and test sign-in on your dev build.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e instanceof Error?e.message:'Google configuration failed.');process.exitCode=1});
