import {createContext,useCallback,useContext,useEffect,useMemo,useRef,useState,type ReactNode,type ComponentProps} from 'react';
import {AccessibilityInfo,Animated,Easing,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';

type Tone='success'|'info'|'warning'|'error';
export type ToastMessage={title:string;detail?:string;tone?:Tone;icon?:ComponentProps<typeof Ionicons>['name'];duration?:number};
type ToastEntry=ToastMessage&{id:number};
type ToastContextValue={notify:(message:ToastMessage)=>void;dismiss:()=>void};
const ToastContext=createContext<ToastContextValue|null>(null);
const palettes={
 success:{tint:'#E0F4E9',icon:'#16834A',line:'#30A46C',symbol:'checkmark-circle-outline'},
 info:{tint:'#EDE1FC',icon:'#7642B9',line:'#A276CF',symbol:'information-circle-outline'},
 warning:{tint:'#FFF0D5',icon:'#9B631D',line:'#DAA547',symbol:'alert-circle-outline'},
 error:{tint:'#FBE3EA',icon:'#B73457',line:'#CF5478',symbol:'alert-circle-outline'}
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
 const [progress]=useState(()=>new Animated.Value(0)),[life]=useState(()=>new Animated.Value(1));
 const reduced=useReducedMotion();
 const tone=palettes[entry.tone??'info'];
 useEffect(()=>{
  // Replacing the toast resets its lifetime; no backlog during rapid scoring.
  if(reduced){progress.setValue(1);return}
  progress.setValue(0);life.setValue(1);
  const animation=Animated.timing(progress,{toValue:1,duration:230,easing:Easing.out(Easing.cubic),useNativeDriver:nativeDriver});
  const countdown=Animated.timing(life,{toValue:0,duration:entry.duration??(entry.tone==='error'?4500:2500),easing:Easing.linear,useNativeDriver:nativeDriver});
  animation.start();countdown.start();return()=>{animation.stop();countdown.stop()};
 },[progress,life,reduced,entry.duration,entry.tone]);
 return <Animated.View pointerEvents="box-none" style={[styles.toast,{opacity:reduced?1:progress,transform:[{translateY:reduced?0:progress.interpolate({inputRange:[0,1],outputRange:[-14,0]})}]}]}>
   <View pointerEvents="none" style={[styles.toastIcon,{backgroundColor:tone.tint}]}><Ionicons name={entry.icon??tone.symbol} size={24} color={tone.icon}/></View>
   <View pointerEvents="none" accessibilityLiveRegion="polite" style={{flex:1,gap:3}}>
    <Text style={styles.toastTitle}>{entry.title}</Text>
    {!!entry.detail&&<Text numberOfLines={3} style={styles.toastDetail}>{entry.detail}</Text>}
   </View>
   <Pressable accessibilityRole="button" accessibilityLabel="Dismiss notification" hitSlop={7} onPress={onDismiss} style={styles.dismiss}><Ionicons name="close" size={19} color='#E4D9EF'/></Pressable>
   {!reduced&&<View pointerEvents="none" style={styles.progressTrack}><Animated.View style={{height:2,backgroundColor:tone.line,transformOrigin:'left',transform:[{scaleX:life}]}}/></View>}
 </Animated.View>
}
export function FeedbackProvider({children}:{children:ReactNode}){
 const [entry,setEntry]=useState<ToastEntry|null>(null);
 const sequence=useRef(0),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const dismiss=useCallback(()=>{if(timer.current)clearTimeout(timer.current);timer.current=null;setEntry(null)},[]);
 const notify=useCallback((message:ToastMessage)=>{
  if(timer.current)clearTimeout(timer.current);
  const id=++sequence.current;
  setEntry({...message,id});
  timer.current=setTimeout(()=>{setEntry(current=>current?.id===id?null:current);timer.current=null},message.duration??(message.tone==='error'?4500:2500));
 },[]);
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current)},[]);
 const context=useMemo(()=>({notify,dismiss}),[notify,dismiss]);
 return <ToastContext.Provider value={context}>
   {children}
   {entry&&<View style={styles.overlay} pointerEvents="box-none">
    <SafeAreaView edges={['top','left','right']} pointerEvents="box-none" style={{paddingHorizontal:14,paddingTop:10}}>
      <ToastBanner key={entry.id} entry={entry} onDismiss={dismiss}/>
    </SafeAreaView>
   </View>}
 </ToastContext.Provider>
}
export function useFeedback(){const ctx=useContext(ToastContext);if(!ctx)throw new Error('FeedbackProvider missing');return ctx}
const styles=StyleSheet.create({
 overlay:{position:'absolute',top:0,left:0,right:0,zIndex:100,elevation:100},
 toast:{position:'relative',alignSelf:'center',width:'100%',maxWidth:470,flexDirection:'row',alignItems:'center',gap:11,paddingHorizontal:12,paddingVertical:10,borderRadius:20,borderWidth:1,borderColor:'#6B557E',backgroundColor:'#30233F',shadowColor:'#291644',shadowOpacity:.24,shadowRadius:15,shadowOffset:{width:0,height:7},elevation:12,overflow:'hidden'},
 toastIcon:{width:38,height:38,borderRadius:13,alignItems:'center',justifyContent:'center'},
 toastTitle:{fontSize:14,fontWeight:'800',color:'#FFFFFF'},
 toastDetail:{fontSize:11.5,lineHeight:16,color:'#E6D9ED'},
 progressTrack:{position:'absolute',bottom:0,left:0,right:0,height:2,backgroundColor:'#FFFFFF21'},
 dismiss:{width:32,height:36,alignItems:'center',justifyContent:'center'},
});
