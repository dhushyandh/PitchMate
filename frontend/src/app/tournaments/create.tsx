import {useMemo,useRef,useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import {router,useLocalSearchParams} from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {formatLabel,generateFixtures,validateTournament,type Format,type Tournament} from '../../../../shared/tournament/index';
import type {Team} from '../../../../shared/scoring-engine/index';
import {useData,id as newId} from '../../lib/data';
import {api,useCloud} from '../../lib/cloud';
import {useClubTeams} from '../../lib/cricket';
import {clubPrefix} from '../../../../shared/cricket/types';
import {Action,Back,Badge,Body,Card,Chip,ErrorBanner,Field,Heading,Loading,Screen,s} from '../../components/ui';
import {useFeedback} from '../../components/Feedback';
import {useTheme} from '../../lib/theme';

export default function CreateTournament(){
 const {id}=useLocalSearchParams<{id?:string}>(),{data,ready}=useData();
 if(!ready)return <Loading/>;
 const old=data.tournaments.find(t=>t.id===id);
 if(id&&!old)return <Screen><Back title="Tournament"/><Body>Tournament not found.</Body></Screen>;
 return <TournamentForm key={old?.id??'new'} old={old}/>;
}
function TournamentForm({old}:{old?:Tournament}){
 const {data,commit}=useData();const {session}=useCloud();const clubs=useClubTeams();const {notify}=useFeedback(),{palette}=useTheme(),lock=useRef(false);
 const [pickFrom,setPickFrom]=useState<Team>(),[squad,setSquad]=useState<string[]>([]);
 const [roster,setRoster]=useState('');
 const [open,setOpen]=useState(false);
 const [name,setName]=useState(old?.name??''),[format,setFormat]=useState<Format>(old?.format??'league'),[overs,setOvers]=useState(String(old?.overs??6)),[players,setPlayers]=useState(String(old?.playersPerSide??11)),[ground,setGround]=useState(old?.ground??'');
 const [selected,setSelected]=useState<Team[]>(old?.teams??[]),[search,setSearch]=useState(''),[quick,setQuick]=useState(''),[busy,setBusy]=useState(false);
 const locked=!!old&&(!!old.history?.length||Object.keys(old.edits).length>0||data.matches.some(m=>m.config.id.startsWith('tour-'+old.id+'-')));
 const allTeams=useMemo(()=>{
  const seenIds=new Set<string>();
  const seenNames=new Set<string>();
  const out:Team[]=[];
  for(const t of [...data.teams,...clubs.teams]){
   const key=t.name.trim().toLowerCase();
   if(seenIds.has(t.id)||seenNames.has(key))continue;
   seenIds.add(t.id);seenNames.add(key);
   const clean:Team={roles:t.roles,id:t.id,name:t.name,players:[...t.players]};
   if('captain' in t&&t.captain)clean.captain=t.captain;
   if('keeper' in t&&t.keeper)clean.keeper=t.keeper;
   out.push(clean);
  }
  return out;
 },[data.teams,clubs.teams]);
 const visible=useMemo(()=>allTeams.filter(t=>!selected.some(x=>x.id===t.id)&&t.name.toLowerCase().includes(search.trim().toLowerCase())),[allTeams,search,selected]);
 const count=selected.length,minimum=['league-playoffs','league-semis'].includes(format)?4:2,fixtureCount=format==='knockout'?Math.max(0,count-1):count*(count-1)/2+(format==='league-semis'?3:format==='league-playoffs'?4:format==='league-final'&&count>=2?1:0);
 function add(team:Team){
  if((!old||old.rules)&&team.players.length<11)return notify({title:'Add at least 11 members in Teams first',tone:'warning'});
  if((!old||old.rules)&&team.players.length>15){setPickFrom(team);setSquad([]);return}
  if(selected.length>=16){notify({title:'Up to 16 squads per tournament',tone:'warning'});return}if(selected.some(t=>t.name.trim().toLowerCase()===team.name.trim().toLowerCase()||t.id===team.id)){notify({title:'Choose a different squad',tone:'warning'});return}setSelected(x=>[...x,team])}
 function quickAdd(){
  const clean=quick.trim();if(!clean)return;
  const saved=allTeams.find(t=>t.name.trim().toLowerCase()===clean.toLowerCase());
  if(saved)add(saved);else{
   const players=roster.split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean);
   if(players.length<11||players.length>15||new Set(players.map(x=>x.toLowerCase())).size!==players.length)return notify({title:'Enter 11–15 different player names',tone:'warning'});
   add({id:newId(),name:clean,players});
  }
  setRoster('');setQuick('');
 }
 async function save(){
  if(lock.current)return;lock.current=true;setBusy(true);
  const id=old?.id??newId();
  try{
   if(open){
    if(!session)throw new Error('Sign in to open registration.');
    const result=await api<{id:string}>('/live-tournaments/open',{token:session.access_token,method:'POST',body:{name:name.trim(),format,ground:ground.trim(),overs:Number(overs)}});
    router.replace({pathname:'/tournaments/online',params:{id:result.id}});
    return;
   }
   await commit(d=>{
    const current=d.tournaments.find(t=>t.id===id);
    const nowLocked=!!current&&(!!current.history?.length||Object.keys(current.edits).length>0||d.matches.some(m=>m.config.id.startsWith('tour-'+id+'-')));
    if(nowLocked&&!locked)throw new Error('A fixture was updated. Reopen tournament settings.');
    const chosen=locked&&current?current.teams:selected;
    const next:Tournament=nowLocked&&current?{...current,name:name.trim(),ground:ground.trim()}:{rules:old?old.rules:'eleven',id,name:name.trim(),format,overs:Number(overs),playersPerSide:old&&!old.rules?Number(players):11,ground:ground.trim(),teams:chosen,createdAt:current?.createdAt??new Date().toISOString(),edits:current?.edits??{},...(current?.archived?{archived:true as const}:{})};
    validateTournament(next);
    const added=chosen.filter(t=>!t.id.startsWith(clubPrefix)&&!d.teams.some(x=>x.id===t.id));return {...d,teams:added.length?[...added,...d.teams]:d.teams,tournaments:current?d.tournaments.map(t=>t.id===id?next:t):[next,...d.tournaments]};
   });
   notify({title:old?'Tournament updated':'Tournament created',detail:old?'Changes saved.':'Fixtures are ready to schedule.',tone:'success'});
   if(old)router.back();else router.replace({pathname:'/tournaments/[id]',params:{id}});
  }catch(e){notify({title:'Check tournament details',detail:e instanceof Error?e.message:String(e),tone:'error'})}finally{lock.current=false;setBusy(false)}
 }
 return <Screen compact footer={<Action label={open?'Publish & open registration':old?'Save changes':'Create tournament'} icon="trophy-outline" disabled={busy||(!open&&!old&&count<minimum)} onPress={()=>void save()}/>}>
  <Back title={old?'Tournament settings':'Create tournament'}/>
  {!old&&<Card><Heading>Team entry</Heading><View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
   <Chip label="Pick squads" selected={!open} onPress={()=>setOpen(false)}/>
   <Chip label="Open registration" selected={open} onPress={()=>setOpen(true)}/>
  </View><Body muted>{open?'Public event · Registered owners apply from Discover. Approve squads before generating fixtures.':'Local event · Select 11–15 players per team. The first 11 start.'}</Body>
  {open&&!session&&<Action secondary label="Sign in from Profile" onPress={()=>router.push('/(tabs)/profile')}/>}</Card>}
  <Card><Heading>Tournament details</Heading><Field label="Name" value={name} placeholder="e.g. Sunday Cricket League" maxLength={70} onChangeText={setName}/><Field label="Default venue (optional)" value={ground} placeholder="Cricket ground" maxLength={150} onChangeText={setGround}/></Card>
  {locked?<Card><Heading>Fixtures already generated</Heading><Body muted>Format, squads and match rules are locked because a fixture has been edited or a scorecard exists. You can rename the tournament or change its default venue.</Body></Card>:<>
   <Card><Heading>Format</Heading>{(['league','league-final','league-playoffs','league-semis','knockout'] as const).map(f=><Pressable key={f} accessibilityRole="button" accessibilityLabel={formatLabel(f)} accessibilityState={{selected:f===format}} onPress={()=>setFormat(f)} style={{flexDirection:'row',alignItems:'center',gap:10,padding:12,borderRadius:16,backgroundColor:f===format?palette.accentSoft:palette.chipBg,borderWidth:1,borderColor:f===format?palette.accent:palette.cardBorder}}><Ionicons name={f==='knockout'?'git-network-outline':f==='league-playoffs'?'podium-outline':f==='league-final'?'trophy-outline':'list-outline'} size={22} color={palette.accent}/><View style={{flex:1,gap:2}}><Text style={{fontWeight:'800',color:palette.ink}}>{formatLabel(f)}</Text><Text style={{fontSize:12,color:palette.sub}}>{f==='knockout'?'Winners advance; extra seeds receive byes.':f==='league-semis'?'Top four play 1 vs 4 and 2 vs 3. Winners play the final.':f==='league-playoffs'?'4–16 squads. Play everyone once. Top four advance, top two get a second chance.':f==='league-final'?'Everyone plays once; top two play the final.':'Every squad plays every other squad once.'}</Text></View><Ionicons name={f===format?'radio-button-on':'radio-button-off'} size={20} color={palette.accent}/></Pressable>)}</Card>
   {!open&&<Card><View style={s.between}><Heading>Squads</Heading><Text style={{fontSize:12,fontWeight:'800',color:palette.accent}}>{count}/16 selected</Text></View>
    {selected.map((team,n)=><View key={team.id} style={s.row}><Badge team={team} size={39}/><View style={{flex:1,gap:2}}><Text style={[s.label,{color:palette.ink}]}>{team.name}</Text><Body muted>{team.players.length} players{format==='knockout'?' · Seed '+(n+1):''}</Body></View><Pressable accessibilityRole="button" accessibilityLabel={'Remove '+team.name} onPress={()=>setSelected(v=>v.filter(t=>t.id!==team.id))}><Ionicons name="close-circle-outline" size={24} color={palette.pink}/></Pressable></View>)}
    {pickFrom&&<Card><Heading>{pickFrom.name} · {squad.length}/15</Heading><Body muted>Choose 11 starters, then up to 4 reserves.</Body>
     <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{pickFrom.players.map(p=><Chip key={p} label={p} selected={squad.includes(p)} onPress={()=>setSquad(xs=>xs.includes(p)?xs.filter(x=>x!==p):xs.length<15?[...xs,p]:xs)}/>)}</View>
     <Action label="Confirm squad" disabled={squad.length<11} onPress={()=>{add({...pickFrom,players:squad});setPickFrom(undefined)}}/>
     <Action label="Cancel" secondary onPress={()=>setPickFrom(undefined)}/>
    </Card>}
    <Field label="Find saved squad"  value={search} onChangeText={setSearch} placeholder="Search teams"/>
    {clubs.loading&&<Body muted>Loading registered teams…</Body>}
    {!!clubs.error&&<ErrorBanner title="Couldn't load registered teams" message={clubs.error}/>}
    {!session&&<Body muted>Sign in from Profile to also pick from your registered teams.</Body>}
    {visible.slice(0,12).map(team=><Pressable key={team.id} accessibilityRole="button" accessibilityLabel={'Add '+team.name} onPress={()=>add(team)} style={{...s.row,padding:8,borderRadius:14,backgroundColor:palette.chipBg,borderWidth:1,borderColor:palette.cardBorder}}><Badge team={team} size={35}/><View style={{flex:1}}><Text style={[s.label,{color:palette.ink}]}>{team.name}</Text><Body muted>{team.players.length} players{team.id.startsWith(clubPrefix)?' · Registered':''}</Body></View><Ionicons name="add-circle-outline" size={24} color={palette.accent}/></Pressable>)}
    {visible.length>12&&<Body muted>Search to find more saved squads.</Body>}
    <Field label="Create a new squad" value={quick} onChangeText={setQuick} maxLength={70} placeholder="New team name" /><Field label="Squad · 11–15 names separated by commas" value={roster} onChangeText={setRoster} placeholder="First 11 start, then reserves"/><Action label="Add new squad" icon="add" secondary disabled={!quick.trim()||count>=16} onPress={quickAdd}/><Body muted>{format==='knockout'?'Selection order sets seeding. Highest seeds receive available first-round byes.':'Choose squads with 11–15 members. The starting XI can change each game.'}</Body>
   </Card>}
   <Card><Heading>Match rules</Heading><Body>Overs per innings</Body><View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>{['5','10','15','20'].map(n=><Chip key={n} label={n} selected={overs===n} onPress={()=>setOvers(n)}/>)}</View><Field label="Overs (custom)" value={overs} keyboardType="number-pad" onChangeText={setOvers}/>{!old||old.rules?<Body muted>11 players per side · First 11 start, up to 4 reserves.</Body>:<Field label="Players per side" value={players} keyboardType="number-pad" onChangeText={setPlayers}/>}<Body muted>Tournament matches record both innings for accurate results and net run rate.</Body></Card>
   {open?<Card><Body>Approve {minimum}–16 teams. Each team submits 11 starters and up to four reserves.</Body></Card>:<Card style={{backgroundColor:palette.accentSoft,borderColor:palette.accent,gap:6}}><Heading>{count>=minimum?fixtureCount+' playable fixtures':'Choose at least '+minimum+' squads'}</Heading><Body muted>{count>=minimum?formatLabel(format)+' · '+count+' squads':'Add squads to generate the schedule.'}</Body>{format==='knockout'&&count>=2&&generateFixtures({id:'preview',name:'Preview',format,teams:selected,overs:6,playersPerSide:11,ground:'',edits:{},createdAt:''}).length>fixtureCount&&<Body muted>First-round byes are advanced automatically.</Body>}</Card>}
  </>}
 </Screen>
}
