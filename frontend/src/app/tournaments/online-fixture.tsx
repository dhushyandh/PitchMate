import {assignedFixtures} from '../../lib/tournament-access';
import {useRef,useState} from 'react';
import {Share,Text,View,Platform} from 'react-native';
import {router,useLocalSearchParams} from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import {api,useCloud} from '../../lib/cloud';
import {fixturePath,livePath,useLiveResource} from '../../lib/live-tournament';
import type {FixtureInvite,LiveFixture,LiveTournamentDetail,LiveMatch} from '../../../../shared/live-tournament/types';
import type {Side} from '../../../../shared/scoring-engine/index';
import {Action,Back,Badge,Body,Card,Chip,Field,Heading,Loading,Screen,colors,s} from '../../components/ui';
import {PlayingXI,type Lineups} from '../../components/Lineups';
import {DateField,TimeField} from '../../components/ScheduleFields';
import {useFeedback} from '../../components/Feedback';
import {useTheme} from '../../lib/theme';
export default function OnlineFixture(){
 const {id,fixture}=useLocalSearchParams<{id:string;fixture:string}>(),{session,loading}=useCloud();if(loading)return <Loading/>;
 if(!session)return <Screen><Back title="Live fixture"/><Body>Sign in to access this fixture.</Body></Screen>;
 return <FixtureLoader key={session.user.id+':'+id+':'+fixture} id={id} fixture={fixture} token={session.access_token}/>;
}
function FixtureLoader({id,fixture,token}:{id:string;fixture:string;token:string}){
 const resource=useLiveResource<LiveTournamentDetail>(livePath(id),token);const data=resource.value;
 if(!data&&!resource.error)return <Loading/>;
 const fixtures=data?.role==='owner'?data.fixtures:data?assignedFixtures(data):[];
 const f=fixtures.find(x=>x.key===fixture);
 if(!data||data.id!==id||!f)return <Screen><Back title="Fixture"/><Body>{resource.error||'This fixture is not assigned to you.'}</Body>
  <Action label="View tournament" onPress={()=>router.replace({pathname:'/tournaments/public',params:{id}})}/>
 </Screen>;
 return <FixtureForm key={data.role} d={data} f={f} token={token} error={resource.error} apply={resource.apply} refresh={resource.refresh}/>;
}
function FixtureForm({d,f,token,error,apply,refresh}:{d:LiveTournamentDetail;f:LiveFixture;token:string;error:string;apply:(d:LiveTournamentDetail)=>void;refresh:()=>Promise<void>}){
 const {notify}=useFeedback(),{palette,isDark}=useTheme(),base=fixturePath(d.id,f.key),[batting,setBatting]=useState<Side>(0),[date,setDate]=useState(f.edit.date??''),[time,setTime]=useState(f.edit.time??''),[ground,setGround]=useState(f.edit.ground??d.tournament.ground),[invite,setInvite]=useState<FixtureInvite|null>(null),[busy,setBusy]=useState(false),[winner,setWinner]=useState(''),[confirm,setConfirm]=useState<'revoke'|'no-result'|'clear-result'|'tie-break'|null>(null);const lock=useRef(false);
 const owner=d.role==='owner',editable=owner&&d.tournament.phase!=='cancelled'&&!f.score?.innings.length&&!['completed','bye','no-result'].includes(f.status);
 const open=()=>router.push({pathname:'/tournaments/online-match',params:{id:d.id,fixture:f.key}});
 async function action<T>(path:string,body:unknown,done:(value:T)=>void){if(lock.current||error)return;lock.current=true;setBusy(true);try{const value=await api<T>(base+path,{method:'POST',token,body});done(value);setConfirm(null)}catch(e){notify({title:'Fixture update failed',detail:String(e),tone:'error'});void refresh()}finally{lock.current=false;setBusy(false)}}
 const configure=(p:object)=>void action<LiveTournamentDetail>('/configure',{...p,version:f.version},value=>{apply(value);notify({title:'Fixture updated',tone:'success'})});
 const joinLink=invite?'pitchmate://join-tournament?id='+encodeURIComponent(invite.id)+'&fixture='+encodeURIComponent(invite.fixture)+'&code='+invite.code:'';
 const shareMessage=invite?`${d.tournament.name} · Fixture scorer invitation\nTournament ID: ${invite.id}\nFixture: ${invite.fixture}\nCode: ${invite.code}\nOpen PitchMate → Join as fixture scorer and enter these details.`:'';
 async function share(){try{if(Platform.OS==='web'&&navigator.clipboard){await navigator.clipboard.writeText(shareMessage);notify({title:'Scorer invitation copied',tone:'success'})}else await Share.share({message:shareMessage})}catch(e){notify({title:'Could not share invitation',detail:String(e),tone:'error'})}}
 const [lineups,setLineups]=useState<Lineups>({});
 const playing=owner&&(!d.tournament.phase||d.tournament.phase==='live');
 const canInvite=owner&&d.tournament.phase!=='cancelled'&&['ready','live','waiting'].includes(f.status);
 const teamsReady=!!f.teams[0]&&!!f.teams[1];
 const xiReady=!d.tournament.rules||(f.teams.every(t=>!t||(lineups[t.id]?.length??0)===11));
 const checklist:[string,boolean][]=[
  ['Fixture & ground confirmed',!!(ground.trim()||d.tournament.ground)],
  ['Participating teams confirmed',teamsReady],
  ['Playing XI selected (approved squads)',f.started||xiReady],
  ['Scorer assigned',f.canScore||f.assigned],
 ];
 return <Screen><Back title={f.roundLabel+' · '+f.key}/><Card style={{gap:8}}><Text style={{fontSize:13,fontWeight:'800',color:palette.accent}}>{d.tournament.name}</Text><View style={{flexDirection:'row',gap:9,alignItems:'center'}}>{f.teams.map((team,n)=><View key={n} style={{flex:1,alignItems:'center',gap:8}}>{team&&<Badge team={team} size={58}/>}<Text style={{fontWeight:'800',color:palette.ink,textAlign:'center'}}>{team?.name??'To be decided'}</Text></View>)}</View><Body muted>{f.canScore?'You have scoring access':!owner?'Scoring is unavailable for this fixture right now.':f.assigned?'A different scorer is assigned':'Organizer controls scoring'}</Body>{f.score?.result&&<Heading>{f.score.result}</Heading>}{!!error&&<Body muted>Connection unavailable · updates paused</Body>}</Card>
 {editable&&f.edit.locked&&<Card><Heading>Schedule locked</Heading><Body>{f.edit.date} · {f.edit.time} · {f.edit.ground||d.tournament.ground}</Body><Action label="Unlock schedule" secondary disabled={busy||!!error} onPress={()=>configure({kind:'schedule',locked:false,date:f.edit.date,time:f.edit.time,ground:f.edit.ground??''})}/></Card>}
 {editable&&!f.edit.locked&&<Card><Heading>Fixture schedule</Heading><Venues token={token} id={d.id} select={setGround}/><DateField label="Date" value={date} onChangeText={setDate}/><TimeField label="Start time" value={time} onChangeText={setTime}/><Field label="Venue" value={ground} onChangeText={setGround} maxLength={150}/><Action label="Save and lock" disabled={busy||!!error||!date||!time} onPress={()=>configure({kind:'schedule',locked:true,date:date.trim(),time:time.trim(),ground:ground.trim()})}/><Action label="Save schedule"  secondary disabled={busy||!!error} onPress={()=>configure({kind:'schedule',date:date.trim(),time:time.trim(),ground:ground.trim()})}/></Card>}
 {owner&&!f.started&&f.status==='ready'&&<Card style={{gap:6}}><Heading>Match-day checklist</Heading>{checklist.map(([label,done])=><Text key={label} style={{fontSize:13,color:done?palette.accent:palette.sub,fontWeight:done?'700':'500'}}>{done?'✓ ':'○ '}{label}</Text>)}</Card>}
 {d.public&&f.started&&<Action secondary label="Watch live in app" icon="radio-outline" onPress={()=>router.push({pathname:'/live-match',params:{tournamentId:d.id,fixtureKey:f.key}})}/>}
 {f.started&&(owner||f.assignedToMe||f.canScore)&&<Action label={f.canScore&&f.status!=='completed'?'Continue scoring':'View scorecard'} icon="clipboard-outline" onPress={open}/>}
 {!f.started&&f.status==='ready'&&f.canScore&&<Card>{d.tournament.rules&&<PlayingXI teams={f.teams} value={lineups} onChange={setLineups}/>}<Heading>Who bats first?</Heading>{([0,1] as const).map(n=><Chip key={n} label={f.teams[n]?.name??'Team '+(n+1)} selected={batting===n} onPress={()=>setBatting(n)}/>)}<Action label="Start scoring" icon="play-outline" disabled={busy||!!error} onPress={()=>void action<LiveMatch>('/start',{version:f.version,battingFirst:batting,lineups},open)}/></Card>}
 {owner&&<Card style={{gap:10}}>
  <Heading>Officials & Scorers</Heading>
  <Body muted>Invite someone to score this match. Codes expire after 24 hours and can only be used once.</Body>
  <Text style={{fontSize:12.5,fontWeight:'700',color:palette.accent}}>
   {f.canScore?'You are scoring this match':f.assigned?'Assigned scorer active':f.pendingInvite?'Invitation pending':'Organizer controls scoring'}
  </Text>
  {canInvite&&<Action label={invite?'Regenerate PIN':'Generate scorer PIN & QR'} icon="qr-code-outline" disabled={busy||!!error} onPress={()=>void action<FixtureInvite>('/invite',undefined,value=>{setInvite(value);void refresh()})}/>}
  {invite&&<View style={{alignItems:'center',gap:8,paddingTop:4}}>
   <Text style={{fontSize:13,fontWeight:'800',color:palette.ink}}>{d.tournament.name} — {f.key}</Text>
   <Text selectable style={{fontSize:12.5,fontWeight:'700',color:palette.sub}}>Match ID · {invite.id} ({invite.fixture})</Text>
   <Text selectable style={{fontWeight:'800',fontSize:26,letterSpacing:3,color:palette.ink,fontVariant:['tabular-nums']}}>{invite.code}</Text>
   <View style={{backgroundColor:'white',padding:12,borderRadius:17}}><QRCode value={joinLink} size={156} color={colors.ink}/></View>
   <Body muted>One use · expires in 24 hours</Body>
   <Action label="Share scorer invitation" icon="share-social-outline" onPress={()=>void share()}/>
  </View>}
  {(f.assigned||f.pendingInvite||invite)&&<View style={s.row}>
   {canInvite&&<View style={{flex:1}}><Action label="Regenerate PIN" secondary disabled={busy||!!error} onPress={()=>void action<FixtureInvite>('/invite',undefined,value=>{setInvite(value);void refresh()})}/></View>}
   <View style={{flex:1}}><Action label={f.assigned?'Assign myself / revoke':'Revoke access'} secondary disabled={busy||!!error} onPress={()=>setConfirm('revoke')}/></View>
  </View>}
 </Card>}
 {playing&&f.stage==='league'&&['ready','live'].includes(f.status)&&<Action label="Mark no result" secondary disabled={busy||!!error} onPress={()=>setConfirm('no-result')}/>}
 {playing&&!!f.edit.noResult&&<Action label="Clear no-result marker" secondary disabled={busy||!!error} onPress={()=>setConfirm('clear-result')}/>}
 {playing&&f.status==='tie-break'&&<Card><Heading>Record on-field tie-break winner</Heading>{f.teams.map(t=>t&&<Chip key={t.id} label={t.name} selected={winner===t.id} onPress={()=>setWinner(t.id)}/>)}<Action label="Record winner" disabled={!winner||busy||!!error} onPress={()=>setConfirm('tie-break')}/></Card>}
 {owner&&confirm&&<Card style={{backgroundColor:isDark?'#3F1F2E':'#F8E3E9'}}><Heading>Confirm change</Heading><Body>{confirm==='revoke'?'Remove the current scorer and invalidate the outstanding invitation? Any unsynchronized balls on the previous device will NOT be auto-merged.':'tie-break'===confirm?'Record the on-field tie-break winner?':'Update the fixture result? The original scorecard remains saved.'}</Body><View style={s.row}><View style={{flex:1}}><Action label="Confirm" disabled={busy||!!error} onPress={()=>confirm==='revoke'?void action<LiveTournamentDetail>('/revoke',undefined,value=>{setInvite(null);apply(value);notify({title:'Scoring returned to organizer',tone:'success'})}):configure(confirm==='tie-break'?{kind:confirm,winnerId:winner}:{kind:confirm})}/></View><View style={{flex:1}}><Action label="Cancel" secondary onPress={()=>setConfirm(null)}/></View></View></Card>}
 </Screen>
}
function Venues({token,id,select}:{token:string;id:string;select:(name:string)=>void}){
 const {value,error}=useLiveResource<{venues:{id:string;name:string}[]}>('/tournaments/'+id+'/venues',token,120000);
 if(error)return <Body muted>Saved venues unavailable. Enter a venue below.</Body>;
 return <View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>{value?.venues.map(v=><Chip key={v.id} selected={false} label={v.name} onPress={()=>select(v.name)}/>)}</View>
}
