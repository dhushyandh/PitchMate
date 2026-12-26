import { userError } from '../lib/user-error';
import {CricketMotion} from './CricketMotion';
import type {Highlight} from '../lib/cricket-events';
import {createContext,useCallback,useContext,useEffect,useMemo,useRef,useState,type ReactNode,type ComponentProps} from 'react';
import {AccessibilityInfo,Animated,Easing,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import {useTheme} from '../lib/theme';

type Tone='success'|'info'|'warning'|'error';
export type ToastAction={label:string;onPress:()=>void};
export type ToastMessage={highlight?:Highlight;title:string;detail?:string;tone?:Tone;icon?:ComponentProps<typeof Ionicons>['name'];duration?:number;action?:ToastAction};
type ToastEntry=ToastMessage&{id:number};
type ToastContextValue={notify:(message:ToastMessage)=>void;dismiss:()=>void};
const ToastContext=createContext<ToastContextValue|null>(null);

const palettes={
 success:{icon:'#5B19C4',symbol:'checkmark-circle-outline'},
 info:{icon:'#5B19C4',symbol:'information-circle-outline'},
 warning:{icon:'#B86A0C',symbol:'alert-circle-outline'},
 error:{icon:'#C22750',symbol:'alert-circle-outline'}
} as const;

export const nativeDriver=Platform.OS!=='web';

export function useReducedMotion(){
 const [reduced,setReduced]=useState(false);
 useEffect(()=>{
  let active=true;
  void AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(active)setReduced(v)}).catch(()=>{});
  const sub=AccessibilityInfo.addEventListener('reduceMotionChanged',setReduced);
  return()=>{active=false;sub?.remove()};
 },[]);
 return reduced;
}

function ToastBanner({entry,onDismiss}:{entry:ToastEntry;onDismiss:()=>void}){
 const [progress]=useState(()=>new Animated.Value(0));
 const reduced=useReducedMotion();
 const {palette,isDark}=useTheme();
 const tone=palettes[entry.tone??'info'];
 const iconColor=entry.tone==='error'?palette.pink:entry.tone==='warning'?(isDark?'#F0B25A':'#B86A0C'):palette.toastIcon;
 useEffect(()=>{
  if(reduced){progress.setValue(1);return}
  progress.setValue(0);
  const animation=Animated.timing(progress,{toValue:1,duration:200,easing:Easing.out(Easing.cubic),useNativeDriver:nativeDriver});
  animation.start();
  return()=>{animation.stop()};
 },[progress,reduced]);

 return (
  <Animated.View
   pointerEvents="box-none"
   style={[
    styles.toast,
    {
     backgroundColor:palette.toastBg,
     borderColor:palette.toastBorder,
     opacity:reduced?1:progress,
     transform:[{translateY:reduced?0:progress.interpolate({inputRange:[0,1],outputRange:[-12,0]})}]
    }
   ]}
  >
   {entry.highlight?<CricketMotion event={entry.highlight} reduced={reduced}/>:<Ionicons name={entry.icon??tone.symbol} size={26} color={iconColor}/>}
   <View pointerEvents="none" accessibilityLiveRegion="polite" style={{flex:1,gap:2}}>
    <Text style={[styles.toastTitle,{color:palette.toastTitle}]} numberOfLines={2}>{entry.title}</Text>
    {!!entry.detail&&<Text numberOfLines={2} style={[styles.toastDetail,{color:palette.toastDetail}]}>{entry.detail}</Text>}
   </View>
   {entry.action?(
    <Pressable
     accessibilityRole="button"
     accessibilityLabel={entry.action.label}
     hitSlop={8}
     onPress={()=>{const fn=entry.action!.onPress;onDismiss();fn()}}
     style={({pressed})=>[styles.actionBtn,pressed&&{opacity:0.65}]}
    >
     <Text style={[styles.actionText,{color:palette.toastIcon}]}>{entry.action.label}</Text>
    </Pressable>
   ):(
    <Pressable
     accessibilityRole="button"
     accessibilityLabel="Dismiss notification"
     hitSlop={8}
     onPress={onDismiss}
     style={styles.dismiss}
    >
     <Ionicons name="close" size={18} color={palette.toastDismiss}/>
    </Pressable>
   )}
  </Animated.View>
 );
}

export function FeedbackProvider({children}:{children:ReactNode}){
 const [entry,setEntry]=useState<ToastEntry|null>(null);
 const sequence=useRef(0),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const dismiss=useCallback(()=>{if(timer.current)clearTimeout(timer.current);timer.current=null;setEntry(null)},[]);
 const notify=useCallback((message:ToastMessage)=>{
  if(timer.current)clearTimeout(timer.current);
  const id=++sequence.current;
  const failure=message.tone==='error'||message.tone==='warning';
  setEntry({...message,id,
   title:failure?userError(message.title):message.title,
   detail:failure&&message.detail?userError(message.detail):message.detail,
  });
  timer.current=setTimeout(()=>{setEntry(current=>current?.id===id?null:current);timer.current=null},message.duration??(message.tone==='error'?4500:2600));
 },[]);
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current)},[]);
 const context=useMemo(()=>({notify,dismiss}),[notify,dismiss]);
 return (
  <ToastContext.Provider value={context}>
   {children}
   {entry&&(
    <View style={styles.overlay} pointerEvents="box-none">
     <SafeAreaView edges={['top','left','right']} pointerEvents="box-none" style={{paddingHorizontal:14,paddingTop:10}}>
      <ToastBanner key={entry.id} entry={entry} onDismiss={dismiss}/>
     </SafeAreaView>
    </View>
   )}
  </ToastContext.Provider>
 );
}

export function useFeedback(){const ctx=useContext(ToastContext);if(!ctx)throw new Error('FeedbackProvider missing');return ctx}

const styles=StyleSheet.create({
 overlay:{position:'absolute',top:0,left:0,right:0,zIndex:100,elevation:100},
 toast:{
  alignSelf:'center',
  width:'100%',
  maxWidth:470,
  flexDirection:'row',
  alignItems:'center',
  gap:13,
  paddingHorizontal:16,
  paddingVertical:14,
  borderRadius:16,
  borderWidth:1,
  borderColor:'#E3D8F0',
  backgroundColor:'#FFFFFF',
  shadowColor:'#2B1354',
  shadowOpacity:0.08,
  shadowRadius:12,
  shadowOffset:{width:0,height:4},
  elevation:4
 },
 toastTitle:{fontSize:15.5,fontWeight:'700',color:'#111111',letterSpacing:-0.2},
 toastDetail:{fontSize:12.5,lineHeight:17,color:'#6E627A'},
 actionBtn:{paddingHorizontal:6,paddingVertical:4},
 actionText:{fontSize:15,fontWeight:'700',color:'#5B19C4'},
 dismiss:{width:30,height:30,alignItems:'center',justifyContent:'center'}
});
