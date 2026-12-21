import {Kicker,Panel,WhiteStats} from '../../components/Highlights';
import {Skeleton,useOnPull} from '../../components/Refresh';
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
import {useTheme} from '../../lib/theme';
import {Action,Body,Card,Field,Heading,IconButton,Loading,Screen,Title,s,colors} from '../../components/ui';
import {useFeedback} from '../../components/Feedback';

function Metric({label,value}:{label:string;value:string|number}){const {palette}=useTheme();return <View style={{flex:1,minWidth:0,backgroundColor:palette.chipBg,borderColor:palette.cardBorder,borderWidth:1,borderRadius:16,paddingHorizontal:5,paddingVertical:12,alignItems:'center',gap:4}}><Text style={{fontSize:25,fontWeight:'800',color:palette.ink,letterSpacing:-.7}}>{value}</Text><Text style={{fontSize:11,fontWeight:'600',color:palette.sub,textAlign:'center'}}>{label}</Text></View>}
function Avatar({name,photo}:{name:string;photo?:string}){const [failed,setFailed]=useState(false);if(photo?.startsWith('https://')&&!failed)return <Image source={{uri:photo}} accessibilityLabel="Google profile photo" onError={()=>setFailed(true)} style={{width:77,height:77,borderRadius:39,borderWidth:3,borderColor:'#FFF',backgroundColor:'#E8DAF7'}}/>;return <LinearGradient colors={['#B8A0E7','#7547AF']} style={{width:77,height:77,borderRadius:39,alignItems:'center',justifyContent:'center',borderWidth:3,borderColor:'#FFF'}}>{name?<Text style={{fontSize:29,fontWeight:'800',color:'#FFF'}}>{name.trim().slice(0,1).toUpperCase()}</Text>:<Ionicons name="person-outline" size={36} color="#FFF"/>}</LinearGradient>}

function PlayerPanel({name,photo,detail,items}:{name:string;photo?:string;detail:string;items:[string,number|string][]}){
 return <Panel><Kicker>PLAYER PROFILE</Kicker>
 <View style={s.row}><Avatar key={photo} name={name} photo={photo}/><View style={{flex:1,gap:5}}>
 <Text style={{fontSize:22,fontWeight:'800',letterSpacing:-.7,color:'white'}}>{name||'Your name'}</Text>
 <Text style={{fontSize:13,color:'#EBD9FD'}}>{detail}</Text></View></View>
 <WhiteStats items={items}/></Panel>
}

