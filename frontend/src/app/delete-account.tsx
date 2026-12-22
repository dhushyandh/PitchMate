import {useEffect,useState} from 'react';
import {Platform} from 'react-native';
import {Action,Back,Body,Card,Heading,Loading,Screen} from '../components/ui';
import {useCloud,api} from '../lib/cloud';
type RequestStatus={requestId:string;requestedAt:string};
export default function DeleteAccount(){const cloud=useCloud();return <AccountDeletion key={cloud.session?.user.id??'signed-out'}/> }
function AccountDeletion(){
 const {session,configured,loading,signIn,signingIn}=useCloud();
 const token=session?.access_token;
 const [status,setStatus]=useState<RequestStatus|null>(null),[busy,setBusy]=useState(false),[checked,setChecked]=useState(false),[error,setError]=useState(''),[confirm,setConfirm]=useState(false);
 useEffect(()=>{let alive=true;if(token)void api<{request:RequestStatus|null}>('/account/deletion',{token}).then(v=>{if(alive){setStatus(v.request);setConfirm(false);setChecked(true)}}).catch(e=>{if(alive)setError(e instanceof Error?e.message:'Unable to check request')});return()=>{alive=false}},[token]);
 async function request(){if(!token||busy||!confirm)return;setBusy(true);setError('');try{const r=await api<{request:RequestStatus}>('/account/deletion',{method:'POST',token,body:{confirm:'DELETE'}});setStatus(r.request);setConfirm(false)}catch(e){setError(e instanceof Error?e.message:'Unable to submit request')}finally{setBusy(false)}}
 if(loading)return <Loading/>;
 return <Screen><Back title="Delete account"/><Card style={{gap:14}}><Heading>Request account deletion</Heading><Body>Your account, online player profile and cloud backups will be permanently deleted once your request is reviewed. Download or save anything you want to keep first.</Body><Body>Shared sports records may require ownership transfer or removal of identifying information. We review them before deleting your account so that other players do not lose their scorecards. Offline scorecards on this device are not automatically erased.</Body>
 {!configured?<Body>Online account services are not configured.</Body>:!session?<Action label="Continue with Google" disabled={signingIn} onPress={()=>{if(Platform.OS==='web')sessionStorage.setItem('pitchmate:delete-return','1');void signIn().catch(e=>setError(String(e)))}}/>:status?<><Heading>Request received</Heading><Body>Submitted {new Date(status.requestedAt).toLocaleDateString()}. Your account remains active until the request is fulfilled.</Body><Body>Reference: {status.requestId}</Body></>:checked?<>{confirm?<><Body>This request cannot be undone in the app. Are you sure you want to continue?</Body><Action label="Confirm deletion request" disabled={busy} onPress={()=>void request()}/><Action label="Keep my account" secondary disabled={busy} onPress={()=>setConfirm(false)}/></>:<Action label="Request deletion" onPress={()=>setConfirm(true)}/>}</>:<Body>Checking account status…</Body>}
 {!!error&&<Body>{error}</Body>}</Card></Screen>
}
