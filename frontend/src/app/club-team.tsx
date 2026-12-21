import {SquadRoles,RoleLegend,DeleteSquad} from '../components/SquadRoles';
import {useOnPull} from '../components/Refresh';
import {useCallback,useRef,useState} from 'react';
import {Share,Text,View} from 'react-native';
import {router,useLocalSearchParams,useFocusEffect} from 'expo-router';
import QRCode from 'react-native-qrcode-svg';

import type {ClubTeamDetail as ClubTeamInfo} from '../../../shared/cricket/types';
import {api,useCloud} from '../lib/cloud';
import {Action,IconButton,Back,Badge,Body,Card,Field,Heading,Loading,Screen,s,colors} from '../components/ui';
import {useFeedback} from '../components/Feedback';
import {useTheme} from '../lib/theme';
export default function ClubTeam(){const {id}=useLocalSearchParams<{id?:string}>();const {session}=useCloud();if(!session)return <Screen><Back title="Registered team"/><Body>Sign in with Google from Profile first.</Body></Screen>;return <ClubForm key={session.user.id+':'+(id??'new')} token={session.access_token} initialId={id}/>}
function ClubForm({token,initialId}:{token:string;initialId?:string}){
 const {notify}=useFeedback();const {palette,isDark}=useTheme();const [team,setTeam]=useState<ClubTeamInfo|null>(null),[name,setName]=useState(''),[code,setCode]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);const lock=useRef(false);const [search,setSearch]=useState(''),[rename,setRename]=useState(false),[confirm,setConfirm]=useState<{kind:'remove';id:string;name:string}|{kind:'leave'}|null>(null);
 const [revision,bump]=useState(0);
 useOnPull(useCallback(()=>bump(n=>n+1),[]));
 useFocusEffect(useCallback(()=>{void revision;let active=true;if(initialId)void api<ClubTeamInfo>('/cricket/teams/'+encodeURIComponent(initialId),{token}).then(t=>{if(active){setTeam(t);setError('')}}).catch(e=>{if(active)setError(String(e))});return()=>{active=false}},[initialId,token,revision]));
 async function create(){if(lock.current)return;if(!name.trim()){notify({title:'Enter a team name',tone:'warning'});return}lock.current=true;setBusy(true);try{const r=await api<{team:ClubTeamInfo;code:string}>('/cricket/teams',{method:'POST',token,body:{name:name.trim()}});setTeam(r.team);setCode(r.code);notify({title:'Registered team created',tone:'success'})}catch(e){notify({title:'Could not create team',detail:e instanceof Error?e.message:String(e),tone:'error'})}finally{lock.current=false;setBusy(false)}}
 async function rotate(){if(!team||lock.current)return;lock.current=true;setBusy(true);try{const r=await api<{code:string}>('/cricket/teams/'+encodeURIComponent(team.id)+'/code',{method:'POST',token});setCode(r.code);notify({title:'New team code created',detail:'The previous code is no longer valid.',tone:'success'})}catch(e){notify({title:'Code not created',detail:String(e),tone:'error'})}finally{lock.current=false;setBusy(false)}}
 async function manage(action:'role'|'delete'|'rename'|'remove-member'|'leave',body?:object){
  if(!team||lock.current)return;lock.current=true;setBusy(true);
  try{const path='/cricket/teams/'+encodeURIComponent(team.id)+'/'+action;
   if(action==='delete'){await api(path,{method:'POST',token});notify({title:'Team deleted',tone:'success'});router.replace('/(tabs)/teams')}
   else if(action==='leave'){await api<{left:boolean}>(path,{method:'POST',token});notify({title:'Team left',tone:'success'});router.replace('/(tabs)/teams')}
   else {const next=await api<ClubTeamInfo>(path,{method:'POST',token,body});setTeam(next);notify({title:action==='role'?'Squad updated':action==='rename'?'Team renamed':'Member removed',tone:'success'});setRename(false)}
   setConfirm(null);
  }catch(e){notify({title:'Could not update team',detail:e instanceof Error?e.message:String(e),tone:'error'})}finally{lock.current=false;setBusy(false)}
 }
 const share=()=>void Share.share({message:team?.name+' — join my Pitchmate team\nTeam code: '+code+'\npitchmate://join-team?code='+code}).catch(e=>notify({title:'Share failed',detail:String(e),tone:'error'}));
 if(error)return <Screen><Back title="Registered team"/><Body>{error}</Body></Screen>;
 if(initialId&&!team)return <Loading/>;
 if(!team)return <Screen compact footer={<Action label="Create registered team" disabled={busy} onPress={()=>void create()}/>}><Back title="Create registered team"/><Card><Heading>Team details</Heading><Field label="Team name" value={name} onChangeText={setName} maxLength={70} placeholder="Enter team name"/><Body muted>Members join using your team code. Save a cricket profile before creating a registered team.</Body><Action label="Create or edit player profile" secondary onPress={()=>router.push('/player-editor')}/></Card></Screen>;
 return <Screen><Back title="Registered team"/><Card style={{gap:14}}><View style={s.row}><Badge team={{id:team.id,name:team.name,players:team.players}} size={66}/><View style={{flex:1,gap:5}}><Heading>{team.name}</Heading><Body muted>{team.players.length} registered players · {team.isOwner?'Owner':'Member'}</Body></View></View></Card>
  {team.isOwner&&<Card><Heading>Team details</Heading>{rename?<><Field label="Team name" value={name} onChangeText={setName} maxLength={70}/><Action label="Save team name" disabled={busy||!name.trim()} onPress={()=>void manage('rename',{name:name.trim()})}/><Action label="Cancel" secondary onPress={()=>setRename(false)}/></>:<Action label="Rename team" secondary icon="create-outline" onPress={()=>{setName(team.name);setRename(true)}}/>}</Card>}
 {team.isOwner&&<Card style={{alignItems:'center',gap:12}}><Heading>Invite teammates</Heading>{code?<><View style={{padding:14,backgroundColor:'#FFF',borderRadius:19}}><QRCode value={'pitchmate://join-team?code='+code} size={166} color={colors.ink}/></View><Text style={{fontSize:12,fontWeight:'600',color:palette.sub}}>Team code</Text><Text selectable style={{fontSize:25,fontWeight:'800',letterSpacing:2,color:palette.ink}}>{code}</Text><Action label="Share team code" icon="share-social-outline" onPress={share}/><Action label="Rotate code" secondary disabled={busy} onPress={()=>void rotate()}/><Body muted>Rotating invalidates the old code.</Body></>:<><Body muted>Generate a code to let teammates join your roster. A new code invalidates older invitations.</Body><Action label="Generate team code" icon="qr-code-outline" disabled={busy} onPress={()=>void rotate()}/></>}</Card>}
 <Card><Heading>Squad ({team.players.length})</Heading><RoleLegend/><Field label="Find player" value={search} onChangeText={setSearch} placeholder="Search registered players"/>{(team.members??team.players.map(p=>({id:p,scoreName:p,isOwner:false}))).filter(p=>p.scoreName.toLowerCase().includes(search.trim().toLowerCase())).map(p=><View key={p.id} style={s.row}><View style={{width:37,height:37,borderRadius:19,backgroundColor:palette.accentSoft,alignItems:'center',justifyContent:'center'}}><Text style={{fontWeight:'800',color:palette.accent}}>{p.scoreName.charAt(0).toUpperCase()}</Text></View><View style={{flex:1}}><Text style={{fontWeight:'700',color:palette.ink}}>{p.scoreName}</Text>{p.isOwner&&<Body muted>Owner</Body>}</View><SquadRoles name={p.scoreName} captain={team.captain} keeper={team.keeper} disabled={busy} onChange={team.isOwner&&team.members?(role,remove)=>void manage('role',{role,memberId:remove?null:p.id}):undefined}/>
 {team.isOwner&&team.members&&!p.isOwner&&<IconButton label={'Remove '+p.scoreName} icon="remove-circle-outline" onPress={()=>setConfirm({kind:'remove',id:p.id,name:p.scoreName})}/>}</View>)}
 {team.isOwner&&team.members===undefined&&<Body muted>Member management requires the updated server.</Body>}{!team.players.some(p=>p.toLowerCase().includes(search.trim().toLowerCase()))&&<Body muted>No matching players.</Body>}</Card>
 {!team.isOwner&&<Action label="Leave team" icon="exit-outline" secondary disabled={busy} onPress={()=>setConfirm({kind:'leave'})}/>}
 {confirm&&<Card style={{backgroundColor:isDark?'#3F1F2E':'#F8E3E9'}}><Heading>{confirm.kind==='leave'?'Leave this team?':'Remove '+confirm.name+'?'}</Heading><Body>Existing match history and statistics are kept. {confirm.kind==='remove'?'Rotate the invitation code if you want to prevent rejoining with the old code.':'You can rejoin with a valid team code.'}</Body><Action label="Confirm" disabled={busy} onPress={()=>void(confirm.kind==='leave'?manage('leave'):manage('remove-member',{memberId:confirm.id}))}/><Action label="Cancel" secondary onPress={()=>setConfirm(null)}/></Card>}
 {team.isOwner&&<DeleteSquad name={team.name} busy={busy} onDelete={()=>void manage('delete')}/>}
 <Body muted>Registered players are linked to verified match statistics. Use this team in a shared match to access the registered roster.</Body>
 </Screen>
}
