import {CricketArt} from '../../components/CricketArt';
import {useCallback,useState} from 'react';
import {ActivityIndicator,Image,Pressable,Text,View} from 'react-native';
import {router,useFocusEffect} from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {LinearGradient} from 'expo-linear-gradient';
import Svg,{Circle,Path} from 'react-native-svg';
import {oversText,runRate} from '../../../../shared/scoring-engine/index';
import type {CareerStats,PlayerPage} from '../../../../shared/cricket/types';
import {api,ApiHttpError,useCloud} from '../../lib/cloud';
import {useData} from '../../lib/data';
import {useTheme} from '../../lib/theme';
import {Action,Body,Card,Field,Heading,IconButton,Loading,Screen,Title,s} from '../../components/ui';
import {useFeedback} from '../../components/Feedback';
import {useOnPull} from '../../components/Refresh';
import {PlayerCareerView,SkillSummary} from '../../components/PlayerCareerView';

type Totals=Pick<CareerStats,'matches'|'runs'|'wickets'|'wins'>;

function Avatar({name,photo}:{name:string;photo?:string}){
 const [failed,setFailed]=useState(false);
 const initials=name.trim().split(/\s+/).slice(0,2).map(part=>part.charAt(0)).join('').toUpperCase();
 return <View style={{width:64,height:64,borderRadius:32,alignItems:'center',justifyContent:'center',backgroundColor:'#E6CCFF',borderColor:'#FFFFFFB0',borderWidth:2}}>
  {photo?.startsWith('https://')&&!failed
   ?<Image source={{uri:photo}} accessibilityLabel="Profile photo" onError={()=>setFailed(true)} style={{width:60,height:60,borderRadius:30}}/>
   :initials?<Text style={{fontFamily:'PlusJakartaSans_800ExtraBold',fontSize:21,color:'#402262'}}>{initials}</Text>
   :<View style={{borderRadius:30,overflow:"hidden"}}><CricketArt kind="helmet" size={60}/></View>}
 </View>;
}

function PlayerCard({name,photo,details,stats,edit,source}:{name:string;photo?:string;details:string[];stats:Totals;edit:string;source:string}){
 return <LinearGradient colors={['#211331','#422065','#7542A8']} start={{x:0,y:0}} end={{x:1,y:1}}
  style={{borderRadius:26,padding:18,gap:16,overflow:'hidden'}}>
  <View pointerEvents="none" style={{position:'absolute',right:-80,top:-98}}>
   <Svg width={240} height={240} viewBox="0 0 240 240">
    <Circle cx="120" cy="120" r="118" fill="#CE95FF15" stroke="#F4DFFF3D"/>
    {[-12,-6,0,6,12].map(i=><Path key={i} d="M14 70 Q130 95 175 226" transform={`translate(${i} ${-i})`}
     stroke="#F0D8FF4D" strokeWidth={i===0?2:1} strokeDasharray={i===0?undefined:'4 5'} fill="none"/>)}
   </Svg>
  </View>
  <View style={[s.row,{gap:13}]}>
   <Avatar key={photo} name={name} photo={photo}/>
   <View style={{flex:1,gap:4}}>
    <Text style={{color:'white',fontFamily:'PlusJakartaSans_800ExtraBold',fontSize:21,letterSpacing:-.6}}>{name||'Your profile'}</Text>
    <Text style={{color:'#EFDDFF',fontSize:13,lineHeight:19}}>{details.filter(Boolean).join(' · ')||'Add your playing role'}</Text>
   </View>
  </View>
  <View style={{flexDirection:'row',alignItems:'center',flexWrap:'wrap',justifyContent:'space-between',gap:6}}>
   <Text style={{color:'#E6CCFF',fontSize:12,fontWeight:'600',flexShrink:1}}>{source}</Text>
   <Pressable accessibilityRole="button" hitSlop={5} onPress={()=>router.push('/player-editor')}
    style={({pressed})=>({flexDirection:'row',gap:6,alignItems:'center',minHeight:36,paddingHorizontal:13,backgroundColor:pressed?'white':'#EAD6FF',borderRadius:22})}>
    <Ionicons name="pencil-outline" color="#37194E" size={15}/><Text style={{color:'#37194E',fontSize:13,fontWeight:'700'}}>{edit}</Text>
   </Pressable>
  </View>
  <View style={{flexDirection:'row',paddingTop:16,borderTopWidth:1,borderColor:'#FFFFFF35'}}>
   {(['matches','runs','wickets','wins'] as const).map((key,i)=><View key={key} style={{flex:1,alignItems:'center',borderLeftWidth:i?1:0,borderColor:'#FFFFFF26',gap:3}}>
    <Text numberOfLines={1} adjustsFontSizeToFit style={{color:'white',fontSize:23,fontFamily:'PlusJakartaSans_800ExtraBold'}}>{stats[key]}</Text>
    <Text style={{color:'#EFDDFF',fontSize:12,textTransform:'capitalize'}}>{key}</Text>
   </View>)}
  </View>
 </LinearGradient>;
}

