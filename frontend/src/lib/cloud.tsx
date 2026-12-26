import { userError } from './user-error';
import {recoveryBuild} from './build-mode';
import 'react-native-url-polyfill/auto';
import Constants from 'expo-constants';
import {watchSession} from './session-start';
import React,{createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {AppState,Platform} from 'react-native';
import {createClient,processLock,type Session} from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import {signInWithNativeGoogle,signOutNativeGoogle} from './native-google';
import {shouldClearPrivateCache} from '../../../shared/auth/capabilities';
import type {MatchConfig,Event,ScoreState,Command} from '../../../shared/scoring-engine/index';

const cloud=Constants.expoConfig?.extra?.cloud;
const url=cloud?.url as string|undefined;
const key=cloud?.key as string|undefined;
const googleWebClientId:string=cloud?.google??'';
const rawApiURL:string=cloud?.api??'';
export const apiURL=rawApiURL.replace(/\/api\/v1\/?$/i,'').replace(/\/$/,'');
const enabled=!recoveryBuild&&Boolean(url&&key&&apiURL);
const storage={
 async getItem(k:string){if(Platform.OS==='web')return typeof window!=='undefined'?window.localStorage.getItem(k):null;const count=Number(await SecureStore.getItemAsync(k+'.parts')||0);if(!count)return null;let v='';for(let n=0;n<count;n++){const chunk=await SecureStore.getItemAsync(k+'.'+n);if(chunk===null)return null;v+=chunk}return v},
 async setItem(k:string,v:string){if(Platform.OS==='web'){window.localStorage.setItem(k,v);return}const prior=Number(await SecureStore.getItemAsync(k+'.parts')||0);const chunks=v.match(/[\s\S]{1,1500}/g)||[''];for(let n=0;n<chunks.length;n++)await SecureStore.setItemAsync(k+'.'+n,chunks[n]);await SecureStore.setItemAsync(k+'.parts',String(chunks.length));for(let n=chunks.length;n<prior;n++)await SecureStore.deleteItemAsync(k+'.'+n)},
 async removeItem(k:string){if(Platform.OS==='web'){window.localStorage.removeItem(k);return}const count=Number(await SecureStore.getItemAsync(k+'.parts')||0);for(let n=0;n<count;n++)await SecureStore.deleteItemAsync(k+'.'+n);await SecureStore.deleteItemAsync(k+'.parts')}
};
export const supabase=enabled?createClient(url!,key!,{auth:{storage,autoRefreshToken:true,persistSession:true,detectSessionInUrl:Platform.OS==='web',flowType:'pkce',lock:processLock}}):null;
type Cloud={configured:boolean;session:Session|null;loading:boolean;signingIn:boolean;signIn:()=>Promise<'signed-in'|'cancelled'|'redirecting'>;completeNativeSignIn:(code:string)=>Promise<void>;signOut:()=>Promise<void>;setViewerCredential:(id:string,value:string)=>void;viewerCredential:(id:string)=>string|undefined};
const Context=createContext<Cloud|null>(null);
export function CloudProvider({children}:{children:ReactNode}){
 const [session,setSession]=useState<Session|null>(null);const [loading,setLoading]=useState(!!supabase);
 const viewer=useRef<Record<string,string>>({});
 const prevUserId=useRef<string|null>(null);
 const [signingIn,setSigningIn]=useState(false);const signInLock=useRef(false);const exchange=useRef<{code:string;task:Promise<void>}|null>(null);
 useEffect(()=>{
  const client=supabase;
  if(!client)return;
  return watchSession<Session|null>(
   async()=> (await client.auth.getSession()).data.session,
   receive=>{
    const {data:{subscription}}=client.auth.onAuthStateChange((_event,value)=>receive(value));
    return ()=>subscription.unsubscribe();
   },
   next=>{
    const nextUserId=next?.user.id??null;
    if(shouldClearPrivateCache(prevUserId.current,nextUserId)){
     viewer.current={};
    }
    prevUserId.current=nextUserId;
    setSession(next);
   },
   ()=>setLoading(false)
  );
 },[]);
 useEffect(()=>{if(!supabase||Platform.OS==='web')return;const client=supabase;const refresh=(state:string)=>{if(state==='active')client.auth.startAutoRefresh();else client.auth.stopAutoRefresh()};refresh(AppState.currentState??'active');const sub=AppState.addEventListener('change',refresh);return()=>{sub.remove();client.auth.stopAutoRefresh()}},[]);
 // The browser result and Expo Router callback can both arrive for the same native authorization.
 // Deduplicate the one-time PKCE exchange, including cold starts with a saved verifier.
 const completeNativeSignIn=useCallback((code:string)=>{
  if(!supabase||Platform.OS==='web'||!code||code.length>2048)return Promise.reject(new Error('Invalid native sign-in callback.'));
  if(exchange.current?.code===code)return exchange.current.task;
  const client=supabase;const task=(async()=>{const {error}=await client.auth.exchangeCodeForSession(code);if(error)throw new Error('Could not finish Google sign-in. Please start sign-in again.')})();
  exchange.current={code,task};return task;
 },[]);
 async function signIn(){
  if(!supabase)throw new Error('Cloud configuration required');
  if(signInLock.current)return 'cancelled' as const;
  signInLock.current=true;setSigningIn(true);
  try{
   if(Platform.OS==='web'){
    const redirectTo=window.location.origin+'/auth-callback';
    const {data,error}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo,skipBrowserRedirect:true,queryParams:{prompt:'select_account'}}});
    if(error||!data.url)throw new Error('Google sign-in is unavailable. Check the Google provider configuration in Supabase.');
    window.location.assign(data.url);return 'redirecting' as const
   }
   const result=await signInWithNativeGoogle(googleWebClientId);
   if(result.status==='cancelled')return 'cancelled' as const;
   const {error}=await supabase.auth.signInWithIdToken({provider:'google',token:result.idToken});
   if(error)throw new Error('Could not complete Google sign-in with Supabase: '+error.message);
   return 'signed-in' as const;
  }finally{signInLock.current=false;setSigningIn(false)}
 }
 async function signOut(){if(!supabase)return;if(Platform.OS!=='web')await signOutNativeGoogle();const {error}=await supabase.auth.signOut();if(error)throw error;viewer.current={}}
 return <Context.Provider value={{configured:enabled,session,loading,signingIn,signIn,signOut,completeNativeSignIn,setViewerCredential:(id,value)=>{viewer.current[id]=value},viewerCredential:id=>viewer.current[id]}}>{children}</Context.Provider>
}
export function useCloud(){const c=useContext(Context);if(!c)throw new Error('CloudProvider missing');return c}
export type HandoverLogEntry={id:string;action:string;actorId:string;targetId?:string;reason:string;at:string;epoch:number;version:number};
export type TransferRequest={id:string;fromUserId:string;toUserId:string;reason:string;at:string;kind:'transfer'|'request'};
export type SharedSnapshot={matchId:string;config:MatchConfig;events:Event[];scorecard:ScoreState;version:number;scoringEpoch:number;access:{role:'active-scorer'|'representative'|'viewer';side:0|1|null;activeSide:0|1|null;canFallback:boolean;representativeAConnected:boolean;representativeBConnected:boolean;firstInningsConfirmed:boolean;canConfirmInnings:boolean;canUndo:boolean;correctionCount:number;confirmed:boolean;verified:boolean;isOwner?:boolean;canRequestAccess?:boolean;canEmergencyTakeover?:boolean;canLeave?:boolean;hasPendingRepInvite?:boolean;hasPendingViewerInvite?:boolean;pendingTransfer?:TransferRequest|null;handoverLog?:HandoverLogEntry[]}};
export type ViewerSnapshot={matchId:string;teams:{name:string}[];overs:number;ground:string;scorecard:ScoreState;version:number;verified:boolean};
export type Invitation={matchId:string;kind:'representative'|'viewer';pin:string;token:string;expiresAt:string;version:number;link:string};
export type CloudCommand={eventId:string;expectedVersion:number;scoringEpoch:number;command:Command};
export class ApiHttpError extends Error {
 constructor(public readonly status:number,message:string){
  super(message);
  this.name='ApiHttpError';
 }
 override toString(){
  return this.message;
 }
}
function formatApiError(json:unknown,status:number):string{
 if(json&&typeof json==='object'){
  const obj=json as Record<string,unknown>;
  const raw=
   typeof obj.error==='string'?obj.error
   :obj.error&&typeof obj.error==='object'&&typeof (obj.error as Record<string,unknown>).message==='string'
    ?String((obj.error as Record<string,unknown>).message)
   :typeof obj.message==='string'?obj.message
   :'';
  const clean=raw.trim();
  // Never expose internal route paths or other-service details to end users.
  if(clean&&!/route\s+(get|post|put|delete|patch)\s+\/|south\s*click|stack|unexpected/i.test(clean)){
   return userError(clean,status);
  }
 }
 return userError('',status);
}
export async function api<T>(path:string,options:{method?:'GET'|'POST'|'PUT'|'DELETE';body?:unknown;token?:string;viewerCredential?:string}={}):Promise<T>{
 if(!apiURL)throw new Error('Cloud API is not configured');
 const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),12000);
 try{const response=await fetch(apiURL+'/api/v1'+path,{method:options.method||'GET',headers:{'Content-Type':'application/json',...(options.token?{Authorization:'Bearer '+options.token}:{}),...(options.viewerCredential?{'X-Viewer-Credential':options.viewerCredential}:{})},...(options.body!==undefined?{body:JSON.stringify(options.body)}:{}),signal:controller.signal});const json=await response.json().catch(()=>null);if(!response.ok)throw new ApiHttpError(response.status,formatApiError(json,response.status));if(json===null)throw new Error('Invalid server response');return json as T}
 catch(error){
  if(error instanceof ApiHttpError)throw error;
  throw new Error(userError(controller.signal.aborted ? 'timeout' : error), {cause:error});
 }finally{clearTimeout(timeout)}
}
