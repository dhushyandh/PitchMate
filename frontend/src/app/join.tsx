import {useCallback,useEffect,useRef,useState} from 'react';
import {Platform,View,Text} from 'react-native';
import {router,useLocalSearchParams} from 'expo-router';
import {CameraView,useCameraPermissions} from 'expo-camera';
import Ionicons from '@expo/vector-icons/Ionicons';
import {Action,Back,Body,Card,Chip,Field,Heading,Screen,s} from '../components/ui';
import {useTheme} from '../lib/theme';
import {api,useCloud,type SharedSnapshot,type ViewerSnapshot} from '../lib/cloud';
import {useData} from '../lib/data';
import {useFeedback} from '../components/Feedback';
export default function Join(){
 const params=useLocalSearchParams<{matchId?:string;kind?:string;credential?:string}>();
 return <JoinForm key={JSON.stringify(params)} params={params}/>;
}
function JoinForm({params}:{params:{matchId?:string;kind?:string;credential?:string}}){
 const [matchId,setMatchId]=useState(params.matchId||''),[credential,setCredential]=useState(params.credential||''),[kind,setKind]=useState<'viewer'|'representative'>(params.kind==='viewer'?'viewer':'representative'),[scan,setScan]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [permission,requestPermission]=useCameraPermissions();const scanned=useRef(false),joining=useRef(false),autoJoined=useRef(false);
 const {notify}=useFeedback();const {palette}=useTheme();const {configured,session,signIn,setViewerCredential}=useCloud();const {commit}=useData();
 const joinWith=useCallback(async(rawMatchId:string,targetKind:'viewer'|'representative',rawCredential:string)=>{
  if(joining.current)return;
  if(!configured){setError('Online match access is not configured.');return}
  const cleanId=rawMatchId.trim();
  const cleanCredential=rawCredential.replace(/\s+/g,'').trim();
  if(!cleanId||!cleanCredential){setError('Enter the match ID and PIN.');return}
  joining.current=true;setBusy(true);setError('');
  try{
   if(targetKind==='viewer'){
    await api<ViewerSnapshot>('/public/matches/'+encodeURIComponent(cleanId),{viewerCredential:cleanCredential});
    setViewerCredential(cleanId,cleanCredential);
    notify({title:'Match joined',detail:'You have viewer access.',tone:'success'});
    router.replace({pathname:'/viewer/[id]',params:{id:cleanId}});
   }else{
    if(!session){
     setError('Sign in with Google to finish joining as a representative.');
     return;
    }
    const r=await api<SharedSnapshot>('/matches/'+encodeURIComponent(cleanId)+'/join',{method:'POST',token:session.access_token,body:{credential:cleanCredential}});
    await commit(d=>({...d,sharedMatches:[{id:r.matchId,teams:[r.config.teams[0].name,r.config.teams[1].name],userId:session.user.id},...d.sharedMatches.filter(x=>x.id!==r.matchId)]}));
    notify({title:'Match joined',detail:'You have representative access.',tone:'success'});
    router.replace({pathname:'/shared/[id]',params:{id:r.matchId}});
   }
  }catch(e){setError(e instanceof Error?e.message:String(e))}finally{joining.current=false;setBusy(false)}
 },[configured,session,setViewerCredential,notify,commit]);
 const join=()=>joinWith(matchId,kind,credential);
 // Auto-join when opened directly from a Pitchmate invitation deep link.
 useEffect(()=>{
  if(autoJoined.current||!configured||!params.matchId||!params.credential)return;
  const targetKind=params.kind==='viewer'?'viewer':'representative';
  if(targetKind==='representative'&&!session)return;
  const {matchId:mid,credential:cred}=params;
  autoJoined.current=true;
  const timer=setTimeout(()=>void joinWith(mid,targetKind,cred),0);
  return()=>clearTimeout(timer);
 },[configured,params.matchId,params.kind,params.credential,session,joinWith]);
 async function camera(){if(!permission?.granted){const p=await requestPermission();if(!p.granted){setError('Camera permission is needed to scan QR codes.');return}}scanned.current=false;setError('');setScan(true)}
 function read(data:string){
  if(scanned.current)return;
  scanned.current=true;
  try{
   const u=new URL(data);
   if(u.protocol!=='pitchmate:'||u.hostname!=='join')throw new Error();
   const mid=u.searchParams.get('matchId'),k=u.searchParams.get('kind'),c=u.searchParams.get('credential');
   if(!mid||!c||!['viewer','representative'].includes(k||''))throw new Error();
   const targetKind=k as 'viewer'|'representative';
   setMatchId(mid);setKind(targetKind);setCredential(c);setScan(false);setError('');
   // Immediately redeem the scanned QR code without extra taps.
   void joinWith(mid,targetKind,c);
  }catch{setScan(false);setError('That is not a valid Pitchmate QR code. Try again.')}
 }
 return <Screen><Back title="Join match"/>
 <Card style={{alignItems:'center',paddingVertical:20,gap:9}}><View style={{width:68,height:68,borderRadius:24,backgroundColor:palette.accentSoft,alignItems:'center',justifyContent:'center'}}><Ionicons name="qr-code-outline" size={34} color={palette.accent}/></View><Heading>Have an invitation?</Heading><Body muted>{Platform.OS==='web'?'Enter the invitation PIN here, or scan the QR in the mobile app.':'Scan the match QR to join automatically, or enter the ID and PIN.'}</Body>{Platform.OS!=='web'&&<Action label={scan?'Close scanner':'Scan QR code'} secondary icon="scan-outline" onPress={()=>scan?setScan(false):void camera()}/>}</Card>
 {scan&&<Card><CameraView style={{height:270,borderRadius:20}} barcodeScannerSettings={{barcodeTypes:['qr']}} onBarcodeScanned={e=>read(e.data)}/></Card>}
 <Card><Heading>Join as</Heading><View style={{flexDirection:'row',gap:8}}><View style={{flex:1}}><Chip label="Representative" selected={kind==='representative'} onPress={()=>setKind('representative')}/></View><View style={{flex:1}}><Chip label="Viewer" selected={kind==='viewer'} onPress={()=>setKind('viewer')}/></View></View><Body muted>{kind==='representative'?'Manage scoring for your team when it is your turn.':'Follow the scorecard in real time, without editing.'}</Body><Field label="Match ID" value={matchId} onChangeText={v=>setMatchId(v.toUpperCase())} placeholder="e.g. 7K4M9P" autoCapitalize="characters"/><Field label="Invitation PIN or token" value={credential} onChangeText={setCredential} placeholder="e.g. 2791 4008" autoCapitalize="none" secureTextEntry/></Card>
 {!configured&&<View style={[s.row,{paddingHorizontal:5}]}><Ionicons name="cloud-offline-outline" size={20} color={palette.sub}/><Text style={{color:palette.sub,fontSize:13,flex:1}}>Online invitations are unavailable until the cloud service is configured.</Text></View>}
 {!!error&&<Text accessibilityRole="alert" style={{color:palette.pink,fontSize:14}}>{error}</Text>}
 {configured&&kind==='representative'&&!session?<Action label="Continue with Google" onPress={()=>void signIn().catch(e=>notify({title:'Sign in failed',detail:String(e),tone:'error'}))}/>:<Action label={busy?'Joining…':'Join match'} disabled={busy||!configured} onPress={()=>void join()}/>}</Screen>
}
