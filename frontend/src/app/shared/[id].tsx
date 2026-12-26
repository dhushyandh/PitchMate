import {MatchListing} from '../../components/SharedLive';
import {readPending,writePending} from '../../lib/scoring-outbox';
import {useOnPull} from '../../components/Refresh';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Alert,Animated,Modal,PanResponder,Pressable,Share,View,Text,ScrollView} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {useLocalSearchParams,router} from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import {api,ApiHttpError,supabase,useCloud,type Invitation,type SharedSnapshot} from '../../lib/cloud';
import {buildInviteQrPayload,formatInvitePin,formatInviteShareMessage} from '../../../../shared/cricket/invite-qr';
import {id as eventId,useData} from '../../lib/data';
import {useTheme} from '../../lib/theme';
import {Action,Back,Body,Card,Heading,Loading,Screen,s} from '../../components/ui';
import {MatchBoard} from '../../components/MatchBoard';
import {AuthoritySection} from '../../components/AuthoritySheet';
import {useFeedback} from '../../components/Feedback';
import {scoringMessage,vibrateScoring} from '../../lib/scoring-feedback';
import type {Session} from '@supabase/supabase-js';
import type {Command} from '../../../../shared/scoring-engine/index';
type PendingUpdate={path:'/events'|'/undo';body:Record<string,unknown>;command?:Command};
export default function SharedMatch(){
 const params=useLocalSearchParams<{id:string;invitePin?:string;inviteToken?:string;inviteExpiresAt?:string;inviteKind?:string}>();
 const {session,loading}=useCloud();
 if(loading)return <Loading/>;
 if(!session)return <Screen><Back title="Shared match"/><Body>Sign in from Profile to manage your shared match.</Body></Screen>;
 const initialInvite=params.invitePin&&params.inviteToken&&params.inviteExpiresAt?{
  matchId:params.id,
  kind:(params.inviteKind==='viewer'?'viewer':'representative') as 'representative'|'viewer',
  pin:params.invitePin,
  token:params.inviteToken,
  expiresAt:params.inviteExpiresAt,
  version:0,
  link:'',
 }:null;
 return <AccountMatch key={session.user.id+':'+params.id} id={params.id} session={session} initialInvite={initialInvite}/>;
}
function AccountMatch({id,session,initialInvite}:{id:string;session:Session;initialInvite:Invitation|null}){
 const {notify}=useFeedback();const {data}=useData();const {palette,isDark}=useTheme();const [snap,setSnap]=useState<SharedSnapshot|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[showInvite,setShowInvite]=useState(!!initialInvite),[invite,setInvite]=useState<Invitation|null>(initialInvite);const current=useRef<SharedSnapshot|null>(null);const writeLock=useRef(false),readLock=useRef(false);
 const [sheetY]=useState(()=>new Animated.Value(0));
 const closeInvite=useCallback(()=>{
  Animated.timing(sheetY,{toValue:520,duration:180,useNativeDriver:true}).start(()=>{setShowInvite(false);sheetY.setValue(0)});
 },[sheetY]);
 const panResponder=useMemo(()=>PanResponder.create({
  onStartShouldSetPanResponder:()=>true,
  onMoveShouldSetPanResponder:(_,g)=>Math.abs(g.dy)>6&&Math.abs(g.dy)>Math.abs(g.dx),
  onPanResponderMove:(_,g)=>{if(g.dy>0)sheetY.setValue(g.dy)},
  onPanResponderRelease:(_,g)=>{
   if(g.dy>100||g.vy>0.7)closeInvite();
   else Animated.spring(sheetY,{toValue:0,bounciness:4,useNativeDriver:true}).start();
  },
 }),[sheetY,closeInvite]);
 const formatPin=formatInvitePin;
 const [pending,setPending]=useState<PendingUpdate|null>(null);const pendingRef=useRef<PendingUpdate|null>(null);
 const [conflictLabel,setConflictLabel]=useState<string|null>(null);
 const scope='shared:'+session.user.id+':'+id;
 const conflictScope='conflict:'+scope;
 const [outboxReady,setOutboxReady]=useState(false),[outboxError,setOutboxError]=useState(false);
 function storePending(p:PendingUpdate|null){pendingRef.current=p;setPending(p)}
 useEffect(()=>{let alive=true;Promise.all([readPending<PendingUpdate>(scope),readPending<{label:string}>(conflictScope)]).then(([p,c])=>{if(alive){pendingRef.current=p;setPending(p);setConflictLabel(c?.label??null);setOutboxReady(true)}}).catch(()=>{if(alive)setOutboxError(true)});return()=>{alive=false}},[scope,conflictScope]);
 const apply=useCallback((value:SharedSnapshot)=>{if(!current.current||value.version>current.current.version||value.version===current.current.version&&JSON.stringify(value.access)!==JSON.stringify(current.current.access)){current.current=value;setSnap(value)}},[]);
 const refresh=useCallback(async()=>{if(!id||readLock.current)return;readLock.current=true;try{const s=await api<SharedSnapshot>('/matches/'+encodeURIComponent(id),{token:session.access_token});apply(s);setError('')}catch(e){setError(e instanceof Error?e.message:String(e))}finally{readLock.current=false}},[id,session,apply]);
 useOnPull(refresh);
 useEffect(()=>{
 if(!session||!id)return;
 const initial=setTimeout(()=>void refresh(),0);const timer=setInterval(()=>void refresh(),8000);
 const client=supabase;let alive=true;let channel:ReturnType<NonNullable<typeof supabase>['channel']>|undefined;
 if(client){void client.realtime.setAuth(session.access_token).then(()=>{if(!alive)return;channel=client.channel('match:'+id,{config:{private:true}}).on('broadcast',{event:'changed'},()=>void refresh()).subscribe()}).catch(()=>{})}
 return()=>{alive=false;clearTimeout(initial);clearInterval(timer);if(channel&&client)void client.removeChannel(channel)};
 },[session,id,refresh]);
 async function mutate(path:string,body:Record<string,unknown>){if(!outboxReady||writeLock.current||pendingRef.current||!current.current)return false;writeLock.current=true;setBusy(true);try{const r=await api<SharedSnapshot>('/matches/'+encodeURIComponent(id)+path,{method:'POST',token:session.access_token,body});apply(r);setError('');return true}catch(e){notify({title:'Update not saved',detail:e instanceof Error?e.message:String(e),tone:'error'});void refresh();return false}finally{writeLock.current=false;setBusy(false)}}
 async function submitPending(update:PendingUpdate){
  if(!outboxReady||writeLock.current||pendingRef.current!==update)return false;
  writeLock.current=true;setBusy(true);
  try{
   await writePending(scope,update);
   const r=await api<SharedSnapshot>('/matches/'+encodeURIComponent(id)+update.path,{method:'POST',token:session.access_token,body:update.body});
   apply(r);setError('');await writePending(scope,null);storePending(null);
   if(update.command){const latest=current.current;if(latest){const message=scoringMessage(update.command,latest.scorecard,latest.config);if(message&&data.preferences.scoringHighlights)notify(message)}vibrateScoring(update.command,data.preferences)}
   else notify({title:'Last action undone',detail:'Both scorecards have been updated.',tone:'info',icon:'arrow-undo-outline'});
   return true;
  }catch(e){
   const definitive=e instanceof ApiHttpError&&e.status>=400&&e.status<500&&e.status!==408&&e.status!==429;
   if(definitive){
    const label=update.command?update.command.type:'undo';
    try{
     if(e instanceof ApiHttpError&&(e.status===403||e.status===409)){
      await writePending(conflictScope,{label,body:update.body,at:new Date().toISOString()});
      setConflictLabel(label);
     }
     await writePending(scope,null);storePending(null);
    }catch{notify({title:'Unable to clear queued action',tone:'warning'});return false}
    setError('Refresh required');
    notify({title:'Update preserved for review',detail:e.message,tone:'warning'});
    void refresh();
   }
   else {notify({title:'Update not confirmed',detail:'Check the last update before adding another ball.',tone:'warning'});void refresh()}
   return false
  }finally{writeLock.current=false;setBusy(false)}
 }
 async function command(c:Command){
  const r=current.current;if(!outboxReady||!r||writeLock.current||pendingRef.current||error)return false;
  const update:PendingUpdate={path:'/events',body:{eventId:eventId(),expectedVersion:r.version,scoringEpoch:r.scoringEpoch,command:c},command:c};
  storePending(update);return submitPending(update)
 }
 function correct(target:string){
  const r=current.current;if(!outboxReady||!r||writeLock.current||pendingRef.current||error||!r.access.canUndo||r.events.at(-1)?.id!==target)return;
  const update:PendingUpdate={path:'/undo',body:{targetEventId:target,correctionId:eventId(),expectedVersion:r.version,scoringEpoch:r.scoringEpoch}};
  storePending(update);void submitPending(update)
 }
 async function makeInvite(kind:'representative'|'viewer'){if(!outboxReady||!current.current||writeLock.current||pendingRef.current)return;writeLock.current=true;setBusy(true);try{const data=await api<Invitation>('/matches/'+encodeURIComponent(id)+'/invitations',{method:'POST',token:session.access_token,body:{kind,expectedVersion:current.current.version}});setInvite(data);await refresh()}catch(e){Alert.alert('Invitation',String(e));void refresh()}finally{writeLock.current=false;setBusy(false)}}
 if(!snap)return error?<Screen><Back title="Shared match"/><Body>{error}</Body><Action label="Retry" onPress={()=>void refresh()}/></Screen>:<Loading/>;
 const body={expectedVersion:snap.version,scoringEpoch:snap.scoringEpoch};
 const active=snap.access.role==='active-scorer';
 const canInviteOpposition=snap.access.side===0?!snap.access.representativeBConnected:!snap.access.representativeAConnected;
 const activeSide=snap.access.activeSide;
 return <>
 <MatchBoard match={{config:snap.config,events:snap.events}} busy={busy||!outboxReady||!!error||!!pending} canScore={active} mode={active?'Active scorer':'Representative'}
 activeScorerTeam={activeSide===0||activeSide===1?snap.config.teams[activeSide].name:undefined}
 representatives={[snap.access.representativeAConnected,snap.access.representativeBConnected]}
 notice={!outboxReady?(outboxError?'Unable to read saved updates. Reopen the match.':'Checking saved scoring updates…'):pending?(busy?'Saving your update…':'Last update is not confirmed. Scoring paused.'):error?'Connection unavailable. Scoring paused until synced.':active?'You can update the scorecard.':'You have read-only access for now.'}
 firstInningsConfirmed={snap.access.firstInningsConfirmed} confirmed={snap.access.confirmed} verified={snap.access.verified}
 correctionCount={snap.access.correctionCount}
 onUndo={snap.access.canUndo?correct:undefined}
 syncAction={pending?()=>void submitPending(pending):undefined} syncRetrying={busy}
 autoCelebration={!showInvite} onCommand={command} onConfirmInnings={()=>void mutate('/confirm-innings',body).then(ok=>{if(ok)notify({title:'Innings confirmed',detail:'Scoring access has been updated.',tone:'success'})})}
 onFallback={snap.access.canFallback?()=>Alert.alert('Fallback scoring','Take control only if the next representative is unavailable.',[{text:'Cancel',style:'cancel'},{text:'Continue',onPress:()=>void mutate('/fallback-scorer',body)}]):undefined}
 onConfirmResult={()=>void mutate('/confirm-result',{expectedVersion:snap.version}).then(ok=>{if(ok)notify({title:'Result confirmed',tone:'success'})})}
 onInvite={()=>{sheetY.setValue(0);setInvite(null);setShowInvite(true)}}/>
 <Modal visible={showInvite} transparent animationType="slide" onRequestClose={closeInvite}>
 <View style={{flex:1,justifyContent:'flex-end',backgroundColor:'#12091E88'}}>
 <Pressable accessibilityRole="button" accessibilityLabel="Close share sheet" onPress={closeInvite} style={{flex:1}}/>
 <Animated.View style={{maxHeight:'90%',backgroundColor:isDark?'#1E142C':'#FBF6FF',borderColor:palette.cardBorder,borderTopWidth:1,borderTopLeftRadius:32,borderTopRightRadius:32,padding:20,paddingTop:10,gap:14,transform:[{translateY:sheetY}]}}>
 <View {...panResponder.panHandlers} style={{paddingTop:6,paddingBottom:8,gap:12}}>
  <View style={{alignSelf:'center',width:42,height:5,borderRadius:3,backgroundColor:palette.divider}}/>
  <View style={s.between}><Heading>Share match access</Heading><Text style={{fontSize:12,color:palette.sub}}>{snap.config.teams.map(t=>t.name).join(' vs ')}</Text></View>
 </View>
 <ScrollView contentContainerStyle={{gap:13}} showsVerticalScrollIndicator={false}>{!invite?<><MatchListing id={id}/><Card style={{gap:9}}><View style={s.row}><Ionicons name="people-outline" size={25} color={palette.accent}/><View style={{flex:1}}><Heading>Team representative</Heading><Body muted>Scoring control switches at innings break.</Body></View></View><Action label={canInviteOpposition?'Create scorer invitation':'Opposition already joined'} disabled={busy||!!pending||!canInviteOpposition||snap.scorecard.phase==='completed'} onPress={()=>void makeInvite('representative')}/></Card><Card style={{gap:9}}><View style={s.row}><Ionicons name="eye-outline" size={25} color={palette.accent}/><View style={{flex:1}}><Heading>Viewer</Heading><Body muted>Follow the match without editing scores.</Body></View></View><Action label="Create viewer invitation" secondary disabled={busy||!!pending} onPress={()=>void makeInvite('viewer')}/></Card><AuthoritySection snap={snap} userId={session.user.id} busy={busy} hasPendingOutbox={!!pending} conflictLabel={conflictLabel} onDismissConflict={()=>{void writePending(conflictScope,null);setConflictLabel(null)}} onRevokeInvite={kind=>void mutate('/invitations/revoke',{kind,expectedVersion:snap.version}).then(ok=>{if(ok)notify({title:'Invitation revoked',tone:'success'})})} onRequestAccess={reason=>void mutate('/authority/request',{...body,reason}).then(ok=>{if(ok)notify({title:'Access request sent',tone:'success'})})} onRequestTransfer={reason=>void mutate('/authority/transfer',{...body,reason}).then(ok=>{if(ok)notify({title:'Handover offer sent',tone:'success'})})} onRespondTransfer={accept=>void mutate('/authority/respond',{...body,accept}).then(ok=>{if(ok)notify({title:accept?'Handover accepted':'Handover declined',tone:'success'})})} onEmergencyTakeover={reason=>void mutate('/authority/takeover',{...body,reason,acknowledged:true}).then(ok=>{if(ok)notify({title:'Scoring authority recovered',tone:'warning'})})} onReplaceRep={(side,reason)=>Alert.alert('Replace representative','Remove this representative and revoke access immediately?',[{text:'Cancel',style:'cancel'},{text:'Replace',style:'destructive',onPress:()=>void mutate('/authority/replace',{...body,side,reason}).then(ok=>{if(ok)notify({title:'Representative replaced',tone:'success'})})}])} onLeave={()=>Alert.alert('Leave match','Are you sure you want to leave this shared match?',[{text:'Cancel',style:'cancel'},{text:'Leave',style:'destructive',onPress:()=>void api('/matches/'+encodeURIComponent(id)+'/authority/leave',{method:'POST',token:session.access_token,body:{...body,reason:'Left match'}}).then(()=>{closeInvite();router.replace('/(tabs)/matches')}).catch(e=>notify({title:'Could not leave',detail:String(e),tone:'error'}))}])}/></>:<Card style={{alignItems:'center',gap:12}}><Heading>{invite.kind==='viewer'?'Viewer access':'Representative access'}</Heading><View style={{padding:15,backgroundColor:'#FFF',borderRadius:20}}><QRCode value={buildInviteQrPayload({matchId:invite.matchId,kind:invite.kind,credential:invite.kind==='viewer'?invite.token:invite.pin,expiresAt:invite.expiresAt})} size={160} backgroundColor="#fff" color="#241C32"/></View><Body muted>Scan in Pitchmate or enter this PIN</Body><Text selectable style={{color:palette.ink,fontSize:29,letterSpacing:3,fontWeight:'800'}}>{formatPin(invite.pin)}</Text><Text selectable style={{fontSize:13,fontWeight:'700',color:palette.sub,textAlign:'center'}}>Match ID: {invite.matchId}</Text><Body muted>Expires {new Date(invite.expiresAt).toLocaleString()}</Body><Body muted>Share the Match ID and PIN above. Guests can join inside Pitchmate until it expires.</Body><Action label="Share invitation" icon="share-social-outline" onPress={()=>void Share.share({message:formatInviteShareMessage({matchTitle:snap.config.teams.map(t=>t.name).join(' vs '),matchId:invite.matchId,kind:invite.kind,pin:invite.pin,expiresAt:invite.expiresAt})}).catch(e=>Alert.alert('Share',String(e)))}/><Action label="Back to access options" secondary onPress={()=>setInvite(null)}/></Card>}</ScrollView>
 <Action label="Done" secondary onPress={closeInvite}/>
 </Animated.View></View></Modal></>
}
