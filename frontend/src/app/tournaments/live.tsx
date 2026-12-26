import {useOnPull,usePull} from '../../components/Refresh';
import {useCallback,useRef,useState} from 'react';
import {ActivityIndicator,FlatList,Text,View,Pressable} from 'react-native';
import {router,useFocusEffect} from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {LinearGradient} from 'expo-linear-gradient';
import {api,useCloud} from '../../lib/cloud';
import {formatLabel} from '../../../../shared/tournament/index';
import type {LiveListItem} from '../../../../shared/live-tournament/types';
import {Action,Back,Body,Card,Empty,ErrorBanner,Heading,Loading,Screen,s} from '../../components/ui';
import {useTheme} from '../../lib/theme';
export default function LiveTournamentList(){
 const {session,loading}=useCloud();if(loading)return <Loading/>;if(!session)return <Screen><Back title="Live tournaments"/><Card><Heading>Sign in to go live</Heading><Body>Publish a local tournament or join a fixture as its scorer using an invitation.</Body><Action label="Sign in from Profile" onPress={()=>router.push('/(tabs)/profile')}/></Card></Screen>;
 return <LiveList key={session.user.id} token={session.access_token}/>;
}
function LiveList({token}:{token:string}){
 const pull=usePull();
 const {palette}=useTheme();
 const [items,setItems]=useState<LiveListItem[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true),[more,setMore]=useState(false);const lock=useRef(false),generation=useRef(0);
 const load=useCallback(async(offset=0)=>{if(lock.current)return;const seq=generation.current;lock.current=true;setLoading(true);try{const next=await api<LiveListItem[]>('/live-tournaments?offset='+offset,{token});if(seq===generation.current){setItems(prev=>offset?[...prev,...next.filter(x=>!prev.some(p=>p.id===x.id))]:next);setMore(next.length===50);setError('')}}catch(e){if(seq===generation.current)setError(e instanceof Error?e.message:String(e))}finally{lock.current=false;if(seq===generation.current)setLoading(false)}},[token]);
 useOnPull(load);
 useFocusEffect(useCallback(()=>{generation.current++;lock.current=false;void load();return()=>{generation.current++}},[load]));
 return <Screen scroll={false}><Back title="Live tournaments"/><FlatList {...pull} data={items} keyExtractor={x=>x.id} contentContainerStyle={{gap:12,paddingBottom:24}} ListHeaderComponent={<View style={{gap:10}}><LinearGradient colors={['#2D2041','#7549B0','#AF78D2']} style={{padding:19,borderRadius:27,gap:9}}><Ionicons name="radio-outline" size={28} color="white"/><Text style={{fontSize:23,fontWeight:'800',color:'white'}}>Score together, live.</Text><Text style={{fontSize:13,color:'#F6E7FF'}}>Open your tournaments or enter a scorer invitation. Follow other events in Discover.</Text></LinearGradient><Action label="Join as fixture scorer" icon="key-outline" onPress={()=>router.push('/join-tournament')}/><Action label="Discover tournaments" secondary icon="compass-outline" onPress={()=>router.push('/tournaments/discover')}/>{!!error&&<ErrorBanner message={error} onRetry={()=>void load()}/>}</View>} ListEmptyComponent={loading?<View style={{paddingVertical:48,alignItems:'center',justifyContent:'center'}}><ActivityIndicator size="large" color={palette.accent}/></View>:<Empty title="No live tournaments" detail="Open a saved tournament and choose Go live, or accept a scorer invitation."/>} renderItem={({item})=><Pressable accessibilityRole="button" accessibilityLabel={'Open '+item.name} onPress={()=>router.push({pathname:item.role==='owner'?'/tournaments/manage':'/tournaments/online',params:{id:item.id}})}><Card><View style={s.row}><View style={{borderRadius:17,padding:11,backgroundColor:palette.accentSoft}}><Ionicons name="trophy-outline" size={24} color={palette.accent}/></View><View style={{flex:1,gap:4}}><Heading>{item.name}</Heading><Body muted>{formatLabel(item.format)} · {item.squadCount} squads</Body><Text style={{fontSize:12,fontWeight:'700',color:palette.accent}}>{item.role==='owner'?'Organizer':'Fixture scorer'} · {item.public?'Published':'Private'}</Text></View><Ionicons name="chevron-forward" color={palette.sub} size={21}/></View></Card></Pressable>} ListFooterComponent={more?<Action label={loading?'Loading…':'Load more'} secondary disabled={loading} onPress={()=>void load(items.length)}/>:undefined}/></Screen>
}
