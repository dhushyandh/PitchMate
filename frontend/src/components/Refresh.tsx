import {useCallback,useEffect,useRef,useState} from 'react';
import {Animated,Platform,RefreshControl,View} from 'react-native';
import {useFocusEffect} from 'expo-router';
import {useData} from '../lib/data';
import {useFeedback,useReducedMotion} from './Feedback';
import {useTheme} from '../lib/theme';

type Listener=()=>Promise<unknown>|void;
const active=new Set<Listener>();
export function useOnPull(fn:Listener){
 useFocusEffect(useCallback(()=>{active.add(fn);return()=>{active.delete(fn)}},[fn]));
}
export function usePull(enabled=true){
 const {reload}=useData(),{notify}=useFeedback();
 const [busy,setBusy]=useState(false),lock=useRef(false);
 const refresh=useCallback(async()=>{
  if(lock.current)return;
  lock.current=true;setBusy(true);
  try{await Promise.all([reload(),...[...active].map(fn=>fn()),new Promise(resolve=>setTimeout(resolve,350))])}
  catch{notify({title:'Refresh failed',detail:'Your saved scores are still available.',tone:'warning'})}
  finally{lock.current=false;setBusy(false)}
 },[notify,reload]);
 useFocusEffect(useCallback(()=>{
  if(!enabled||Platform.OS!=='web'||typeof document==='undefined')return;
  let start:Touch|null=null;
  function begin(event:TouchEvent){
   start=null;
   if(event.touches.length!==1)return;
   let el=event.target as HTMLElement|null;
   while(el){
    if(el.scrollTop>0||el.tagName==='INPUT'||el.tagName==='TEXTAREA')return;
    if(/auto|scroll/.test(getComputedStyle(el).overflowY))break;
    el=el.parentElement;
   }
   if(el)start=event.touches[0];
  }
  function move(event:TouchEvent){
   const touch=event.touches[0];
   if(!start||!touch||event.touches.length!==1)return;
   const distance=touch.clientY-start.clientY;
   if(distance< -8||Math.abs(touch.clientX-start.clientX)>42){start=null;return}
   if(distance>78){start=null;void refresh()}
  }
  document.addEventListener('touchstart',begin,{passive:true,capture:true});
  document.addEventListener('touchmove',move,{passive:true,capture:true});
  return()=>{document.removeEventListener('touchstart',begin,true);document.removeEventListener('touchmove',move,true)};
 },[enabled,refresh]));
 return {refreshControl:<RefreshControl refreshing={busy} onRefresh={()=>void refresh()} tintColor="#7642B9" colors={['#7642B9']}/>};
}
export function Skeleton(){
 const {palette,isDark}=useTheme();
 const [opacity]=useState(()=>new Animated.Value(.65)),reduced=useReducedMotion();
 useEffect(()=>{
  if(reduced)return;
  const loop=Animated.loop(Animated.sequence([.35,.95].map(toValue=>Animated.timing(opacity,{toValue,duration:650,useNativeDriver:Platform.OS!=='web',isInteraction:false}))));
  loop.start();return()=>loop.stop();
 },[opacity,reduced]);
 const bar=isDark?'#35254C':'#DCC9EE';
 return <Animated.View accessible accessibilityLabel="Loading" style={{opacity,padding:18,borderRadius:24,gap:14,backgroundColor:palette.card,borderWidth:1,borderColor:palette.cardBorder}}>
 <View style={{flexDirection:'row',alignItems:'center',gap:12}}><View style={{backgroundColor:bar,width:48,height:48,borderRadius:24}}/><View style={{flex:1,gap:9}}>{[65,38].map(n=><View key={n} style={{backgroundColor:bar,height:12,borderRadius:9,width:n===65?'65%':'38%'}}/>)}</View></View>
 <View style={{backgroundColor:palette.chipBg,height:60,borderRadius:16}}/></Animated.View>
}
