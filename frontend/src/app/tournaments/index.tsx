import {usePull} from '../../components/Refresh';
import {useMemo,useState} from 'react';
import {FlatList,Pressable,Text,View} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {router} from 'expo-router';
import {LinearGradient} from 'expo-linear-gradient';
import {formatLabel,tournamentView} from '../../../../shared/tournament/index';
import {useData} from '../../lib/data';
import {Action,Back,Badge,Body,Card,Chip,Empty,Heading,Loading,Screen,colors,s} from '../../components/ui';
import {useTheme} from '../../lib/theme';

export default function Tournaments(){
 const pull=usePull();
 const {palette,isDark}=useTheme();
 const {data,ready,error}=useData();const [filter,setFilter]=useState<'Active'|'Completed'|'Archived'>('Active');
 const items=useMemo(()=>data.tournaments.map(t=>({t,view:tournamentView(t,data.matches,false)})),[data.tournaments,data.matches]);
 const visible=items.filter(({t,view})=>filter==='Archived'?!!t.archived:!t.archived&&(filter==='Completed'?view.finished:!view.finished));
 if(error)return <Screen><Back title="Tournaments"/><Body>{error}</Body></Screen>;if(!ready)return <Loading/>;
 return <Screen scroll={false}><Back title="Tournaments"/><Action label="Discover · Watch or register" secondary onPress={()=>router.push('/tournaments/discover')}/>
  <FlatList {...pull} data={visible} keyExtractor={x=>x.t.id} contentContainerStyle={{gap:12,paddingBottom:30}} initialNumToRender={6} windowSize={5} showsVerticalScrollIndicator={false}
   ListHeaderComponent={<View style={{gap:14}}><LinearGradient colors={['#281D3C','#7549B0','#AF78D2']} style={{borderRadius:29,padding:20,gap:12}}><View style={{flexDirection:'row',alignItems:'center',gap:14}}><View style={{width:54,height:54,borderRadius:20,backgroundColor:'#FFFFFF26',alignItems:'center',justifyContent:'center'}}><Ionicons name="trophy-outline" size={30} color="white"/></View><View style={{flex:1,gap:4}}><Text style={{color:'white',fontSize:23,fontWeight:'800'}}>Your tournaments</Text><Text style={{color:'#F4E8FF',fontSize:13}}>Fixtures, scorecards and standings together.</Text></View></View><Pressable accessibilityRole="button" accessibilityLabel="Create tournament" onPress={()=>router.push('/tournaments/create')} style={{backgroundColor:'#FFF',padding:13,borderRadius:17,flexDirection:'row',justifyContent:'center',gap:7,alignItems:'center'}}><Ionicons name="add-circle-outline" size={21} color={colors.accent}/><Text style={{fontWeight:'800',color:colors.accent}}>Create tournament</Text></Pressable></LinearGradient><Action label="Live tournaments" icon="radio-outline" secondary onPress={()=>router.push('/tournaments/live')}/><View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>{(['Active','Completed','Archived'] as const).map(f=><Chip key={f} label={f} selected={filter===f} onPress={()=>setFilter(f)}/>)}</View></View>}
   ListEmptyComponent={<Empty title={filter==='Active'?'No active tournaments':filter==='Archived'?'No archived tournaments':'No completed tournaments'} detail={filter==='Active'?'Create an event to organize fixtures and track your teams.':'Events will appear here when they are '+(filter==='Archived'?'archived.':'completed.')}/>}
   renderItem={({item:{t,view}})=><Pressable accessibilityRole="button" accessibilityLabel={'Open '+t.name} onPress={()=>router.push({pathname:'/tournaments/[id]',params:{id:t.id}})}><Card style={{gap:12}}><View style={s.between}><View style={{flex:1,gap:5}}><Heading>{t.name}</Heading><Body muted>{formatLabel(t.format)} · {t.teams.length} squads · {t.overs} overs</Body></View><View style={{paddingHorizontal:9,paddingVertical:5,borderRadius:12,backgroundColor:view.finished?(isDark?'#173B2A':'#D8EBE0'):palette.accentSoft}}><Text style={{fontSize:11,fontWeight:'800',color:view.finished?palette.green:palette.accent}}>{t.archived?'Archived':view.finished?'Completed':'Active'}</Text></View></View><View style={{flexDirection:'row',gap:7,alignItems:'center'}}>{t.teams.slice(0,5).map(team=><Badge key={team.id} team={team} size={34}/>)}{t.teams.length>5&&<Body muted>+{t.teams.length-5}</Body>}<View style={{flex:1}}/><Ionicons name="chevron-forward" color={palette.sub} size={20}/></View><View style={{height:6,backgroundColor:palette.chipBg,borderRadius:8,overflow:'hidden'}}><View style={{height:6,width:((view.completed/Math.max(1,view.total))*100)+'%' as `${number}%`,backgroundColor:palette.accent,borderRadius:8}}/></View><View style={s.between}><Body muted>{view.completed}/{view.total} matches resolved</Body>{view.champion&&<Text style={{fontSize:12,fontWeight:'800',color:palette.green}}>{view.champion.name}</Text>}</View></Card></Pressable>}/>
 </Screen>
}
