import {useCallback, useState} from 'react';
import {Alert, AppState, Text, View} from 'react-native';
import {router, useFocusEffect} from 'expo-router';
import {formatTeamSummary, type NativeSpectatorSnapshot} from '../../../shared/cricket/spectator';
import {supabase} from '../lib/cloud';
import {useTheme} from '../lib/theme';
import {Action, Back, Body, Card, Chip, Empty, Heading, Screen} from './ui';
import {SpectatorBoard} from './SpectatorBoard';
import {useOnPull} from './Refresh';

export function MatchListing({id}:{id:string}) {
  const [listed,setListed]=useState<boolean|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  useFocusEffect(useCallback(()=>{
    let active=true;
    void supabase?.rpc('pm_listing',{mid:id}).then(({data,error})=>{
      if(active&&!error)setListed(data);
    });
    return ()=>{active=false};
  },[id]));
  if(listed===null)return null;
  async function change(){
    if(!supabase||busy)return;
    setBusy(true);
    try{
      const {data,error}=await supabase.rpc('pm_listing',{mid:id,enabled:!listed});
      if(error)throw error;
      setListed(data);
      setError(false);
    }catch{setError(true)}finally{setBusy(false)}
  }
  return <Card style={{gap:8}}>
    <Heading>{listed?'Listed while live':'Invite only'}</Heading>
    <Body muted>{listed?'Anyone signed in can watch during play. Removing the listing keeps invitations valid.':'Only people with access can watch. You can also list the score for signed-in viewers.'}</Body>
    {error&&<Body>Could not update visibility. Try again.</Body>}
    <Action secondary disabled={busy} label={listed?'Remove from Live':'List in Live matches'} onPress={()=>listed?void change():Alert.alert('List this match?','All signed-in viewers can see player names, ground and scoring details during play. They cannot score.',[{text:'Cancel'},{text:'List match',onPress:()=>void change()}])}/>
  </Card>;
}

type Snapshot=NativeSpectatorSnapshot;
export function SharedLive({mid,onBack}:{mid?:string;onBack:()=>void}){
  const [page,setPage]=useState(0);
  const [rows,setRows]=useState<Snapshot[]>([]);
  const [error,setError]=useState(false);
  const [time,setTime]=useState('');
  const [retry,setRetry]=useState(0);
  const refresh=useCallback(()=>setRetry(n=>n+1),[]);
  const {palette}=useTheme();
  useOnPull(refresh);
  useFocusEffect(useCallback(()=>{
    void retry;
    let active=true, pending=false;
    async function load(){
      if(pending||AppState.currentState==='background')return;
      pending=true;
      try{
        if(!supabase)throw Error();
        const {data,error}=await supabase.rpc('pm_shared_live',{mid:mid??null,skip_rows:page*20});
        if(error)throw error;
        if(active){
          setRows(data??[]);
          setError(false);
          setTime(new Date().toLocaleTimeString());
        }
      }catch{if(active){setError(true);setRows([])}}finally{pending=false}
    }
    void load();
    const timer=setInterval(()=>void load(),mid?8000:20000);
    return ()=>{active=false;clearInterval(timer)};
  },[mid,page,retry]));
  if(mid&&rows[0])return <SpectatorBoard snap={rows[0]} syncStatus="polling" lastUpdated={time} error="" onRetry={refresh}/>;
  return <Screen>
    <Back title={mid?'Match centre':'Live matches'}/>
    {!mid&&<View style={{flexDirection:'row',gap:8}}>
      <Chip label="Tournaments" selected={false} onPress={onBack}/>
      <Chip label="Shared" selected onPress={refresh}/>
    </View>}
    {error?<Action secondary label="Could not refresh · Retry" onPress={refresh}/>:!time?<Body muted>Checking live scores…</Body>:!rows.length?
      <Empty title={mid?'Match unavailable':'No live matches here'} detail={mid?'Play ended or the owner removed the listing.':'Only shared matches listed by their owners appear here during play.'}/>:
      rows.slice(0,20).map(m=><Card key={m.matchId} style={{gap:12}}>
        <Text style={{color:palette.green,fontWeight:'800'}}>● {m.scorecard.phase==='innings-break'?'INNINGS BREAK':'LIVE'} · {m.overs} overs</Text>
        {m.teams.map((team,i)=>{
          const side=formatTeamSummary(team.name,m.scorecard,i as 0|1);
          return <View key={i} style={{flexDirection:'row',alignItems:'center',gap:12}}>
            <Text style={{flex:1,color:palette.ink,fontSize:17,fontWeight:'700'}}>{team.name}</Text>
            <Text style={{color:palette.ink,fontSize:18,fontWeight:'800'}}>{side.score?side.score+' ('+side.overs+')':'Yet to bat'}</Text>
          </View>;
        })}
        {!!m.ground&&<Body muted>{m.ground}</Body>}
        <Action secondary label="Watch match" onPress={()=>router.push({pathname:'/live-match',params:{sharedId:m.matchId}})}/>
      </Card>)}
    {page>0&&<Action secondary label="Previous matches" onPress={()=>{setRows([]);setTime('');setPage(page-1)}}/>}
    {rows.length>20&&<Action label="More matches" onPress={()=>{setRows([]);setTime('');setPage(page+1)}}/>}
  </Screen>;
}
