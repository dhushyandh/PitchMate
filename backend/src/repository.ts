import {createClient} from '@supabase/supabase-js';
import {createMatchesRepository} from './modules/matches/repository.ts';
import {createPlayersRepository} from './modules/players/repository.ts';
import {createBackupsRepository} from './modules/backups/repository.ts';
import {createTournamentsRepository} from './modules/tournaments/repository.ts';
import {createSupabaseTournamentV2Repo} from './modules/tournaments/v2-repository.ts';
import {createAccountRepository} from './modules/account/repository.ts';
export function createCloud(url:string,key:string){
 const client=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
 const repo=createMatchesRepository(client);
 const cricketRepo=createPlayersRepository(client);
 const backupRepo=createBackupsRepository(client);
 const liveRepo=createTournamentsRepository(client);
 const tournamentV2Repo=createSupabaseTournamentV2Repo(client);
 const accountRepo=createAccountRepository(client);
 const authenticate=async(token:string)=>{const {data,error}=await client.auth.getUser(token);return !error?data.user?.id??null:null};
 return {repo,authenticate,cricketRepo,backupRepo,liveRepo,tournamentV2Repo,accountRepo,ping:async()=>{const {data,error}=await client.rpc('pitchmate_ready');if(error||data!==true)throw new Error('Database migration readiness check failed')}};
}
