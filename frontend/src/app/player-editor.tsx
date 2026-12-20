import {useEffect,useRef,useState} from 'react';
import {View} from 'react-native';
import {router} from 'expo-router';
import {battingHands,playerRoles,type CricketProfile,type PlayerPage} from '../../../shared/cricket/types';
import {api,useCloud} from '../lib/cloud';
import {Action,Back,Body,Card,Chip,Field,Heading,Loading,Screen} from '../components/ui';
import {useFeedback} from '../components/Feedback';
export default function PlayerEditor(){const {session}=useCloud();if(!session)return <Screen><Back title="Cricket profile"/><Body>Sign in with Google from Profile to create your cricket identity.</Body></Screen>;return <Editor key={session.user.id} token={session.access_token} name={String(session.user.user_metadata?.full_name??session.user.user_metadata?.name??'')}/>}
function Editor({token,name}:{token:string;name:string}){
 const {notify}=useFeedback();const [draft,setDraft]=useState<CricketProfile|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);const lock=useRef(false);
 useEffect(()=>{let active=true;void api<PlayerPage>('/cricket/profile',{token}).then(p=>{if(active)setDraft(p.profile??{displayName:name.slice(0,70),role:'All-rounder',battingHand:'Not set',bowlingStyle:'',location:''})}).catch(e=>{if(active)setError(String(e))});return()=>{active=false}},[token,name]);
 if(error)return <Screen><Back title="Edit profile"/><Body>{error}</Body></Screen>;if(!draft)return <Loading/>;
 const set=<K extends keyof CricketProfile>(k:K,v:CricketProfile[K])=>setDraft(d=>d?{...d,[k]:v}:d);
 async function save(){if(!draft||lock.current)return;if(!draft.displayName.trim()){notify({title:'Enter your cricket name',tone:'warning'});return}lock.current=true;setBusy(true);try{await api<CricketProfile>('/cricket/profile',{token,method:'PUT',body:draft});notify({title:'Cricket profile saved',tone:'success'});router.back()}catch(e){notify({title:'Profile not saved',detail:String(e),tone:'error'})}finally{lock.current=false;setBusy(false)}}
 return <Screen compact footer={<Action label="Save cricket profile" disabled={busy} onPress={()=>void save()}/>}><Back title="Edit cricket profile"/><Card><Field label="Player name" value={draft.displayName} maxLength={70} onChangeText={v=>set('displayName',v)} placeholder="Your display name"/><Field label="Location (optional)" value={draft.location} maxLength={80} onChangeText={v=>set('location',v)} placeholder="City or town"/><Heading>Playing role</Heading><View style={{flexDirection:'row',gap:7,flexWrap:'wrap'}}>{playerRoles.map(x=><Chip key={x} label={x} selected={draft.role===x} onPress={()=>set('role',x)}/>)}</View><Heading>Batting style</Heading><View style={{flexDirection:'row',gap:7,flexWrap:'wrap'}}>{battingHands.map(x=><Chip key={x} label={x} selected={draft.battingHand===x} onPress={()=>set('battingHand',x)}/>)}</View><Field label="Bowling style (optional)" value={draft.bowlingStyle} maxLength={70} onChangeText={v=>set('bowlingStyle',v)} placeholder="e.g. Right-arm medium"/></Card><Body muted>Career statistics are calculated from verified scorecards and cannot be edited manually.</Body></Screen>
}
