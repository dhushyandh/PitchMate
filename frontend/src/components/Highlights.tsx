import {useState,type ReactNode} from 'react';
import {Modal,Pressable,Text,View} from 'react-native';
import {LinearGradient} from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import {router} from 'expo-router';
import {oversText,recordedTotal,type Match,type ScoreState,type Side} from '../../../shared/scoring-engine/index';
import {useData} from '../lib/data';
import {useTheme} from '../lib/theme';
import {lastActivity} from '../lib/recent';
import {useFeedback} from './Feedback';
import {Action,Badge,Card,s} from './ui';

export function Panel({children}:{children:ReactNode}){
 return <LinearGradient colors={['#251736','#49246C','#663798']} start={{x:0,y:0}} end={{x:1,y:1}} style={{borderRadius:26,overflow:'hidden',padding:18,gap:16}}>
 <View pointerEvents="none" style={{position:'absolute',right:-68,top:-98,transform:[{rotate:'-25deg'}]}}>
 {[0,1,2,3,4].map(n=><View key={n} style={{position:'absolute',right:0,top:n*13,width:180+n*26,height:205,borderWidth:1,borderColor:'#E0BEFF2D',borderRadius:110}}/>)}
 </View>{children}</LinearGradient>
}
export function Kicker({children}:{children:ReactNode}){return <Text style={{fontSize:11,fontWeight:'700',letterSpacing:1.5,color:'#E1C4FF'}}>{children}</Text>}
export function WhiteStats({items}:{items:[string,number|string][]}){
 return <View style={{flexDirection:'row',paddingTop:12,borderTopColor:'#FFFFFF34',borderTopWidth:1}}>{items.map(([key,v])=><View key={key} style={{flex:1,gap:3}}><Text adjustsFontSizeToFit numberOfLines={1} style={{fontSize:23,fontWeight:'800',letterSpacing:-.6,color:'#FFF'}}>{v}</Text><Text style={{fontSize:12,color:'#EBDAFF'}}>{key}</Text></View>)}</View>
}
export function RecentRow({match,state}:{match:Match;state:ScoreState}){
 const {commit}=useData();
 const {notify}=useFeedback();
 const {palette,isDark}=useTheme();
 const [confirmDelete,setConfirmDelete]=useState(false);
 const [deleting,setDeleting]=useState(false);
 const live=state.phase==='scoring';
 const title=`${match.config.teams[0].name} vs ${match.config.teams[1].name}`;

 async function deleteMatch(){
  if(deleting)return;
  setDeleting(true);
  const removed=match;
  try{
   await commit(d=>({...d,matches:d.matches.filter(m=>m.config.id!==removed.config.id)}));
   setConfirmDelete(false);
   notify({
    title:'Match deleted',
    tone:'success',
    duration:4000,
    action:{
     label:'Undo',
     onPress:()=>{
      void commit(d=>d.matches.some(m=>m.config.id===removed.config.id)?d:{...d,matches:[removed,...d.matches]});
     }
    }
   });
  }catch(e){
   notify({title:'Could not delete match',detail:e instanceof Error?e.message:String(e),tone:'error'});
  }finally{
   setDeleting(false);
  }
 }

 return (
  <>
   <Pressable
    accessibilityRole="button"
    accessibilityHint="Long press to delete match"
    delayLongPress={450}
    onPress={()=>router.push({pathname:'/match/[id]',params:{id:match.config.id}})}
    onLongPress={()=>setConfirmDelete(true)}
    style={({pressed})=>[s.card,{backgroundColor:palette.card,borderColor:palette.cardBorder,gap:10,opacity:pressed?.7:1}]}
   >
    <View style={s.between}>
     <Text style={{fontSize:12,fontWeight:'700',color:live?palette.green:palette.accent}}>
      {live?'●  Live':state.phase==='completed'?'Completed':state.phase==='setup'?'Upcoming':'Innings break'}
     </Text>
     <Text style={{color:palette.sub,fontSize:12}}>
      {new Date(lastActivity(match)).toLocaleDateString('en-IN',{day:'numeric',month:'short'})} · {match.config.overs} {match.config.overs===1?'over':'overs'}
     </Text>
    </View>
    {match.config.teams.map((t,n)=>{
     const i=state.innings.find(x=>x.batting===n);
     return (
      <View style={[s.row,{gap:9}]} key={t.id}>
       <Badge team={t} size={40}/>
       <Text numberOfLines={1} style={[s.label,{color:palette.ink,flex:1}]}>{t.name}</Text>
       {i&&<Text style={{fontSize:12,color:palette.sub}}>{oversText(i.balls)} ov</Text>}
       <Text style={{fontWeight:'800',color:palette.ink,fontSize:20}}>
        {i?i.runs+'/'+i.wickets:recordedTotal(state,match.config,n as Side)??'—'}
       </Text>
      </View>
     );
    })}
    <View style={[s.between,{borderTopWidth:1,borderColor:palette.divider,paddingTop:10}]}>
     <Text style={{flex:1,color:palette.accent,fontSize:13,fontWeight:'700'}}>
      {state.result?.replace(/(^| )1 (run|wicket)\(s\)/,'$11 $2').replace('(s)','s')||(live?'Resume scoring':state.phase==='setup'?'Start match':'Continue match')}
     </Text>
     <Ionicons name="arrow-forward" color={palette.accent} size={18}/>
    </View>
   </Pressable>

   <Modal visible={confirmDelete} transparent animationType="fade" onRequestClose={()=>setConfirmDelete(false)} accessibilityViewIsModal>
    <View style={{flex:1,justifyContent:'center',alignItems:'center',padding:24,backgroundColor:isDark?'#090412CC':'#241532A6'}}>
     <Card style={{width:'100%',maxWidth:360,padding:22,gap:14,backgroundColor:isDark?'#1F152D':'#FCF5FF',borderRadius:28}}>
      <View style={{alignSelf:'center',width:54,height:54,borderRadius:19,backgroundColor:isDark?'#3F1B2C':'#FBE3EA',alignItems:'center',justifyContent:'center'}}>
       <Ionicons name="trash-outline" size={26} color={palette.pink}/>
      </View>
      <Text style={{fontSize:21,fontWeight:'800',textAlign:'center',color:palette.ink}}>Delete match?</Text>
      <Text style={{fontSize:14,lineHeight:20,textAlign:'center',color:palette.sub}}>
       Are you sure you want to delete {title} from this device?
      </Text>
      <View style={{flexDirection:'row',gap:9}}>
       <View style={{flex:1}}><Action label="Cancel" secondary disabled={deleting} onPress={()=>setConfirmDelete(false)}/></View>
       <View style={{flex:1}}><Action label={deleting?'Deleting…':'Delete'} disabled={deleting} onPress={()=>void deleteMatch()}/></View>
      </View>
     </Card>
    </View>
   </Modal>
  </>
 );
}
