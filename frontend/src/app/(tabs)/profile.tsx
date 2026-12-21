import {useCallback,useMemo,useState} from 'react';
import {View,Text,Image} from 'react-native';
import {router,useFocusEffect} from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {LinearGradient} from 'expo-linear-gradient';
import {localPlayerCareer} from '../../../../shared/scoring-engine/analytics';
import {derive,oversText,runRate} from '../../../../shared/scoring-engine/index';
import type {PlayerPage} from '../../../../shared/cricket/types';
import {api,useCloud} from '../../lib/cloud';
import {useData} from '../../lib/data';
import {Action,Body,Card,Field,Heading,IconButton,Loading,Screen,Title,s,colors} from '../../components/ui';
import {useFeedback} from '../../components/Feedback';

function Metric({label,value}:{label:string;value:string|number}){return <View style={{flex:1,minWidth:0,backgroundColor:'#FFFFFFAC',borderRadius:16,paddingHorizontal:5,paddingVertical:12,alignItems:'center',gap:4}}><Text style={{fontSize:25,fontWeight:'800',color:colors.ink,letterSpacing:-.7}}>{value}</Text><Text style={{fontSize:11,fontWeight:'600',color:colors.sub,textAlign:'center'}}>{label}</Text></View>}
function Avatar({name,photo}:{name:string;photo?:string}){const [failed,setFailed]=useState(false);if(photo?.startsWith('https://')&&!failed)return <Image source={{uri:photo}} accessibilityLabel="Google profile photo" onError={()=>setFailed(true)} style={{width:77,height:77,borderRadius:39,borderWidth:3,borderColor:'#FFF',backgroundColor:'#E8DAF7'}}/>;return <LinearGradient colors={['#B8A0E7','#7547AF']} style={{width:77,height:77,borderRadius:39,alignItems:'center',justifyContent:'center',borderWidth:3,borderColor:'#FFF'}}>{name?<Text style={{fontSize:29,fontWeight:'800',color:'#FFF'}}>{name.trim().slice(0,1).toUpperCase()}</Text>:<Ionicons name="person-outline" size={36} color="#FFF"/>}</LinearGradient>}

function LocalCareerSection({playerName}:{playerName:string}){
 const {data}=useData();
 const stats=useMemo(()=>localPlayerCareer(data.matches,playerName,data.playerLinks),[data.matches,playerName,data.playerLinks]);
 const trimmed=playerName.trim();
 return (
  <>
   <View style={s.between}>
    <Heading>Local career</Heading>
    <Text style={{fontSize:11,color:colors.accent,fontWeight:'700'}}>Personal records</Text>
   </View>
   <Card style={{gap:9}}><Heading>My local squads</Heading>
    {data.playerLinks.length?data.playerLinks.map(link=><View key={link.teamId} style={s.between}><View style={{flex:1,gap:3}}><Body>{data.teams.find(t=>t.id===link.teamId)?.name??'Previous squad'}</Body><Body muted>{link.names.join(', ')}</Body></View>{data.teams.some(t=>t.id===link.teamId)&&<IconButton label="Edit squad identity" icon="create-outline" onPress={()=>router.push({pathname:'/team-editor',params:{id:link.teamId}})}/>}</View>):<Body muted>Use “This is me” in a saved squad to tie your record to that team instead of matching names across every team.</Body>}
    <Action label="Manage local squads" secondary onPress={()=>router.push('/(tabs)/teams')}/>
    <Action label="Cloud backup" icon="cloud-outline" secondary onPress={()=>router.push('/backup')}/>
   </Card>
   {!trimmed&&!data.playerLinks.length?(
    <Card><Body muted>Save your name below to track your batting and bowling stats from local squad matches.</Body></Card>
   ):stats.matches===0?(
    <Card><Body muted>{data.playerLinks.length?"No completed performances in your linked squads yet.":`No completed local matches found yet for “${trimmed}”. Use the same player name inside your local squad.`}</Body></Card>
   ):(
    <>
     <View style={s.row}>
      <Metric label="Matches" value={stats.matches}/>
      <Metric label="Runs" value={stats.runs}/>
      <Metric label="Wickets" value={stats.wickets}/>
     </View>
     <Card style={{gap:10}}>
      <Heading>Batting</Heading>
      <View style={s.row}>
       <Metric label="High score" value={stats.highScore}/>
       <Metric label="Strike rate" value={stats.balls?(stats.runs*100/stats.balls).toFixed(1):'—'}/>
       <Metric label="4s / 6s" value={stats.fours+' / '+stats.sixes}/>
      </View>
      <Heading>Bowling</Heading>
      <View style={s.row}>
       <Metric label="Overs" value={oversText(stats.bowledBalls)}/>
       <Metric label="Economy" value={stats.bowledBalls?runRate(stats.conceded,stats.bowledBalls):'—'}/>
       <Metric label="Wins" value={stats.wins}/>
      </View>
     </Card>
     {stats.recent.map(r=>(
      <Card key={r.matchId} style={{gap:9}}>
       <View style={s.between}>
        <Heading>{r.team} vs {r.opponent}</Heading>
        <Text style={{fontSize:11,color:colors.sub}}>{new Date(r.date).toLocaleDateString()}</Text>
       </View>
       <Text style={{fontSize:12,color:colors.green,fontWeight:'600'}}>{r.result}</Text>
       <View style={s.row}>
        <Metric label="Runs (balls)" value={r.batted?r.runs+' ('+r.balls+')':'—'}/>
        <Metric label="Wickets" value={r.bowled?r.wickets:'—'}/>
        <Metric label="Overs" value={r.bowled?oversText(r.bowledBalls):'—'}/>
       </View>
      </Card>
     ))}
    </>
   )}
  </>
 );
}

