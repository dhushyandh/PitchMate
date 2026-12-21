import {useState,useRef} from 'react';
import {View} from 'react-native';
import {router} from 'expo-router';
import {validateConfig,type Team,type MatchConfig,type Side} from '../../../shared/scoring-engine/index';
import {api,useCloud,type SharedSnapshot} from '../lib/cloud';
import {useData,id} from '../lib/data';
import {Action,Back,Body,Card,Chip,Field,Heading,Screen,s} from '../components/ui';
import {useFeedback} from '../components/Feedback';
import {useClubTeams} from '../lib/cricket';
import {clubPrefix,type ClubTeam} from '../../../shared/cricket/types';

export default function CreateMatch(){
 const {notify}=useFeedback();const {data,commit}=useData();const {session}=useCloud();
 const [online,setOnline]=useState(!!session);
 const [scope,setScope]=useState<'full'|'bat-first'|'chase'>('full');
 const chaseOnly=scope==='chase',battingOnly=scope==='bat-first',ourInnings=scope!=='full';
 const [targetText,setTargetText]=useState('');
 const clubs=useClubTeams();
 const [opponent,setOpponent]=useState<ClubTeam|null>(null),[code,setCode]=useState(''),[finding,setFinding]=useState(false);
 const lookupLock=useRef(false);
 const [repSide,setRepSide]=useState<Side>(0);
 const [a,setA]=useState('');const [b,setB]=useState('');
 const [aID,setAID]=useState('');const [bID,setBID]=useState('');
 const [overs,setOvers]=useState('10');const [custom,setCustom]=useState(false);
 const [players,setPlayers]=useState('11');const [ground,setGround]=useState('');
 const [batting,setBatting]=useState<Side>(0);const [saving,setSaving]=useState(false);
 const available:Team[]=[...data.teams,...(online&&session?[...clubs.teams,...(opponent&&!clubs.teams.some(t=>t.id===opponent.id)?[opponent]:[])]:[])];

 function localMode(){setOnline(false);if(aID.startsWith(clubPrefix))setAID('');if(bID.startsWith(clubPrefix))setBID('')}
 function selectScope(next:typeof scope){setScope(next);if(next!=='full'){localMode();setBatting(0)}}
 async function findOpponent(){if(!session||lookupLock.current)return;if(!/^[A-Fa-f0-9]{12}$/.test(code.trim())){notify({title:'Enter a valid team code',tone:'warning'});return}lookupLock.current=true;setFinding(true);try{const t=await api<ClubTeam>('/cricket/teams/lookup',{method:'POST',token:session.access_token,body:{code:code.trim()}});setOpponent(t);pick(t,repSide===0?1:0);notify({title:'Registered opponent selected',detail:t.name,tone:'success'})}catch(e){notify({title:'Team not found',detail:e instanceof Error?e.message:String(e),tone:'error'})}finally{lookupLock.current=false;setFinding(false)}}
 function select(value:string,which:Side){if(which===0){setA(value);setAID('')}else{setB(value);setBID('')}}
 function pick(t:Team,which:Side){if(which===0){setA(t.name);setAID(t.id)}else{setB(t.name);setBID(t.id)}}
 async function save(){
  try{
   const opponentScore=Number(targetText.trim());
   const parsedTarget=chaseOnly?opponentScore+1:undefined;
   if(chaseOnly&&(!targetText.trim()||!Number.isInteger(opponentScore)||opponentScore<0||opponentScore>1999)){
    throw new Error('Enter the opponent’s completed score (e.g. 85).');
   }
   const cfg:MatchConfig={
    id:id(),
    teams:[available.find(t=>t.id===aID)||{id:id(),name:a.trim(),players:[]},available.find(t=>t.id===bID)||{id:id(),name:b.trim(),players:[]}],
    overs:Number(overs),
    playersPerSide:Number(players),
    ground:ground.trim(),
    battingFirst:ourInnings?0:batting,
    createdAt:new Date().toISOString(),
    ...(chaseOnly?{initialTarget:parsedTarget}:battingOnly?{battingOnly:true as const}:{})
   };
   validateConfig(cfg);
   setSaving(true);
   if(online&&session&&!ourInnings){
    const remote=await api<SharedSnapshot>('/matches',{method:'POST',token:session.access_token,body:{config:cfg,representativeSide:repSide}});
    await commit(d=>({...d,sharedMatches:[{id:remote.matchId,teams:[a.trim(),b.trim()],userId:session.user.id},...d.sharedMatches.filter(x=>x.id!==remote.matchId)]}));
    notify({title:'Match created',detail:'Invite the other representative when ready.',tone:'success'});
    router.replace({pathname:'/shared/[id]',params:{id:remote.matchId}});
   }else{
    await commit(d=>({...d,matches:[{config:cfg,events:[]},...d.matches]}));
    notify({title:'Match created',detail:chaseOnly?`Target ${parsedTarget} set — start your chase.`:'Choose the opening players.',tone:'success'});
    router.replace({pathname:'/match/[id]',params:{id:cfg.id}});
   }
  }catch(e){
   notify({title:'Check match details',detail:e instanceof Error?e.message:String(e),tone:'error'});
  }finally{setSaving(false)}
 }
 return (
  <Screen compact footer={<Action label="Create match" disabled={saving} onPress={()=>void save()}/>}>
   <Back title="Create match"/>
   <Card>
    <Heading>What are you scoring?</Heading>
    <View style={{gap:8}}>
     <Chip label="Both teams" selected={!ourInnings} onPress={()=>selectScope('full')}/>
     <Chip label="Our batting innings" selected={ourInnings} onPress={()=>selectScope('bat-first')}/>
    </View>
    {ourInnings&&<><Body muted>When are you batting?</Body><View style={s.row}>
     <Chip label="First" selected={battingOnly} onPress={()=>selectScope('bat-first')}/>
     <Chip label="Second" selected={chaseOnly} onPress={()=>selectScope('chase')}/>
    </View>{battingOnly&&<Body muted>Score your innings now. Enter the opposition’s final total when the match ends.</Body>}</>}
    {chaseOnly&&(
     <>
      <Body muted>Score only your batting innings. Pitchmate automatically tracks runs needed, balls left, required rate, and match result.</Body>
      <Field label="Opponent’s final score" value={targetText} onChangeText={setTargetText} keyboardType="number-pad" placeholder="e.g. 85"/>{targetText.trim()&&Number.isInteger(Number(targetText))&&Number(targetText)>=0&&Number(targetText)<2000&&<Heading>Target to win: {Number(targetText)+1}</Heading>}
     </>
    )}
   </Card>
   <Card>
    <Heading>Select teams</Heading>
    {session&&!ourInnings&&(
     <>
      <View style={s.row}>
       <Chip label="Local" selected={!online} onPress={localMode}/>
       <Chip label="Shared" selected={online} onPress={()=>setOnline(true)}/>
      </View>
      {online&&<Body muted>Registered team selections link player records to verified shared matches.</Body>}
     </>
    )}
    {([0,1] as const).map(which=>{
     const value=which===0?a:b;
     return (
      <View key={which} style={{gap:8}}>
       <Field label={ourInnings?(which===0?'Your team (batting)':'Opponent (bowling)'):(which===0?'Team A':'Team B')} value={value} onChangeText={v=>select(v,which)} placeholder="Search or enter team name"/>
       {!(which===0?aID:bID)&&available.filter(t=>t.name.toLowerCase().includes(value.toLowerCase())).slice(0,5).map(t=>(
        <Chip key={t.id} label={t.id.startsWith(clubPrefix)?t.name+' · Registered':t.name} selected={t.id===(which===0?aID:bID)} onPress={()=>pick(t,which)}/>
       ))}
       {(which===0?aID:bID)&&<Body muted>{available.find(t=>t.id===(which===0?aID:bID))?.players.length||0} saved players</Body>}
      </View>
     );
    })}
   </Card>
   {online&&session&&!ourInnings&&(
    <Card>
     <Heading>Find registered opponent</Heading>
     <Field label="Opponent's team code" value={code} maxLength={12} autoCapitalize="characters" onChangeText={v=>setCode(v.toUpperCase())} placeholder="Enter team code"/>
     <Action label="Find opponent" secondary disabled={finding} onPress={()=>void findOpponent()}/>
     {clubs.error&&<Body muted>{clubs.error}</Body>}
    </Card>
   )}
   <Card>
    <Heading>Match settings</Heading>
    <Body>Overs per innings</Body>
    <View style={[s.row,{flexWrap:'wrap'}]}>
     {['5','10','15','20'].map(o=><Chip key={o} label={o} selected={!custom&&overs===o} onPress={()=>{setOvers(o);setCustom(false)}}/>)}
     <Chip label="Custom" selected={custom} onPress={()=>setCustom(true)}/>
    </View>
    {custom&&<Field label="Overs" keyboardType="number-pad" value={overs} onChangeText={setOvers}/>}
    <Field label="Players per team" value={players} onChangeText={setPlayers} keyboardType="number-pad"/>
    <Field label="Ground (optional)" value={ground} onChangeText={setGround} placeholder="Enter ground"/>
   </Card>
   {!ourInnings&&(
    <Card>
     <Heading>Toss / batting first</Heading>
     <View style={{gap:8}}>
      {([0,1] as const).map(side=><Chip key={side} label={side===0?a||'Team A':b||'Team B'} selected={batting===side} onPress={()=>setBatting(side)}/>)}
     </View>
    </Card>
   )}
   {session&&online&&!ourInnings&&(
    <Card>
     <Heading>Scoring access</Heading>
     <Body>Which team do you represent?</Body>
     <Chip label={a||'Team A'} selected={repSide===0} onPress={()=>setRepSide(0)}/>
     <Chip label={b||'Team B'} selected={repSide===1} onPress={()=>setRepSide(1)}/>
    </Card>
   )}
  </Screen>
 );
}
