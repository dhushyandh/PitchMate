import {useRef,useState} from 'react';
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
 const [matchId,setMatchId]=useState(params.matchId||''),[credential,setCredential]=useState(params.credential||''),[kind,setKind]=useState(params.kind==='viewer'?'viewer':'representative'),[scan,setScan]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [permission,requestPermission]=useCameraPermissions();const scanned=useRef(false),joining=useRef(false);
 const {notify}=useFeedback();const {palette}=useTheme();const {configured,session,signIn,setViewerCredential}=useCloud();const {commit}=useData();
 async function join(){if(joining.current)return;if(!configured){setError('Online match access is not configured.');return}if(!matchId.trim()||!credential.trim()){setError('Enter the match ID and PIN.');return}joining.current=true;setBusy(true);setError('');try{
 if(kind==='viewer'){await api<ViewerSnapshot>('/public/matches/'+encodeURIComponent(matchId.trim()),{viewerCredential:credential.trim()});setViewerCredential(matchId.trim(),credential.trim());notify({title:'Match joined',detail:'You have viewer access.',tone:'success'});router.replace({pathname:'/viewer/[id]',params:{id:matchId.trim()}})}
 else {if(!session)throw new Error('Sign in with Google before joining as a representative');const r=await api<SharedSnapshot>('/matches/'+encodeURIComponent(matchId.trim())+'/join',{method:'POST',token:session.access_token,body:{credential:credential.trim()}});await commit(d=>({...d,sharedMatches:[{id:r.matchId,teams:[r.config.teams[0].name,r.config.teams[1].name],userId:session.user.id},...d.sharedMatches.filter(x=>x.id!==r.matchId)]}));notify({title:'Match joined',detail:'You have representative access.',tone:'success'});router.replace({pathname:'/shared/[id]',params:{id:r.matchId}})}
 }catch(e){setError(e instanceof Error?e.message:String(e))}finally{joining.current=false;setBusy(false)}}
 async function camera(){if(!permission?.granted){const p=await requestPermission();if(!p.granted){setError('Camera permission is needed to scan QR codes.');return}}scanned.current=false;setError('');setScan(true)}
 function read(data:string){if(scanned.current)return;scanned.current=true;try{const u=new URL(data);if(u.protocol!=='pitchmate:'||u.hostname!=='join')throw new Error();const mid=u.searchParams.get('matchId'),k=u.searchParams.get('kind'),c=u.searchParams.get('credential');if(!mid||!c||!['viewer','representative'].includes(k||''))throw new Error();setMatchId(mid);setKind(k!);setCredential(c);setScan(false);setError('')}catch{setScan(false);setError('That is not a valid Pitchmate QR code. Try again.')}}
 return <Screen><Back title="Join match"/>
 <Card style={{alignItems:'center',paddingVertical:20,gap:9}}><View style={{width:68,height:68,borderRadius:24,backgroundColor:palette.accentSoft,alignItems:'center',justifyContent:'center'}}><Ionicons name="qr-code-outline" size={34} color={palette.accent}/></View><Heading>Have an invitation?</Heading><Body muted>{Platform.OS==='web'?'Enter the invitation PIN here, or scan the QR in the mobile app.':'Scan the match QR or enter the PIN.'}</Body>{Platform.OS!=='web'&&<Action label={scan?'Close scanner':'Scan QR code'} secondary icon="scan-outline" onPress={()=>scan?setScan(false):void camera()}/>}</Card>
 {scan&&<Card><CameraView style={{height:270,borderRadius:20}} barcodeScannerSettings={{barcodeTypes:['qr']}} onBarcodeScanned={e=>read(e.data)}/></Card>}
 <Card><Heading>Join as</Heading><View style={{flexDirection:'row',gap:8}}><View style={{flex:1}}><Chip label="Representative" selected={kind==='representative'} onPress={()=>setKind('representative')}/></View><View style={{flex:1}}><Chip label="Viewer" selected={kind==='viewer'} onPress={()=>setKind('viewer')}/></View></View><Body muted>{kind==='representative'?'Manage scoring for your team when it is your turn.':'Follow the scorecard in real time, without editing.'}</Body><Field label="Match ID" value={matchId} onChangeText={setMatchId} placeholder="Enter match ID" autoCapitalize="none"/><Field label="Invitation PIN or token" value={credential} onChangeText={setCredential} placeholder="Enter PIN" autoCapitalize="none" secureTextEntry/></Card>
 {!configured&&<View style={[s.row,{paddingHorizontal:5}]}><Ionicons name="cloud-offline-outline" size={20} color={palette.sub}/><Text style={{color:palette.sub,fontSize:13,flex:1}}>Online invitations are unavailable until the cloud service is configured.</Text></View>}
 {!!error&&<Text accessibilityRole="alert" style={{color:palette.pink,fontSize:14}}>{error}</Text>}
 {configured&&kind==='representative'&&!session?<Action label="Continue with Google" onPress={()=>void signIn().catch(e=>notify({title:'Sign in failed',detail:String(e),tone:'error'}))}/>:<Action label={busy?'Joining…':'Join match'} disabled={busy||!configured} onPress={()=>void join()}/>}</Screen>
}
