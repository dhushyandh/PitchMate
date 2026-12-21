import {useRef,useState} from 'react';
import {Platform,Text,View} from 'react-native';
import {router,useLocalSearchParams} from 'expo-router';
import {CameraView,useCameraPermissions} from 'expo-camera';
import Ionicons from '@expo/vector-icons/Ionicons';
import type {ClubTeam} from '../../../shared/cricket/types';
import {api,useCloud} from '../lib/cloud';
import {Action,Back,Body,Card,Field,Heading,Screen} from '../components/ui';
import {useTheme} from '../lib/theme';
import {useFeedback} from '../components/Feedback';
export default function JoinTeam(){const {code}=useLocalSearchParams<{code?:string}>();return <JoinForm initial={typeof code==='string'?code:''}/>}
function JoinForm({initial}:{initial:string}){
 const {session,configured,signIn}=useCloud(),{notify}=useFeedback(),{palette}=useTheme();const [code,setCode]=useState(initial.toUpperCase()),[scanning,setScanning]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');const [permission,requestPermission]=useCameraPermissions();const scanLock=useRef(false),lock=useRef(false);
 async function scan(){if(!permission?.granted){const p=await requestPermission();if(!p.granted){setError('Allow camera access to scan a team QR code.');return}}scanLock.current=false;setError('');setScanning(true)}
 function read(value:string){if(scanLock.current)return;scanLock.current=true;setScanning(false);try{const u=new URL(value),c=u.searchParams.get('code');if(u.protocol!=='pitchmate:'||u.hostname!=='join-team'||!c||!/^[0-9a-f]{12}$/i.test(c))throw new Error();setCode(c.toUpperCase());setError('')}catch{setError('Invalid team QR code. Try another code.')}}
 async function join(){if(!session||lock.current)return;const c=code.trim().toUpperCase();if(!/^[0-9A-F]{12}$/.test(c)){setError('Enter the 12-character team code.');return}lock.current=true;setBusy(true);setError('');try{const t=await api<ClubTeam>('/cricket/teams/join',{method:'POST',token:session.access_token,body:{code:c}});notify({title:'Team joined',detail:t.name,tone:'success'});router.replace({pathname:'/club-team',params:{id:t.id}})}catch(e){setError(e instanceof Error?e.message:String(e))}finally{lock.current=false;setBusy(false)}}
 return <Screen compact><Back title="Join registered team"/><Card style={{alignItems:'center',gap:11,padding:20}}><View style={{width:66,height:66,borderRadius:23,backgroundColor:palette.accentSoft,alignItems:'center',justifyContent:'center'}}><Ionicons name="qr-code-outline" size={35} color={palette.accent}/></View><Heading>Join your squad</Heading><Body muted>Scan the team QR code or enter the code from the owner. This connects your player profile to the team.</Body>{Platform.OS!=='web'&&<Action label={scanning?'Stop scanning':'Scan team QR'} icon="scan-outline" secondary onPress={()=>scanning?setScanning(false):void scan()}/>}</Card>
 {scanning&&<Card><CameraView style={{height:260,borderRadius:20}} barcodeScannerSettings={{barcodeTypes:['qr']}} onBarcodeScanned={e=>read(e.data)}/></Card>}
 <Card><Field label="Team code" placeholder="Enter 12-character code" autoCapitalize="characters" value={code} maxLength={12} onChangeText={v=>setCode(v.toUpperCase())}/>{!!error&&<Text style={{color:palette.pink,fontSize:13}} accessibilityRole="alert">{error}</Text>}{session?<Action label="Join team" onPress={()=>void join()} disabled={busy||!configured}/>:<Action label="Continue with Google" disabled={!configured} icon="logo-google" onPress={()=>void signIn().catch(e=>notify({title:'Sign in failed',detail:String(e),tone:'error'}))}/>}<Action label="Create or edit cricket profile" secondary onPress={()=>router.push('/player-editor')}/>{!configured&&<Body muted>Online team access is not configured yet.</Body>}</Card>
 </Screen>
}
