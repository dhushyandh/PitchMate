import {useCallback,useEffect,useRef,useState} from 'react';
import {router,useLocalSearchParams} from 'expo-router';
import {api,useCloud} from '../lib/cloud';
import {fixturePath} from '../lib/live-tournament';
import type {LiveTournamentDetail} from '../../../shared/live-tournament/types';
import {Action,Back,Body,Card,Field,Heading,Loading,Screen} from '../components/ui';
import {useFeedback} from '../components/Feedback';
export default function JoinTournament(){
 const params=useLocalSearchParams<{id?:string;fixture?:string;code?:string}>(),{session,loading,signIn,signingIn}=useCloud(),{notify}=useFeedback();
 const [id,setId]=useState(params.id??''),[fixture,setFixture]=useState(params.fixture??''),[code,setCode]=useState(params.code??''),[busy,setBusy]=useState(false);const lock=useRef(false),autoJoined=useRef(false);
 const joinWith=useCallback(async(tid:string,fx:string,sc:string)=>{
  if(!session||lock.current)return;
  lock.current=true;setBusy(true);
  try{
   const key=fx.trim().toUpperCase();
   const result=await api<LiveTournamentDetail>(fixturePath(tid.trim(),key)+'/join',{method:'POST',token:session.access_token,body:{code:sc.trim()}});
   notify({title:'Fixture scoring access granted',tone:'success'});
   router.replace({pathname:'/tournaments/online-fixture',params:{id:result.id,fixture:key}});
  }catch(e){
   notify({title:'Could not join fixture',detail:e instanceof Error?e.message:String(e),tone:'error'});
  }finally{lock.current=false;setBusy(false)}
 },[session,notify]);
 const join=()=>void joinWith(id,fixture,code);
 const pId=params.id,pFix=params.fixture,pCode=params.code;
 useEffect(()=>{
  if(autoJoined.current||!session||!pId||!pFix||!pCode)return;
  autoJoined.current=true;
  const t=setTimeout(()=>void joinWith(pId,pFix,pCode),0);
  return()=>clearTimeout(t);
 },[session,pId,pFix,pCode,joinWith]);
 if(loading)return <Loading/>;
 return <Screen><Back title="Join fixture"/><Card><Heading>Scorer invitation</Heading><Body muted>Scan the fixture QR from Join match on Home, or enter the code from the organizer below. Each code grants access to just one match.</Body><Field label="Tournament ID" value={id} onChangeText={setId} placeholder="Tournament ID" autoCapitalize="none"/><Field label="Fixture reference" value={fixture} onChangeText={setFixture} placeholder="e.g. L1-1" autoCapitalize="characters"/><Field label="Scorer code" value={code} onChangeText={setCode} placeholder="16-character code" maxLength={16} autoCapitalize="characters"/>{session?<Action label={busy?'Joining…':'Accept scoring access'} disabled={busy||!id.trim()||!fixture.trim()||!code.trim()} onPress={join}/>:<Action label="Continue with Google" disabled={signingIn} onPress={()=>void signIn().catch(e=>notify({title:'Sign in failed',detail:String(e),tone:'error'}))}/>}</Card></Screen>
}