function Verified({page}:{page:PlayerPage}){
 const {stats,teams}=page;
 const {palette}=useTheme();
 return <>
  {stats.matches>0&&<SkillSummary batting={[['High score',stats.highScore],['Strike rate',stats.balls?(stats.runs*100/stats.balls).toFixed(1):'—'],['4s / 6s',stats.fours+' / '+stats.sixes]]}
   bowling={[['Overs',oversText(stats.bowledBalls)],['Economy',stats.bowledBalls?runRate(stats.conceded,stats.bowledBalls):'—'],['Conceded',stats.conceded]]}/>}
  <Card><Heading>Registered teams ({teams.length})</Heading>
   {teams.map(t=><Action key={t.id} label={t.name} secondary onPress={()=>router.push({pathname:'/club-team',params:{id:t.id}})}/>)}
   <Action label="Join a team" icon="qr-code-outline" secondary onPress={()=>router.push('/join-team')}/>
  </Card>
  <Heading>Recent performances</Heading>
  {stats.recent.length?stats.recent.map(r=><Card key={r.matchId}>
   <Text style={{fontWeight:'700',fontSize:16,color:palette.ink}}>{r.team} vs {r.opponent}</Text>
   <Body muted>{new Date(r.date).toLocaleDateString()} · {r.result}</Body>
   <Body>Batting  {r.batted?r.runs+' ('+r.balls+')':'—'}     Bowling  {r.bowled?r.wickets+'/'+r.conceded+' ('+oversText(r.bowledBalls)+')':'—'}</Body>
  </Card>):<Card><Body muted>Play a verified match with a registered team to see your performances here.</Body></Card>}
 </>;
}

function LocalName({name}:{name:string}){
 const {commit}=useData();
 const {notify}=useFeedback();
 const [draft,setDraft]=useState<string|null>(null);
 return <Card>
  <Heading>Local squad name</Heading>
  <Body muted>We use this name to find your scores in unlinked squads. Changing it won’t affect verified matches.</Body>
  <Field label="Name in local matches" value={draft??name} onChangeText={setDraft}/>
  <Action label="Save local name" secondary disabled={!draft?.trim()} onPress={()=>void commit(d=>({...d,name:(draft??name).trim()})).then(()=>{
   setDraft(null);notify({title:'Local name saved',tone:'success'});
  }).catch(()=>notify({title:'Could not save your local name',tone:'error'}))}/>
 </Card>;
}

export default function Profile(){
 const {session}=useCloud();
 return <PlayerScreen key={session?.user.id??'local'}/>;
}

