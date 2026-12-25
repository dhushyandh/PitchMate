import {MatchToss} from '../components/MatchToss';
import {useState} from 'react';
import {View} from 'react-native';
import {router} from 'expo-router';
import {validateConfig,type Team,type MatchConfig,type Side} from '../../../shared/scoring-engine/index';
import {api,useCloud,type Invitation,type SharedSnapshot} from '../lib/cloud';
import {useData,id} from '../lib/data';
import {Action,Back,Body,Card,Chip,Field,Heading,Screen,s} from '../components/ui';
import {useFeedback} from '../components/Feedback';
import {useClubTeams} from '../lib/cricket';
import {clubPrefix} from '../../../shared/cricket/types';

function makeShortMatchId(){
 const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
 let out='';
 for(let i=0;i<6;i++)out+=chars[Math.floor(Math.random()*chars.length)];
 return out;
}

export default function CreateMatch(){
 const {notify}=useFeedback();const {data,commit}=useData();const {session}=useCloud();
 const [online,setOnline]=useState(false);
 const [scope,setScope]=useState<'full'|'bat-first'|'chase'>('full');
 const chaseOnly=scope==='chase',battingOnly=scope==='bat-first',ourInnings=scope!=='full';
 const [targetText,setTargetText]=useState('');
 const clubs=useClubTeams();
 const [sharedId,setSharedId]=useState(()=>makeShortMatchId());
 const [repSide,setRepSide]=useState<Side>(0);
 const [a,setA]=useState('');const [b,setB]=useState('');
 const [aID,setAID]=useState('');const [bID,setBID]=useState('');
 const [overs,setOvers]=useState('10');const [custom,setCustom]=useState(false);
 const [batting,setBatting]=useState<Side>(0);const [saving,setSaving]=useState(false);
 const available:Team[]=[...data.teams,...(online&&session?clubs.teams:[])];

 function localMode(){setOnline(false);if(aID.startsWith(clubPrefix))setAID('');if(bID.startsWith(clubPrefix))setBID('')}
 function selectScope(next:typeof scope){setScope(next);if(next!=='full'){localMode();setBatting(0)}}
 function select(value:string,which:Side){if(which===0){setA(value);setAID('')}else{setB(value);setBID('')}}
 function pick(t:Team,which:Side){if(which===0){setA(t.name);setAID(t.id)}else{setB(t.name);setBID(t.id)}}

 function toTeam(found:Team|undefined,fallbackName:string):Team{
  if(!found)return {id:id(),name:fallbackName,players:[]};
  const clean:Team={roles:found.roles,id:found.id,name:found.name,players:[...found.players]};
  if(found.captain)clean.captain=found.captain;
  if(found.keeper)clean.keeper=found.keeper;
  return clean;
 }

 const teamALabel=a.trim()||'Team A';
 const teamBLabel=b.trim()||'Team B';

 async function save(){
  try{
   const parsedTarget=chaseOnly?Number(targetText.trim()):undefined;
   if(chaseOnly&&(!targetText.trim()||!Number.isInteger(parsedTarget)||parsedTarget!<1||parsedTarget!>2000)){
    throw new Error('Enter a valid target score (e.g. 86).');
   }
   const isShared=online&&!!session&&!ourInnings;
   const cleanSharedId=sharedId.trim().toUpperCase();
   if(isShared&&!/^[A-Z0-9_-]{4,24}$/.test(cleanSharedId)){
    throw new Error('Enter a valid Match ID (4-24 letters or numbers).');
   }
   const cfg:MatchConfig={
    id:isShared?cleanSharedId:id(),
    teams:[toTeam(available.find(t=>t.id===aID),a.trim()),toTeam(available.find(t=>t.id===bID),b.trim())],
    overs:Number(overs),
    playersPerSide:11,
    ground:'',
    battingFirst:ourInnings?0:batting,
    createdAt:new Date().toISOString(),
    ...(chaseOnly?{initialTarget:parsedTarget}:battingOnly?{battingOnly:true as const}:{})
   };
   validateConfig(cfg);
   setSaving(true);
   if(online&&session&&!ourInnings){
    const remote=await api<SharedSnapshot>('/matches',{method:'POST',token:session.access_token,body:{config:cfg,representativeSide:repSide}});
    await commit(d=>({...d,sharedMatches:[{id:remote.matchId,teams:[a.trim(),b.trim()],userId:session.user.id},...d.sharedMatches.filter(x=>x.id!==remote.matchId)]}));
    let inv:Invitation|null=null;
    try{
     inv=await api<Invitation>('/matches/'+encodeURIComponent(remote.matchId)+'/invitations',{method:'POST',token:session.access_token,body:{kind:'representative',expectedVersion:remote.version}});
    }catch{
     // Match is created; organizer can still generate the PIN from the match share sheet.
    }
    notify({title:'Shared match created',detail:inv?'Match ID & invite PIN are ready to share.':'Open Share access to create a PIN.',tone:'success'});
    router.replace({
     pathname:'/shared/[id]',
     params:inv
      ?{id:remote.matchId,invitePin:inv.pin,inviteToken:inv.token,inviteExpiresAt:inv.expiresAt,inviteKind:inv.kind}
      :{id:remote.matchId},
    });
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
    <View style={[s.row,{flexWrap:'wrap',gap:8}]}>
     <Chip label="Both teams" selected={scope==='full'} onPress={()=>selectScope('full')}/>
     <Chip label="1st innings" selected={battingOnly} onPress={()=>selectScope('bat-first')}/>
     <Chip label="2nd innings" selected={chaseOnly} onPress={()=>selectScope('chase')}/>
    </View>
    {battingOnly&&<Body muted>Score your innings now. Enter the opposition’s final total when the match ends.</Body>}
    {chaseOnly&&(
     <>
      <Body muted>Score only your batting innings. Pitchmate automatically tracks runs needed, balls left, required rate, and match result.</Body>
      <Field label="Target score" value={targetText} onChangeText={setTargetText} keyboardType="number-pad" placeholder="e.g. 86"/>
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
       <Field
        label={ourInnings?(which===0?'Your team (batting)':'Opponent (bowling)'):(which===0?'Team A':'Team B')}
        value={value}
        onChangeText={v=>select(v,which)}
        onClear={()=>select('',which)}
        placeholder="Search or enter team name"
       />
       {!(which===0?aID:bID)&&available.filter(t=>t.name.toLowerCase().includes(value.toLowerCase())).slice(0,5).map(t=>(
        <Chip key={t.id} label={t.id.startsWith(clubPrefix)?t.name+' · Registered':t.name} selected={t.id===(which===0?aID:bID)} onPress={()=>pick(t,which)}/>
       ))}
       {!!(which===0?aID:bID)&&<Body muted>{available.find(t=>t.id===(which===0?aID:bID))?.players.length||0} saved players</Body>}
      </View>
     );
    })}
   </Card>
   {online&&session&&!ourInnings&&(
    <Card style={{gap:10}}>
     <Heading>Match ID & invite PIN</Heading>
     <Body muted>Share this Match ID with your opponent or viewers. An 8-digit invitation PIN and QR code are created automatically when you create the match.</Body>
     <Field label="Match ID" value={sharedId} maxLength={24} autoCapitalize="characters" onChangeText={v=>setSharedId(v.toUpperCase())} onClear={()=>setSharedId('')} placeholder="e.g. 7K4M9P"/>
     <Action label="Generate new Match ID" secondary icon="refresh-outline" onPress={()=>setSharedId(makeShortMatchId())}/>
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
   </Card>
   {!ourInnings&&(
    <Card>
     <MatchToss key={JSON.stringify([teamALabel,teamBLabel])}/>
     <Heading>Batting first</Heading>
     <View style={{gap:8}}>
      <Chip label={teamALabel} selected={batting===0} onPress={()=>setBatting(0)}/>
      <Chip label={teamBLabel} selected={batting===1} onPress={()=>setBatting(1)}/>
     </View>
    </Card>
   )}
   {session&&online&&!ourInnings&&(
    <Card>
     <Heading>Scoring access</Heading>
     <Body>Which team do you represent?</Body>
     <Chip label={teamALabel} selected={repSide===0} onPress={()=>setRepSide(0)}/>
     <Chip label={teamBLabel} selected={repSide===1} onPress={()=>setRepSide(1)}/>
    </Card>
   )}
  </Screen>
 );
}