function LocalCareerSection({playerName}:{playerName:string}){
 const {data}=useData();
 const {palette}=useTheme();
 const stats=useMemo(()=>localPlayerCareer(data.matches,playerName,data.playerLinks),[data.matches,playerName,data.playerLinks]);
 const trimmed=playerName.trim();
 return (
  <>
   <View style={s.between}>
    <Heading>Local career</Heading>
    <Text style={{fontSize:11,color:palette.accent,fontWeight:'700'}}>Personal records</Text>
   </View>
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
     {stats.recent.some(r=>r.batted)&&<Card><View style={s.between}><Heading>Recent form</Heading><Body muted>Batting</Body></View>
     <View style={{flexDirection:'row',alignItems:'flex-end',gap:8}}>{stats.recent.filter(r=>r.batted).slice(0,5).reverse().map(r=><View key={r.matchId} style={{flex:1,alignItems:'center',gap:5}}>
      <Text style={[s.label,{color:palette.ink}]}>{r.runs}</Text><View style={{height:Math.max(4,74*r.runs/Math.max(1,stats.highScore)),width:'70%',borderRadius:9,backgroundColor:r.runs===stats.highScore?palette.accent:'#C3A1EB'}}/><Text numberOfLines={1} style={{fontSize:11,color:palette.sub}}>{r.opponent}</Text>
     </View>)}</View></Card>}
     {stats.recent.map(r=>(
      <Card key={r.matchId} style={{gap:9}}>
       <View style={s.between}>
        <Heading>{r.team} vs {r.opponent}</Heading>
        <Text style={{fontSize:11,color:palette.sub}}>{new Date(r.date).toLocaleDateString()}</Text>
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
   <Card style={{gap:9}}><Heading>My local squads</Heading>
    {data.playerLinks.length?data.playerLinks.map(link=><View key={link.teamId} style={s.between}><View style={{flex:1,gap:3}}><Body>{data.teams.find(t=>t.id===link.teamId)?.name??'Previous squad'}</Body><Body muted>{link.names.join(', ')}</Body></View>{data.teams.some(t=>t.id===link.teamId)&&<IconButton label="Edit squad identity" icon="create-outline" onPress={()=>router.push({pathname:'/team-editor',params:{id:link.teamId}})}/>}</View>):<Body muted>Use “This is me” in a saved squad to tie your record to that team instead of matching names across every team.</Body>}
    <Action label="Manage local squads" secondary onPress={()=>router.push('/(tabs)/teams')}/>
    <Action label="Cloud backup" icon="cloud-outline" secondary onPress={()=>router.push('/backup')}/>
   </Card>
  </>
 );
}

export default function Profile(){const {session}=useCloud();return session?<RegisteredProfile key={session.user.id} token={session.access_token} name={String(session.user.user_metadata?.full_name??session.user.user_metadata?.name??'')} email={session.user.email??''} photo={String(session.user.user_metadata?.avatar_url??session.user.user_metadata?.picture??'')}/>:<LocalProfile/>}
function RegisteredProfile({token,name,email,photo}:{token:string;name:string;email:string;photo:string}){
 const {notify}=useFeedback();
 const {palette}=useTheme();
 const {data,commit}=useData();
 const [page,setPage]=useState<PlayerPage|null>(null),[error,setError]=useState('');
 const [revision,setRevision]=useState(0);
 const [localDraft,setLocalDraft]=useState<string|null>(null);
 useOnPull(useCallback(()=>setRevision(n=>n+1),[]));
 useFocusEffect(useCallback(()=>{void revision;let active=true;void api<PlayerPage>('/cricket/profile',{token}).then(r=>{if(active){setPage(r);setError('')}}).catch(e=>{if(active)setError(e instanceof Error?e.message:String(e))});return()=>{active=false}},[token,revision]));
 const p=page?.profile,stats=page?.stats;
 const trackedLocalName=data.name.trim()||p?.displayName||name;
 const draftValue=localDraft??trackedLocalName;
 return <Screen><View style={s.between}><Title>Cricket profile</Title><View style={{flexDirection:'row',gap:7}}><IconButton icon="refresh-outline" label="Refresh statistics" onPress={()=>setRevision(n=>n+1)}/><IconButton icon="settings-outline" label="Settings" onPress={()=>router.push('/settings')}/></View></View>
 <PlayerPanel name={p?.displayName??name} photo={photo} detail={p?[p.role,p.location].filter(Boolean).join(' · '):'Complete your cricket profile'} items={[[ 'Matches',stats?.matches??'—'],['Runs',stats?.runs??'—'],['Wickets',stats?.wickets??'—']]}/>
 <Card>{p&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{[p.battingHand,p.bowlingStyle||'Bowling style not set'].map(label=><Text key={label} style={{fontSize:12,fontWeight:'600',color:palette.accent,backgroundColor:palette.accentSoft,paddingHorizontal:9,paddingVertical:7,borderRadius:12}}>{label}</Text>)}</View>}<Action label={p?'Edit cricket profile':'Create cricket profile'} icon="create-outline" secondary onPress={()=>router.push('/player-editor')}/></Card>
 {!!error&&<Card><Body>{error}</Body><Action label="Retry" secondary onPress={()=>setRevision(n=>n+1)}/></Card>}
 {!page&&!error&&<Skeleton/>}
 {stats&&p&&<><View style={s.between}><Heading>Career statistics</Heading><Text style={{fontSize:11,color:colors.green,fontWeight:'700'}}>Verified matches</Text></View><View style={s.row}><Metric label="Matches" value={stats.matches}/><Metric label="Runs" value={stats.runs}/><Metric label="Wickets" value={stats.wickets}/></View><Card style={{gap:10}}><Heading>Batting</Heading><View style={s.row}><Metric label="High score" value={stats.highScore}/><Metric label="Strike rate" value={stats.balls?(stats.runs*100/stats.balls).toFixed(1):'—'}/><Metric label="4s / 6s" value={stats.fours+' / '+stats.sixes}/></View><Heading>Bowling</Heading><View style={s.row}><Metric label="Overs" value={oversText(stats.bowledBalls)}/><Metric label="Economy" value={stats.bowledBalls?runRate(stats.conceded,stats.bowledBalls):'—'}/><Metric label="Wins" value={stats.wins}/></View></Card>
 <Heading>Recent performances</Heading>{stats.recent.length?stats.recent.map(r=><Card key={r.matchId} style={{gap:11}}><View style={s.between}><Heading>{r.team} vs {r.opponent}</Heading><Text style={{fontSize:11,color:palette.sub}}>{new Date(r.date).toLocaleDateString()}</Text></View><Text style={{fontSize:12,color:colors.green,fontWeight:'600'}}>{r.result}</Text><View style={s.row}><Metric label="Runs (balls)" value={r.batted?r.runs+' ('+r.balls+')':'—'}/><Metric label="Wickets" value={r.bowled?r.wickets:'—'}/><Metric label="Overs" value={r.bowled?oversText(r.bowledBalls):'—'}/></View></Card>):<Card><Body muted>Play a verified shared match with a registered team. Your recorded batting and bowling performances will appear here automatically.</Body></Card>}</>}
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
function LocalProfile(){const {notify}=useFeedback();const {palette}=useTheme();const {data,ready,error}=useData();const {configured,signIn,signingIn,loading}=useCloud();
 if(error)return <Screen><Body>{error}</Body></Screen>;if(!ready)return <Loading/>;
 const completed=data.matches.filter(m=>derive(m).phase==='completed').length;
 const lp=data.localProfile;
 const displayName=lp?.displayName||data.name;
 const subtitle=lp?[lp.role,lp.location].filter(Boolean).join(' · ')||'Local player · On this device':'Local player · On this device';
 const tags=lp?[lp.battingHand!=='Not set'?lp.battingHand:'',lp.bowlingStyle].filter(Boolean):[];
 return <Screen><View style={s.between}><Title>Profile</Title><IconButton icon="settings-outline" label="Settings" onPress={()=>router.push('/settings')}/></View><PlayerPanel name={displayName} detail={subtitle} items={[[ 'Matches',data.matches.length],['Completed',completed],['Teams',data.teams.length]]}/>
 <View style={[s.row,{gap:8}]}><View style={{flex:1}}><Action label={lp?'Edit Profile':'Add cricket Profile'} icon="create-outline" secondary onPress={()=>router.push('/player-editor')}/></View><View style={{flex:1}}><Action label="My teams" icon="people-outline" secondary onPress={()=>router.push('/(tabs)/teams')}/></View></View>
 <Card style={{gap:10}}>
  <View style={s.between}><Heading>Cricket Profile</Heading><Text style={{fontSize:11,color:palette.accent,fontWeight:'700'}}>Offline profile</Text></View>
  {tags.length>0||lp?<View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{[lp?.role,lp?.battingHand==='Not set'?'':lp?.battingHand,lp?.bowlingStyle||'Bowling style not set'].filter(Boolean).map(tag=><Text key={tag} style={{fontSize:12,fontWeight:'600',color:palette.accent,backgroundColor:palette.accentSoft,paddingHorizontal:10,paddingVertical:7,borderRadius:12}}>{tag}</Text>)}</View>:<Body muted>Add your playing role, batting hand, bowling style (e.g. Right-arm medium), and city — works completely offline.</Body>}
  <Action label={lp?'Edit cricket profile':'Add playing role & bowling style'} icon="create-outline" secondary onPress={()=>router.push('/player-editor')}/>
 </Card>
 <LocalCareerSection playerName={displayName}/>
 <Card><Heading>Connect your account</Heading><Body muted>Sign in with Google to join registered teams and build a personal cricket record.</Body><Action label={signingIn?'Connecting…':loading?'Checking account…':'Continue with Google'} icon="logo-google" disabled={!configured||signingIn||loading} onPress={()=>void signIn().then(result=>{if(result==='cancelled')notify({title:'Sign-in cancelled',detail:'You can try again whenever you are ready.',tone:'info'})}).catch(e=>notify({title:'Sign in failed',detail:e instanceof Error?e.message:'Please try again.',tone:'error'}))}/>{!configured&&<Text style={{fontSize:12,color:palette.sub,textAlign:'center'}}>Online services are not configured yet.</Text>}</Card>
</Screen>
}
