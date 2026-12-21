import {useOnPull} from '../components/Refresh';
import {useCallback,useRef,useState} from 'react';
import {AppState} from 'react-native';
import {useFocusEffect} from 'expo-router';
import {api,ApiHttpError,apiURL} from './cloud';
export const livePath=(id:string)=>'/live-tournaments/'+encodeURIComponent(id);
export const fixturePath=(id:string,fixture:string)=>livePath(id)+'/fixtures/'+encodeURIComponent(fixture);
export const spectatorLink=(id:string)=>apiURL+'/tournament/'+encodeURIComponent(id);
// Only focused foreground screens poll. A mutation invalidates any in-flight read.
export function useLiveResource<T>(path:string,token:string,interval=8000,equal?:(a:T,b:T)=>boolean){
 const [value,setValue]=useState<T|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 const generation=useRef(0),reading=useRef<number|null>(null),active=useRef(false),current=useRef<T|null>(null);
 const apply=useCallback((next:T)=>{generation.current++;current.current=next;setValue(next);setError('');setLoading(false)},[]);
 const refresh=useCallback(async()=>{
  if(!active.current||reading.current!==null)return;const seq=++generation.current;reading.current=seq;
  try{const next=await api<T>(path,{token});if(active.current&&seq===generation.current){if(!current.current||!equal?.(current.current,next)){current.current=next;setValue(next)}setError('');setLoading(false)}}
  catch(e){if(active.current&&seq===generation.current){if(e instanceof ApiHttpError&&[401,403,404].includes(e.status)){setValue(null);current.current=null}setError(e instanceof Error?e.message:String(e));setLoading(false)}}
  finally{if(reading.current===seq)reading.current=null}
 },[path,token,equal]);
 useOnPull(refresh);
 useFocusEffect(useCallback(()=>{active.current=true;void refresh();const timer=setInterval(()=>{if(AppState.currentState==='active'||!AppState.currentState)void refresh()},interval);const listener=AppState.addEventListener('change',s=>{if(s==='active')void refresh()});return()=>{active.current=false;generation.current++;reading.current=null;listener.remove();clearInterval(timer)}},[refresh,interval]));
 return {value,error,loading,refresh,apply,current};
}
