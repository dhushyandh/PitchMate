import {useOnPull} from '../components/Refresh';
import {useCallback,useState} from 'react';
import {useFocusEffect} from 'expo-router';
import {api,useCloud} from './cloud';
import type {ClubTeam} from '../../../shared/cricket/types';
export function useClubTeams(){
 const {session}=useCloud();const token=session?.access_token,user=session?.user.id;
 const [result,setResult]=useState<{user:string;teams:ClubTeam[];error:string}|null>(null);
 const [revision,bump]=useState(0);
 useOnPull(useCallback(()=>bump(n=>n+1),[]));
 useFocusEffect(useCallback(()=>{void revision;
  let alive=true;
  if(token&&user)void api<ClubTeam[]>('/cricket/teams',{token}).then(teams=>{if(alive)setResult({user,teams,error:''})}).catch(e=>{if(alive)setResult({user,teams:[],error:e instanceof Error?e.message:String(e)})});
  return()=>{alive=false};
 },[token,user,revision]));
 return {teams:result?.user===user?result?.teams??[]:[],error:result?.user===user?result?.error??'':'',loading:!!user&&result?.user!==user};
}
