import {IllustratedEmpty} from './CricketArt';
import {Skeleton,useOnPull} from './Refresh';
import {useCallback,useRef,useState} from 'react';
import {ActivityIndicator,Pressable,Text,View} from 'react-native';
import {router,useFocusEffect} from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {useData} from '../lib/data';
import {api,useCloud} from '../lib/cloud';
import {oversText} from '../../../shared/scoring-engine/index';
import type {MatchFilter,SharedMatchPage,SharedMatchSummary} from '../../../shared/cricket/shared-match';
import {useTheme} from '../lib/theme';
import {Action,Badge,Body,Card,ErrorBanner,Heading,s} from './ui';

export function SharedList({filter='All',compact=false}:{filter?:MatchFilter;compact?:boolean}){
 const {session}=useCloud();
 return session?<AccountMatches key={session.user.id+':'+filter} userId={session.user.id} token={session.access_token} filter={filter} compact={compact}/>:null;
}
function AccountMatches({userId,token,filter,compact}:{userId:string;token:string;filter:MatchFilter;compact:boolean}){
 const {data}=useData(),[rows,setRows]=useState<SharedMatchSummary[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(false),[more,setMore]=useState(false),[offset,setOffset]=useState(0);
 const sequence=useRef(0),lock=useRef(false);
 const refresh=useCallback(async()=>{
  const seq=++sequence.current;lock.current=true;setLoading(true);setError(false);
  try{
   const page=await api<SharedMatchPage>('/matches?filter='+filter+'&offset=0',{token});
   if(seq===sequence.current){setRows(page.matches);setMore(page.hasMore);setOffset(page.matches.length);}
  }catch{if(seq===sequence.current)setError(true)}
  finally{if(seq===sequence.current){lock.current=false;setLoading(false)}}
 },[token,filter]);
 useOnPull(refresh);
 useFocusEffect(useCallback(()=>{void refresh();return()=>{sequence.current++;lock.current=false}},[refresh]));
 async function loadMore(){
  if(lock.current)return;
  lock.current=true;const seq=++sequence.current;setLoading(true);
  try{
   const page=await api<SharedMatchPage>('/matches?filter='+filter+'&offset='+offset,{token});
   if(seq===sequence.current){setRows(prev=>[...new Map([...prev,...page.matches].map(m=>[m.id,m])).values()]);setMore(page.hasMore);setOffset(offset+page.matches.length);setError(false)}
  }catch{if(seq===sequence.current)setError(true)}
  finally{if(seq===sequence.current){lock.current=false;setLoading(false)}}
 }
 const fallback=error&&!rows.length&&filter==='All'?data.sharedMatches.filter(m=>m.userId===userId):[];
 const open=(id:string)=>router.push({pathname:'/shared/[id]',params:{id}});
 const {palette}=useTheme();
 return <View style={{gap:10}}>
 <View style={s.between}><View style={[s.row,{gap:7,flex:1}]}><Ionicons name="cloud-outline" size={19} color={palette.accent}/><Heading>Shared matches</Heading></View><Pressable accessibilityRole="button" accessibilityLabel="Refresh shared matches" disabled={loading} onPress={()=>void refresh()} style={{width:36,height:36,borderRadius:18,alignItems:'center',justifyContent:'center',backgroundColor:palette.chipBg,opacity:loading ? 0.7 : 1}}>{loading?<ActivityIndicator size="small" color={palette.accent}/>:<Ionicons name="refresh" size={18} color={palette.accent}/>}</Pressable></View>
 {error?<ErrorBanner title="Could not sync" message={rows.length?'Showing last loaded scores. Please check your connection and try again.':'Please check your connection and try again.'} onRetry={()=>void refresh()} retryLabel="Retry"/>:loading&&!rows.length?<Skeleton/>:!rows.length&&compact&&filter==='All'?(
   <IllustratedEmpty kind="shirts" title="No shared matches yet"
     detail="Join a match with its ID and PIN or scan a QR code."
     action={{label:'Join a match',onPress:()=>router.push('/join')}}/>
 ):!rows.length?<Body muted>No {filter==='All'?'shared':filter.toLowerCase()+' shared'} matches yet.</Body>:null}
 {(compact?rows.slice(0,3):rows).map(m=><Pressable key={m.id} accessibilityRole="button" accessibilityLabel={m.teams.map(t=>t.name).join(' vs ')} onPress={()=>open(m.id)}><Card style={{gap:12,padding:14}}>
 <View style={s.between}><View style={{flexDirection:'row',alignItems:'center',gap:6}}><View style={{width:7,height:7,borderRadius:4,backgroundColor:m.phase==='scoring'?palette.green:palette.accent}}/><Text style={{fontSize:12,fontWeight:'700',color:m.phase==='scoring'?palette.green:palette.sub}}>{m.phase==='completed'?'Completed':m.phase==='innings-break'?'Innings break':m.phase==='setup'?'Ready':'Live'}</Text></View><Text style={{fontSize:12,color:palette.sub}}>{m.overs} overs</Text></View>
 <View style={{flexDirection:'row',gap:10}}>{m.teams.map((t,side)=>{const score=m.scores[side];return <View key={side} style={{flex:1,alignItems:'center',gap:4}}><Badge team={{id:String(side),name:t.name,players:[]}} size={42}/><Text style={[s.label,{fontSize:13,color:palette.ink}]} numberOfLines={1}>{t.name}</Text><Text style={{fontSize:26,fontWeight:'800',color:palette.ink}}>{score?score.runs+'/'+score.wickets:'—'}</Text><Text style={{fontSize:11,color:palette.sub}}>{score?oversText(score.balls)+' overs':'Yet to bat'}</Text></View>})}</View>
 <View style={{height:1,backgroundColor:palette.divider}}/><View style={s.between}><View style={{flex:1,gap:3}}><Text style={{fontSize:13,fontWeight:'700',color:palette.ink}}>{m.result??(m.role==='active-scorer'?'You are the scorer':'Open shared scorecard')}</Text><Text style={{fontSize:11,color:palette.sub}}>{m.phase==='completed'?(m.verified?'Verified by both teams':'Awaiting verification'):m.ground||'Shared match'}</Text></View><Ionicons name="chevron-forward" size={19} color={palette.accent}/></View>
 </Card></Pressable>)}
 {fallback.map(m=><Pressable key={m.id} accessibilityRole="button" onPress={()=>open(m.id)}><Card><Heading>{m.teams.join(' vs ')}</Heading><Body muted>Saved match reference · score unavailable</Body></Card></Pressable>)}
 {compact&&(rows.length>3||more)?<Action label="View all shared matches" secondary onPress={()=>router.push({pathname:'/(tabs)/matches',params:{source:'shared'}})}/>:!compact&&more?<Action label="Load more matches" secondary disabled={loading} onPress={()=>void loadMore()}/>:null}
 </View>
}