function PlayerScreen(){
 const {session,configured,signIn,signingIn,loading}=useCloud();
 const {notify}=useFeedback();
 const {palette}=useTheme();
 const {data,ready,error}=useData();
 const [page,setPage]=useState<PlayerPage|null>(null);
 const [failure,setFailure]=useState('');
 const [pending,setPending]=useState(false);
 const [revision,setRevision]=useState(0);
 const [wantsVerified,setVerified]=useState(false);
 const verified=wantsVerified&&!!page;
 const token=session?.access_token;
 const retry=useCallback(()=>setRevision(n=>n+1),[]);
 useOnPull(retry);
 useFocusEffect(useCallback(()=>{
  if(!token)return;
  if(revision>0)setFailure('');
  let active=true;
  setPending(true);
  void api<PlayerPage>('/cricket/profile',{token}).then(result=>{
   if(active){setPage(result);setFailure('')}
  }).catch(e=>{
   if(active)setFailure(e instanceof ApiHttpError&&e.status===401?'Sign in again to refresh your profile.':'Couldn’t refresh verified records.');
  }).finally(()=>{if(active)setPending(false)});
  return ()=>{active=false};
 },[token,revision]));
 if(error)return <Screen><Body>Couldn’t open your saved records. Restart PitchMate to try again.</Body></Screen>;
 if(!ready||loading)return <Loading/>;
 const metadata=session?.user.user_metadata;
 const profile=session?page?.profile:data.localProfile;
 const accountName=String(metadata?.full_name??metadata?.name??'');
 const name=profile?.displayName||accountName||data.name;
 const trackedName=session?data.name.trim()||name:name;
 const photo=metadata?.avatar_url??metadata?.picture;
 const details=profile?[profile.role,profile.location,profile.battingHand==='Not set'?'':profile.battingHand,profile.bowlingStyle]:[session&&!page?'Google account':''];
 const hero=(stats:Totals,source:string)=><>
  <PlayerCard name={name} photo={typeof photo==='string'?photo:undefined} details={details} stats={stats}
   edit={profile||session&&!page?'Edit profile':'Create profile'} source={source}/>
  {session&&<View style={{gap:10}}>
   <View style={{flexDirection:'row',borderRadius:18,padding:4,backgroundColor:palette.card}}>
    {(['On device','Verified'] as const).map((label,i)=>{
     const active=verified===Boolean(i);
     return <Pressable key={label} accessibilityRole="tab" accessibilityState={{selected:active}}
      onPress={()=>{setVerified(Boolean(i));if(i&&!page&&!pending)retry()}}
      style={{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',gap:6,flexDirection:'row',borderRadius:15,backgroundColor:active?palette.accent:'transparent'}}>
      {i===1&&pending?<ActivityIndicator size="small" color={active?'white':palette.accent}/>:<Ionicons name={i?'shield-checkmark-outline':'phone-portrait-outline'} size={16} color={active?'white':palette.sub}/>}
      <Text style={{fontSize:13,fontWeight:'700',color:active?'white':palette.sub}}>{label}</Text>
     </Pressable>;
    })}
   </View>
   {!!failure&&<View style={[s.row,{gap:8}]} accessibilityLiveRegion="polite">
    <Ionicons name="cloud-offline-outline" size={18} color={palette.sub}/>
    <Text style={{flex:1,fontSize:13,color:palette.sub}}>{failure}</Text>
    <Pressable accessibilityRole="button" disabled={pending} onPress={retry} style={{minHeight:44,justifyContent:'center',paddingHorizontal:8}}>
     <Text style={{fontWeight:'700',color:palette.accent}}>{pending?'Retrying…':'Retry'}</Text>
    </Pressable>
   </View>}
  </View>}
 </>;
 return <Screen>
  <View style={s.between}><Title>Profile</Title><View style={s.row}>
   {session&&<IconButton icon="refresh-outline" label="Refresh statistics" onPress={retry}/>}
   <IconButton icon="settings-outline" label="Settings" onPress={()=>router.push('/settings')}/>
  </View></View>
  {verified&&page?<>{hero(page.stats,'Verified matches')}<Verified page={page}/></>:
   <PlayerCareerView matches={data.matches} teams={data.teams} playerName={trackedName} playerLinks={data.playerLinks} hero={hero}/>}
  {session?<>{!verified&&<LocalName name={trackedName}/>}<Card><Heading>Account</Heading><Body muted>{session.user.email}</Body>
   <Action label="Account settings" icon="settings-outline" secondary onPress={()=>router.push('/settings')}/>
  </Card></>:<Card><Heading>Connect your account</Heading><Body muted>Sign in to join registered teams and track verified matches separately.</Body>
   <Action label={signingIn?'Connecting…':'Continue with Google'} icon="logo-google" disabled={!configured||signingIn} onPress={()=>void signIn().then(result=>{
    if(result==='cancelled')notify({title:'Sign-in cancelled',tone:'info'});
   }).catch(()=>notify({title:'Sign-in failed',detail:'Please try again.',tone:'error'}))}/>
   {!configured&&<Body muted>Online services are not configured yet.</Body>}
  </Card>}
 </Screen>;
}