export default function Profile(){const {session}=useCloud();return session?<RegisteredProfile key={session.user.id} token={session.access_token} name={String(session.user.user_metadata?.full_name??session.user.user_metadata?.name??'')} email={session.user.email??''} photo={String(session.user.user_metadata?.avatar_url??session.user.user_metadata?.picture??'')}/>:<LocalProfile/>}
function RegisteredProfile({token,name,email,photo}:{token:string;name:string;email:string;photo:string}){
 const {notify}=useFeedback();
 const {data,commit}=useData();
 const [page,setPage]=useState<PlayerPage|null>(null),[error,setError]=useState('');
 const [revision,setRevision]=useState(0);
 const [localDraft,setLocalDraft]=useState<string|null>(null);
 useFocusEffect(useCallback(()=>{void revision;let active=true;void api<PlayerPage>('/cricket/profile',{token}).then(r=>{if(active){setPage(r);setError('')}}).catch(e=>{if(active)setError(e instanceof Error?e.message:String(e))});return()=>{active=false}},[token,revision]));
 const p=page?.profile,stats=page?.stats;
 const trackedLocalName=data.name.trim()||p?.displayName||name;
 const draftValue=localDraft??trackedLocalName;
 return <Screen><View style={s.between}><Title>Cricket profile</Title><View style={{flexDirection:'row',gap:7}}><IconButton icon="refresh-outline" label="Refresh statistics" onPress={()=>setRevision(n=>n+1)}/><IconButton icon="settings-outline" label="Settings" onPress={()=>router.push('/settings')}/></View></View>
 <Card style={{gap:15}}><View style={s.row}><Avatar key={photo} name={p?.displayName??name} photo={photo}/><View style={{flex:1,gap:5}}><Heading>{p?.displayName??(name||'Your cricket profile')}</Heading><Body muted>{p?p.role:'Complete your player profile'}</Body>{p?.location&&<Text style={{fontSize:12,color:colors.sub}}>{p.location}</Text>}</View></View>{p&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{[p.battingHand,p.bowlingStyle||'Bowling style not set'].map(label=><Text key={label} style={{fontSize:12,fontWeight:'600',color:colors.accent,backgroundColor:'#EFE3F9',paddingHorizontal:9,paddingVertical:7,borderRadius:12}}>{label}</Text>)}</View>}<Action label={p?'Edit cricket profile':'Create cricket profile'} icon="create-outline" secondary onPress={()=>router.push('/player-editor')}/></Card>
 {!!error&&<Card><Body>{error}</Body><Action label="Retry" secondary onPress={()=>setRevision(n=>n+1)}/></Card>}
 {!page&&!error&&<Body muted>Loading cricket profile…</Body>}
 {stats&&p&&<><View style={s.between}><Heading>Career statistics</Heading><Text style={{fontSize:11,color:colors.green,fontWeight:'700'}}>Verified matches</Text></View><View style={s.row}><Metric label="Matches" value={stats.matches}/><Metric label="Runs" value={stats.runs}/><Metric label="Wickets" value={stats.wickets}/></View><Card style={{gap:10}}><Heading>Batting</Heading><View style={s.row}><Metric label="High score" value={stats.highScore}/><Metric label="Strike rate" value={stats.balls?(stats.runs*100/stats.balls).toFixed(1):'—'}/><Metric label="4s / 6s" value={stats.fours+' / '+stats.sixes}/></View><Heading>Bowling</Heading><View style={s.row}><Metric label="Overs" value={oversText(stats.bowledBalls)}/><Metric label="Economy" value={stats.bowledBalls?runRate(stats.conceded,stats.bowledBalls):'—'}/><Metric label="Wins" value={stats.wins}/></View></Card>
 <Heading>Recent performances</Heading>{stats.recent.length?stats.recent.map(r=><Card key={r.matchId} style={{gap:11}}><View style={s.between}><Heading>{r.team} vs {r.opponent}</Heading><Text style={{fontSize:11,color:colors.sub}}>{new Date(r.date).toLocaleDateString()}</Text></View><Text style={{fontSize:12,color:colors.green,fontWeight:'600'}}>{r.result}</Text><View style={s.row}><Metric label="Runs (balls)" value={r.batted?r.runs+' ('+r.balls+')':'—'}/><Metric label="Wickets" value={r.bowled?r.wickets:'—'}/><Metric label="Overs" value={r.bowled?oversText(r.bowledBalls):'—'}/></View></Card>):<Card><Body muted>Play a verified shared match with a registered team. Your recorded batting and bowling performances will appear here automatically.</Body></Card>}</>}
 <LocalCareerSection playerName={trackedLocalName}/>
 <Card>
  <Heading>Local squad name</Heading>
  <Body muted>This name is used for legacy local matching until you link a saved squad. Verified cloud records remain separate.</Body>
  <Field label="Name used in local matches" value={draftValue} onChangeText={setLocalDraft} placeholder="e.g. Dhushyandh"/>
  <Action label="Save local name" secondary onPress={()=>void commit(d=>({...d,name:draftValue.trim()})).then(()=>{setLocalDraft(null);notify({title:'Local name saved',tone:'success'})}).catch(e=>notify({title:'Could not save',detail:String(e),tone:'error'}))}/>
 </Card>
 {page&&<Card><Heading>Registered teams ({page.teams.length})</Heading>{page.teams.map(t=><Action key={t.id} label={t.name} secondary onPress={()=>router.push({pathname:'/club-team',params:{id:t.id}})}/>)}<Action label="Join a team" icon="qr-code-outline" secondary onPress={()=>router.push('/join-team')}/></Card>}
 <Card><Heading>Account</Heading><Body muted>{email}</Body><Action label="Account settings" icon="settings-outline" secondary onPress={()=>router.push('/settings')}/></Card></Screen>
}
function LocalProfile(){const {notify}=useFeedback();const {data,commit,ready,error}=useData();const {configured,signIn,signingIn,loading}=useCloud();const [draft,setDraft]=useState<string|null>(null);const name=draft??data.name;
 if(error)return <Screen><Body>{error}</Body></Screen>;if(!ready)return <Loading/>;
 const completed=data.matches.filter(m=>derive(m).phase==='completed').length;
 return <Screen><View style={s.between}><Title>Profile</Title><IconButton icon="settings-outline" label="Settings" onPress={()=>router.push('/settings')}/></View><Card style={{alignItems:'center',paddingVertical:24,gap:10}}><Avatar name={data.name}/><Heading>{data.name||'Your player profile'}</Heading><Body muted>Sign in with Google to join registered teams and build a personal cricket record.</Body><Action label={signingIn?'Connecting…':loading?'Checking account…':'Continue with Google'} icon="logo-google" disabled={!configured||signingIn||loading} onPress={()=>void signIn().then(result=>{if(result==='cancelled')notify({title:'Sign-in cancelled',detail:'You can try again whenever you are ready.',tone:'info'})}).catch(e=>notify({title:'Sign in failed',detail:e instanceof Error?e.message:'Please try again.',tone:'error'}))}/>{!configured&&<Text style={{fontSize:12,color:colors.sub,textAlign:'center'}}>Online services are not configured yet.</Text>}</Card>
 <Heading>On this device</Heading><View style={s.row}><Metric label="Matches" value={data.matches.length}/><Metric label="Completed" value={completed}/><Metric label="Teams" value={data.teams.length}/></View>
 <LocalCareerSection playerName={data.name}/>
 <Card><Heading>Local profile</Heading><Field label="Your name" value={name} onChangeText={setDraft} placeholder="Enter name"/><Action label="Save profile" onPress={()=>void commit(d=>({...d,name:name.trim()})).then(()=>{setDraft(null);notify({title:'Profile saved',tone:'success'})}).catch(e=>notify({title:'Could not save profile',detail:String(e),tone:'error'}))}/></Card></Screen>
}
