import {useMemo,useRef,useState} from 'react';
import {Image,Pressable,Text,View} from 'react-native';
import {router,useLocalSearchParams} from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {LinearGradient} from 'expo-linear-gradient';
import {formatLabel,generateFixtures,validateTournament,type Format,type Tournament} from '../../../../shared/tournament/index';
import {FORMAT_SPECS,MATCH_PRESETS} from '../../../../shared/tournament/formats';
import {getFormatLimit,largeLeagueWarning} from '../../../../shared/tournament/limits';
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
 const [step,setStep]=useState(0);
 const [manual,setManual]=useState(false);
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
 const limit=getFormatLimit(format);
 const count=selected.length,minimum=limit.minTeams,maxTeams=limit.maxTeams;
 const fixtureCount=useMemo(()=>FORMAT_SPECS.find(x=>x.id===format)?.estimateMatches(count)??0,[format,count]);
 const leagueWarn=largeLeagueWarning(format,count);
 function add(team:Team){
  if((!old||old.rules)&&team.players.length<11)return notify({title:'Add at least 11 members in Teams first',tone:'warning'});

  if(selected.length>=maxTeams){notify({title:`Up to ${maxTeams} squads for ${formatLabel(format)}`,tone:'warning'});return}if(selected.some(t=>t.name.trim().toLowerCase()===team.name.trim().toLowerCase()||t.id===team.id)){notify({title:'Choose a different squad',tone:'warning'});return}if((!old||old.rules)&&team.players.length>15){setPickFrom(team);setSquad([]);return}
  setSelected(x=>[...x,team]);return true}
 function quickAdd(){
  const clean=quick.trim();if(!clean)return;
  const saved=allTeams.find(t=>t.name.trim().toLowerCase()===clean.toLowerCase());
  if(saved){if(!add(saved))return}else{
   const players=roster.split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean);
   if(players.length<11||players.length>15||new Set(players.map(x=>x.toLowerCase())).size!==players.length)return notify({title:'Enter 11–15 different player names',tone:'warning'});
   if(!add({id:newId(),name:clean,players}))return;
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
 const steps=locked?['Details']:['Details','Rules',open?'Review':'Squads'];
 const last=step===steps.length-1;
 const validOvers=/^\d+$/.test(overs)&&Number(overs)>=1&&Number(overs)<=100;
 const canContinue=step===0?!!name.trim():step===1?validOvers:open?!!session:count>=minimum&&!pickFrom;
 const submit=open?'Open registration':old?'Save changes':'Create tournament';
 const formats=FORMAT_SPECS.filter(f=>f.supportedInCurrentEngine).map(f=>[f.id,f.icon,f.description] as const);
 return <Screen key={step} compact footer={<View style={{gap:6}}>
  {step===2&&!open&&<Text style={{fontSize:13,textAlign:'center',color:palette.ink,fontWeight:'700'}}>{count>=minimum?count+' teams · '+fixtureCount+' matches':'Add '+(minimum-count)+' more '+(minimum-count===1?'team':'teams')+' to continue'}</Text>}
  <View style={{flexDirection:'row',gap:8}}>
  {step>0&&<Action secondary disabled={busy} label="Back" onPress={()=>setStep(step-1)}/>}
  <View style={{flex:1}}><Action label={last?submit:'Next · '+steps[step+1]} icon={last&&!open?'trophy-outline':last?undefined:'arrow-forward'} disabled={busy||!canContinue} onPress={()=>last?void save():setStep(step+1)}/></View>
 </View></View>}>
  <Back title={old?'Tournament settings':'Create tournament'}/>
  {!locked&&<View style={{flexDirection:'row',gap:8}}>{steps.map((title,n)=>
   <Pressable key={n} accessibilityRole="button" disabled={busy||n>=step} accessibilityState={{selected:n===step}} onPress={()=>setStep(n)} style={{flex:1,gap:8,paddingVertical:6}}>
    <Text style={{color:n<=step?palette.accent:palette.sub,fontWeight:'700',fontSize:13}}>{n+1}  {title}</Text>
    <View style={{height:4,borderRadius:3,backgroundColor:n<=step?palette.accent:palette.divider}}/>
   </Pressable>)}</View>}
  <View style={{backgroundColor:'#241333',borderRadius:22,overflow:'hidden',justifyContent:'center',minHeight:124,padding:17,gap:5}}>
   <Image accessible={false} fadeDuration={0} source={require('../../../assets/cricket/stadium.jpg')} resizeMode="cover" style={{position:'absolute',top:0,right:0,bottom:0,left:0,width:'100%',height:'100%'}}/>
   <LinearGradient colors={['rgba(36,19,51,0.94)','rgba(36,19,51,0.78)','rgba(36,19,51,0.12)']} locations={[0,0.56,1]} start={{x:0,y:0.5}} end={{x:1,y:0.5}} style={{position:'absolute',top:0,right:0,bottom:0,left:0}}/>
   <Text style={{color:'#E3C6FF',letterSpacing:1.3,fontSize:10,fontWeight:'800'}}>{open?'PUBLIC REGISTRATION':'ON THIS DEVICE'}</Text>
   <Text numberOfLines={2} style={{width:'65%',fontFamily:'PlusJakartaSans_800ExtraBold',fontSize:20,color:'#fff'}}>{name.trim()||'Your tournament'}</Text>
   <Text style={{width:'66%',fontSize:12,color:'#EFE4FF'}}>{formatLabel(format)} · {validOvers?overs+' ov':'—'}</Text>
  </View>
  {step===0&&<>
   <Card><Field label="Tournament name" value={name} placeholder="e.g. Vellore Premier League" maxLength={70} onChangeText={setName}/>
   <Field label="Venue (optional)" value={ground} placeholder="Ground or city" maxLength={150} onChangeText={setGround}/></Card>
   {!old&&<Card><Heading>How will teams join?</Heading>
    {([false,true] as const).map(publicEntry=><Pressable key={String(publicEntry)} accessibilityRole="radio" accessibilityState={{checked:publicEntry===open}} onPress={()=>{setOpen(publicEntry);setPickFrom(undefined)}} style={[s.row,{padding:12,borderRadius:18,borderWidth:1,borderColor:open===publicEntry?palette.accent:palette.cardBorder,backgroundColor:open===publicEntry?palette.accentSoft:palette.chipBg}]}>
     <Ionicons name={publicEntry?'globe-outline':'people-outline'} size={23} color={palette.accent}/>
     <View style={{flex:1,gap:3}}><Text style={[s.label,{color:palette.ink}]}>{publicEntry?'Open registration':'Pick squads'}</Text>
     <Text style={{fontSize:12,color:palette.sub}}>{publicEntry?'Review applications from registered teams.':'Choose or create teams offline.'}</Text></View>
     <Ionicons name={open===publicEntry?'radio-button-on':'radio-button-off'} size={20} color={palette.accent}/>
    </Pressable>)}
    {open&&!session&&<Body muted>Sign in before publishing.</Body>}
   </Card>}
   {locked&&<Card><Heading>Fixtures locked</Heading><Body muted>Only the name and venue can change after a fixture edit or scored match.</Body></Card>}
  </>}
  {step===1&&<>
   <Card style={{gap:8,padding:14}}><Heading>Competition format</Heading>
   {formats.map(([f,icon,description])=><Pressable key={f} accessibilityRole="radio" accessibilityLabel={formatLabel(f)} accessibilityState={{checked:f===format}} onPress={()=>setFormat(f)} style={[s.row,{padding:10,borderRadius:15,borderWidth:1,borderColor:f===format?palette.accent:palette.cardBorder,backgroundColor:f===format?palette.accentSoft:palette.chipBg}]}>
    <Ionicons name={icon} size={21} color={palette.accent}/><View style={{flex:1,gap:3}}><Text style={[s.label,{color:palette.ink}]}>{formatLabel(f)}</Text>
    <Text style={{color:palette.sub,fontSize:12}}>{description}</Text></View>
    {f===format&&<Ionicons name="checkmark-circle" size={21} color={palette.accent}/>}
   </Pressable>)}
   <Body muted>{minimum}–{maxTeams} teams · Both innings scored</Body>
   {!!leagueWarn&&<Body muted>{leagueWarn}</Body>}</Card>
   <Card><Heading>Overs per innings</Heading>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{MATCH_PRESETS.filter(p=>p.id!=='CUSTOM').map(p=><Chip key={p.id} label={`${p.label} (${p.overs})`} selected={overs===String(p.overs)} onPress={()=>setOvers(String(p.overs))}/>)}</View>
    <Field label="Custom overs (1–100)" value={overs} keyboardType="number-pad" onChangeText={setOvers}/>
    {!validOvers&&<Body>Enter a whole number from 1 to 100.</Body>}
    {!old||old.rules?<Body muted>11 starters and up to 4 reserves per squad.</Body>:<Field label="Players per side" value={players} keyboardType="number-pad" onChangeText={setPlayers}/>}
   </Card>
  </>}
  {step===2&&open&&<Card><Heading>Review registration</Heading><Body>{ground.trim()||'Venue to be confirmed'}</Body>
   <Body muted>Publishing lists this tournament in Discover. Approve applications before generating fixtures.</Body>
   {!session&&<Action secondary label="Sign in from Profile" onPress={()=>router.push('/(tabs)/profile')}/>}
  </Card>}
   {step===2&&!open&&<Card><View style={s.between}><Heading>Squads</Heading><Text style={{fontSize:12,fontWeight:'800',color:palette.accent}}>{count}/{maxTeams} selected</Text></View>
    {selected.map((team,n)=><View key={team.id} style={s.row}><Badge team={team} size={39}/><View style={{flex:1,gap:2}}><Text style={[s.label,{color:palette.ink}]}>{team.name}</Text><Body muted>{team.players.length} players{format==='knockout'?' · Seed '+(n+1):''}</Body></View><Pressable accessibilityRole="button" accessibilityLabel={'Remove '+team.name} onPress={()=>setSelected(v=>v.filter(t=>t.id!==team.id))}><Ionicons name="close-circle-outline" size={24} color={palette.pink}/></Pressable></View>)}
    {pickFrom&&<Card><Heading>{pickFrom.name} · {squad.length}/15</Heading><Body muted>Choose 11 starters, then up to 4 reserves.</Body>
     <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{pickFrom.players.map(p=><Chip key={p} label={p} selected={squad.includes(p)} onPress={()=>setSquad(xs=>xs.includes(p)?xs.filter(x=>x!==p):xs.length<15?[...xs,p]:xs)}/>)}</View>
     <Action label="Confirm squad" disabled={squad.length<11||count>=maxTeams} onPress={()=>{add({...pickFrom,players:squad});setPickFrom(undefined)}}/>
     <Action label="Cancel" secondary onPress={()=>setPickFrom(undefined)}/>
    </Card>}
    <View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>
     <Chip label="Saved teams" selected={!manual} onPress={()=>setManual(false)}/>
     <Chip label="New squad" selected={manual} onPress={()=>setManual(true)}/>
    </View>
    {!manual?<><Field label="Find saved squad"  value={search} onChangeText={setSearch} placeholder="Search teams"/>
    {clubs.loading&&<Body muted>Loading registered teams…</Body>}
    {!!clubs.error&&<ErrorBanner title="Couldn't load registered teams" message={clubs.error}/>}
    {!session&&<Body muted>Sign in from Profile to also pick from your registered teams.</Body>}
    {visible.slice(0,12).map(team=><Pressable key={team.id} accessibilityRole="button" accessibilityLabel={'Add '+team.name} onPress={()=>add(team)} style={{...s.row,padding:8,borderRadius:14,backgroundColor:palette.chipBg,borderWidth:1,borderColor:palette.cardBorder}}><Badge team={team} size={35}/><View style={{flex:1}}><Text style={[s.label,{color:palette.ink}]}>{team.name}</Text><Body muted>{team.players.length} players{team.id.startsWith(clubPrefix)?' · Registered':''}</Body></View><Ionicons name="add-circle-outline" size={24} color={palette.accent}/></Pressable>)}
    {visible.length>12&&<Body muted>Search to find more saved squads.</Body>}
    {!visible.length&&<Body muted>{search?'No matching squads.':'No more saved teams. Add a new squad here.'}</Body>}</>:<>
    <Field label="Team name" value={quick} onChangeText={setQuick} maxLength={70} placeholder="New team name" /><Field multiline style={{minHeight:98,textAlignVertical:'top'}} label={'Players · '+roster.split(/[,;\n]+/).filter(v=>v.trim()).length+'/15'} value={roster} onChangeText={setRoster} placeholder="Separate names with commas or new lines"/><Action label="Add new squad" icon="add" secondary disabled={!quick.trim()||count>=maxTeams} onPress={quickAdd}/></>}<Body muted>{format==='knockout'?'Selection order sets seeding. Highest seeds receive available first-round byes.':'Choose squads with 11–15 members. The starting XI can change each game.'}</Body>
   </Card>}
  {step===2&&<>
   {open?<Card><Body>Approve {minimum}–16 teams. Each team submits 11 starters and up to four reserves.</Body></Card>:<Card style={{backgroundColor:palette.accentSoft,borderColor:palette.accent,gap:6}}><Heading>{count>=minimum?fixtureCount+' playable fixtures':'Choose at least '+minimum+' squads'}</Heading><Body muted>{count>=minimum?formatLabel(format)+' · '+count+' squads':'Add squads to generate the schedule.'}</Body>{format==='knockout'&&count>=2&&generateFixtures({id:'preview',name:'Preview',format,teams:selected,overs:6,playersPerSide:11,ground:'',edits:{},createdAt:''}).length>fixtureCount&&<Body muted>First-round byes are advanced automatically.</Body>}</Card>}
  </>}
 </Screen>
}
