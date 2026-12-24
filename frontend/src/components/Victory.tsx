import {CricketArt} from './CricketArt';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Animated,Easing,Modal,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {LinearGradient} from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import {useFocusEffect} from 'expo-router';
import {oversText,winnerSide,recordedTotal,type MatchConfig,type ScoreState} from '../../../shared/scoring-engine/index';
import {Action,Badge,colors,s} from './ui';
import {nativeDriver,useFeedback,useReducedMotion} from './Feedback';
import {useData} from '../lib/data';

export function useVictory(matchId:string,phase:ScoreState['phase'],auto=true){
 const previous=useRef({matchId,phase}),[open,setOpen]=useState(false);
 const {dismiss}=useFeedback();
 const {data}=useData();
 const automatic=auto&&data.preferences.autoCelebrations;
 const focused=useRef(false);
 useFocusEffect(useCallback(()=>{focused.current=true;return()=>{focused.current=false;setOpen(false)}},[]));
 useEffect(()=>{
  const before=previous.current;previous.current={matchId,phase};
  // Only a transition from an already-open live match triggers the automatic celebration.
  if(before.matchId===matchId&&before.phase!=='completed'&&phase==='completed'&&automatic&&focused.current){
   const t=setTimeout(()=>{if(focused.current){dismiss();setOpen(true)}},0);
   return()=>clearTimeout(t);
  }
  if(phase!=='completed'||before.matchId!==matchId){const t=setTimeout(()=>setOpen(false),0);return()=>clearTimeout(t)}
 },[matchId,phase,automatic,dismiss]);
 return {visible:open&&phase==='completed',open:useCallback(()=>{dismiss();setOpen(true)},[dismiss]),close:useCallback(()=>setOpen(false),[])};
}
export function resultText(result:string){
 return result.replace(/(\d+) wicket\(s\)/g,(_,n)=>n+(n==='1'?' wicket':' wickets')).replace(/(\d+) run\(s\)/g,(_,n)=>n+(n==='1'?' run':' runs'));
}
const colours=['#F5C85F','#E3B0F5','#9672E1','#F391B7','#9BE1CC','#FFFFFF'];
const pieces=Array.from({length:42},(_,n)=>({
 x:((n*73+11)%101)/100,y:((n*41)%77)/100,w:5+n%6,h:8+n%9,
 rotation:((n*79)%260)-130,color:colours[n%colours.length],round:n%4===0
}));
function Confetti({progress,width,height}:{progress:Animated.Value;width:number;height:number}){
 return <View pointerEvents="none" style={StyleSheet.absoluteFill}>{pieces.map((p,n)=><Animated.View key={n} style={{position:'absolute',left:Math.min(width-9,p.x*width),top:-20,width:p.w,height:p.h,borderRadius:p.round?8:2,backgroundColor:p.color,opacity:progress.interpolate({inputRange:[0,.1,.72,1],outputRange:[0,.85,.85,0]}),transform:[{translateY:progress.interpolate({inputRange:[0,1],outputRange:[-160*p.y,height*(.45+p.y)]})},{translateX:progress.interpolate({inputRange:[0,1],outputRange:[0,(n%2===0?1:-1)*(22+n%30)]})},{rotate:progress.interpolate({inputRange:[0,1],outputRange:[p.rotation+'deg',(p.rotation+230)+'deg']})}]}}/>)}</View>
}
export function VictoryDialog({config,state,visible,onClose,onShare}:{config:MatchConfig;state:ScoreState;visible:boolean;onClose:()=>void;onShare?:()=>void}){
 const side=winnerSide(state,config);
 const winner=side===null?null:config.teams[side];
 const hasWinner=!!winner;
 const reduced=useReducedMotion(),{width,height}=useWindowDimensions();
 const [entrance]=useState(()=>new Animated.Value(0)),[confetti]=useState(()=>new Animated.Value(0));
 useEffect(()=>{
  if(!visible)return;
  entrance.setValue(reduced?1:0);confetti.setValue(0);
  if(reduced)return;
  const lift=Animated.spring(entrance,{toValue:1,damping:13,stiffness:170,mass:.85,useNativeDriver:nativeDriver});
  const fall=Animated.timing(confetti,{toValue:1,duration:2600,easing:Easing.out(Easing.quad),useNativeDriver:nativeDriver});
  lift.start();if(hasWinner)fall.start();
  return()=>{lift.stop();fall.stop()};
 },[visible,reduced,entrance,confetti,hasWinner,winner?.id]);
 if(!visible||state.phase!=='completed'||!state.innings.length)return null;
 const result=resultText(state.result??'Match complete');
 const margin=winner&&result.startsWith(winner.name+' won by ')?'Won by '+result.slice(winner.name.length+8):result;
 return <Modal visible transparent animationType={reduced?'none':'fade'} onRequestClose={onClose} accessibilityViewIsModal>
  <View style={{flex:1,backgroundColor:'#281B3DD9'}}>
   <LinearGradient colors={['#443060','#6E4872','#382149']} style={StyleSheet.absoluteFill}/>
   <SafeAreaView style={{flex:1}} edges={['top','bottom','left','right']}>
    <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{flexGrow:1,justifyContent:'center',alignItems:'center',padding:22,paddingVertical:32}}>
     <Animated.View style={[styles.panel,{opacity:reduced?1:entrance,transform:[{scale:reduced?1:entrance.interpolate({inputRange:[0,1],outputRange:[.89,1]})}]}]}>
      <LinearGradient colors={['#FFFBFF','#F0E3FC','#F9E8F4']} start={{x:0,y:0}} end={{x:1,y:1}} style={styles.panelInner}>
       <Pressable accessibilityRole="button" accessibilityLabel="Close celebration" onPress={onClose} style={styles.close}><Ionicons name="close" color={colors.sub} size={23}/></Pressable>
       <View style={{alignItems:'center',gap:10,paddingTop:12}}>
        {winner?<Animated.View style={{transform:[{translateY:reduced?0:entrance.interpolate({inputRange:[0,1],outputRange:[36,0]})}]}}><CricketArt kind="award" size={105}/></Animated.View>:<View style={styles.ring}>
         <LinearGradient colors={['#F5E2FF','#D8B9F7','#B28AE3']} style={styles.medal}>
          <Ionicons name={'ribbon-outline'} size={59} color={winner?'#8C5618':'#7642B9'}/>
         </LinearGradient>
         <View style={[styles.spark,{top:14,right:-14}]}><Ionicons name="sparkles" size={22} color="#B88435"/></View>
         <View style={[styles.spark,{left:-17,bottom:15}]}><Ionicons name="star" size={15} color="#AE7AD5"/></View>
        </View>}
        <Text style={styles.eyebrow}>{winner?'VICTORY':'MATCH COMPLETE'}</Text>
        <Text accessibilityRole="header" style={styles.headline}>{winner?winner.name:'It’s a tie!'}</Text>
        {winner&&<Text style={styles.result}>{margin}</Text>}
       </View>
       <View style={styles.scores}>
        {config.teams.map((team,side)=>{
         const i=state.innings.find(x=>x.batting===side);const total=recordedTotal(state,config,side as 0|1);const won=winner?.id===team.id;
         return <View key={team.id} style={{flex:1,alignItems:'center',gap:6}}>
          <View style={{position:'relative'}}><Badge team={team} size={53}/>{won&&<View style={styles.winnerBadge}><Ionicons name="trophy" size={12} color="#8C5618"/></View>}</View>
          <Text numberOfLines={2} style={{fontSize:12,fontWeight:'700',textAlign:'center',color:colors.sub}}>{team.name}</Text>
          <Text style={{fontSize:25,fontWeight:'800',letterSpacing:-1,color:won?colors.accent:colors.ink}}>{i?`${i.runs}/${i.wickets}`:total??'—'}</Text>
          <Text style={{fontSize:12,color:colors.sub}}>{i?oversText(i.balls)+' overs':'Total only'}</Text>
         </View>
        })}
       </View>
       <View style={{gap:9}}>
        <Action label="View scorecard" icon="arrow-forward" onPress={onClose}/>
        {onShare&&<Action label="Share result" icon="share-social-outline" secondary onPress={()=>{onClose();onShare()}}/>}
       </View>
      </LinearGradient>
     </Animated.View>
    </ScrollView>
   </SafeAreaView>
   {!reduced&&winner&&<Confetti progress={confetti} width={width} height={height}/>}
  </View>
 </Modal>
}
const styles=StyleSheet.create({
 panel:{width:'100%',maxWidth:415,borderRadius:34,backgroundColor:'#F9EDFA',shadowColor:'#1F0D38',shadowOpacity:.34,shadowRadius:28,shadowOffset:{width:0,height:14},elevation:18},
 panelInner:{borderWidth:1.5,borderColor:'#FFF',borderRadius:34,padding:20,gap:22,overflow:'hidden'},
 close:{position:'absolute',right:12,top:12,width:38,height:38,borderRadius:19,backgroundColor:'#FFFFFFB8',alignItems:'center',justifyContent:'center',zIndex:2},
 ring:{width:124,height:124,borderRadius:62,backgroundColor:'#FFFFFF90',borderColor:'#FFFFFF',borderWidth:1.5,alignItems:'center',justifyContent:'center'},
 medal:{width:101,height:101,borderRadius:51,borderColor:'#FFF3C3',borderWidth:2,alignItems:'center',justifyContent:'center',shadowColor:'#AE7229',shadowOpacity:.24,shadowRadius:14,shadowOffset:{width:0,height:7},elevation:4},
 spark:{position:'absolute'},
 eyebrow:{fontSize:11,letterSpacing:2.8,fontWeight:'800',color:'#98702C'},
 headline:{fontSize:33,fontWeight:'800',letterSpacing:-1.3,color:colors.ink,textAlign:'center'},
 result:{fontSize:15,color:colors.sub,fontWeight:'600',lineHeight:21,textAlign:'center'},
 scores:{...s.row,backgroundColor:'#FFFFFFA6',borderRadius:23,padding:13,borderWidth:1,borderColor:'#FFF',gap:12},
 winnerBadge:{position:'absolute',right:-5,bottom:0,backgroundColor:'#FDE7A9',borderWidth:1,borderColor:'#FFF',borderRadius:10,width:20,height:20,alignItems:'center',justifyContent:'center'},
});
