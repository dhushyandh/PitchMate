import {useEffect,useMemo,useRef,useState} from 'react';
import {Image,Pressable,Text,View} from 'react-native';
import {router,useLocalSearchParams} from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import {LinearGradient} from 'expo-linear-gradient';
import {validSchedule,formatLabel,generateFixtures,validateTournament,type Format,type Tournament} from '../../../../shared/tournament/index';
import {FORMAT_SPECS,MATCH_PRESETS} from '../../../../shared/tournament/formats';
import {defaultGroupCount,getFormatLimit,largeLeagueWarning} from '../../../../shared/tournament/limits';
import type {Team} from '../../../../shared/scoring-engine/index';
import {DateField} from '../../components/ScheduleFields';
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
 const [draft]=useState(()=>old?undefined:data.tournamentDraft);
 const finished=useRef(false);
 const [deadline,setDeadline]=useState(draft?.deadline??'');
 const [organizer,setOrganizer]=useState(draft?.organizer??'');
 const [description,setDescription]=useState(draft?.description??'');
 const [startDate,setStartDate]=useState(draft?.startDate??'');
 const [endDate,setEndDate]=useState(draft?.endDate??'');
 const [groundDetails,setGroundDetails]=useState(draft?.groundDetails??'');
 const [logoUri,setLogoUri]=useState(draft?.logoUri??'');
 const [bannerUri,setBannerUri]=useState(draft?.bannerUri??'');
 const [timeZone]=useState(()=>draft?.timeZone||Intl.DateTimeFormat().resolvedOptions().timeZone||'Asia/Kolkata');
 const [regStartDate,setRegStartDate]=useState(draft?.regStartDate??'');
 const [maxCap,setMaxCap]=useState(draft?.maxTeams??'');
 const [squadSize,setSquadSize]=useState(draft?.squadSize??'15');
 const [maxBowlerOvers,setMaxBowlerOvers]=useState(draft?.maxBowlerOvers??'');
 const [powerplay,setPowerplay]=useState<'standard'|'off'>(draft?.powerplay??'standard');
 const [freeHits,setFreeHits]=useState<boolean>(draft?.freeHits??true);
 const [tiePolicy,setTiePolicy]=useState<'super-over'|'tie-break'|'share'>(draft?.tiePolicy??'super-over');
 const [rainPolicy,setRainPolicy]=useState<'no-result'|'reschedule'>(draft?.rainPolicy??'no-result');
 const [eligibility,setEligibility]=useState(draft?.eligibility??'');
 const [instructions,setInstructions]=useState(draft?.instructions??'');
 const [replacementRule,setReplacementRule]=useState<'before-lock'|'approval'>(draft?.replacementRule??'before-lock');
 const [draftError,setDraftError]=useState(false);
 const [pickFrom,setPickFrom]=useState<Team>(),[squad,setSquad]=useState<string[]>([]);
 const [roster,setRoster]=useState(draft?.roster??'');
 const [step,setStep]=useState(draft?.step??0);
 const [manual,setManual]=useState(draft?.manual??false);
 const [open,setOpen]=useState(draft?.open??false);
 const [name,setName]=useState(old?.name??draft?.name??''),[format,setFormat]=useState<Format>(old?.format??draft?.format??'league'),[overs,setOvers]=useState(String(old?.overs??draft?.overs??6)),[players,setPlayers]=useState(String(old?.playersPerSide??11)),[ground,setGround]=useState(old?.ground??draft?.ground??'');
 const [selected,setSelected]=useState<Team[]>(old?.teams??draft?.selected??[]),[search,setSearch]=useState(''),[quick,setQuick]=useState(draft?.quick??''),[busy,setBusy]=useState(false);
 const currentDraft=useMemo(()=>({step,name,ground,groundDetails,logoUri,bannerUri,format,overs,selected,roster,quick,open,manual,deadline,organizer,description,startDate,endDate,timeZone,maxTeams:maxCap,squadSize,regStartDate,maxBowlerOvers,powerplay,freeHits,tiePolicy,rainPolicy,eligibility,instructions,replacementRule}),[step,name,ground,groundDetails,logoUri,bannerUri,format,overs,selected,roster,quick,open,manual,deadline,organizer,description,startDate,endDate,timeZone,maxCap,squadSize,regStartDate,maxBowlerOvers,powerplay,freeHits,tiePolicy,rainPolicy,eligibility,instructions,replacementRule]);
 useEffect(()=>{
  if(old||finished.current||!name.trim()&&!draft&&!ground&&!quick&&!selected.length)return;
  const timer=setTimeout(()=>{if(!finished.current)void commit(d=>finished.current?d:{...d,tournamentDraft:currentDraft}).then(()=>setDraftError(false),()=>setDraftError(true))},250);
  return ()=>clearTimeout(timer);
 },[currentDraft,old,commit,draft,name,ground,quick,selected]);
 async function pickImage(kind:'logo'|'banner'){
  try{
   const perm=await ImagePicker.requestMediaLibraryPermissionsAsync();
   if(!perm.granted){notify({title:'Photo access needed',detail:'Allow photo library access to pick a '+kind+'.',tone:'warning'});return}
   const res=await ImagePicker.launchImageLibraryAsync({
    mediaTypes:['images'],
    allowsEditing:true,
    aspect:kind==='logo'?[1,1]:[16,9],
    quality:0.7,
   });
   if(res.canceled||!res.assets[0]?.uri)return;
   if(kind==='logo')setLogoUri(res.assets[0].uri);
   else setBannerUri(res.assets[0].uri);
  }catch(e){
   notify({title:'Could not open gallery',detail:e instanceof Error?e.message:String(e),tone:'error'});
  }
 }
 async function saveDraft(){
  try{await commit(d=>({...d,tournamentDraft:currentDraft}));router.back()}catch{setDraftError(true)}
 }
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
    const registrationDeadline=deadline?new Date(deadline+'T23:59:59').toISOString():undefined;
    const result=await api<{id:string}>('/live-tournaments/open',{token:session.access_token,method:'POST',body:{
     registrationDeadline,name:name.trim(),format,ground:ground.trim(),overs:Number(overs),
     ...(organizer.trim()?{organizer:organizer.trim()}:{}),
     ...(description.trim()?{description:description.trim()}:{}),
     ...(groundDetails.trim()?{groundDetails:groundDetails.trim()}:{}),
     ...(logoUri&&logoUri.length<=500?{logoUri}:{}),
     ...(bannerUri&&bannerUri.length<=500?{bannerUri}:{}),
     ...(startDate?{startDate}:{}),
     ...(endDate?{endDate}:{}),
     ...(timeZone?{timeZone}:{}),
     ...(maxCap&&/^\d+$/.test(maxCap)?{maxTeams:Number(maxCap)}:{}),
     ...(squadSize&&/^\d+$/.test(squadSize)?{squadSize:Number(squadSize)}:{}),
     ...(regStartDate?{regStartDate}:{}),
     ...(maxBowlerOvers&&/^\d+$/.test(maxBowlerOvers)?{maxBowlerOvers:Number(maxBowlerOvers)}:{}),
     powerplay,freeHits,
     tiePolicy,rainPolicy,
     ...(eligibility.trim()?{eligibility:eligibility.trim()}:{}),
     ...(instructions.trim()?{instructions:instructions.trim()}:{}),
     replacementRule,
    }});
    finished.current=true;
    await commit(d=>({...d,tournamentDraft:undefined})).catch(()=>notify({title:'Published. Remove the local draft manually.',tone:'warning'}));
    router.replace({pathname:'/tournaments/online',params:{id:result.id}});
    return;
   }
   finished.current=true;
   await commit(d=>{
    const current=d.tournaments.find(t=>t.id===id);
    if(old&&current!==old)throw new Error('Tournament changed. Reopen settings.');
    const nowLocked=!!current&&(!!current.history?.length||Object.keys(current.edits).length>0||d.matches.some(m=>m.config.id.startsWith('tour-'+id+'-')));
    if(nowLocked&&!locked)throw new Error('A fixture was updated. Reopen tournament settings.');
    const chosen=locked&&current?current.teams:selected;
    const next:Tournament=nowLocked&&current?{...current,name:name.trim(),ground:ground.trim()}:{...current,rules:old?old.rules:'eleven',id,name:name.trim(),format,overs:Number(overs),playersPerSide:old&&!old.rules?Number(players):11,ground:ground.trim(),teams:chosen,createdAt:current?.createdAt??new Date().toISOString(),edits:current?.edits??{},...(current?.archived?{archived:true as const}:{})};
    validateTournament(next);
    const added=chosen.filter(t=>!t.id.startsWith(clubPrefix)&&!d.teams.some(x=>x.id===t.id));return {...d,tournamentDraft:old?d.tournamentDraft:undefined,teams:added.length?[...added,...d.teams]:d.teams,tournaments:current?d.tournaments.map(t=>t.id===id?next:t):[next,...d.tournaments]};
   });
   notify({title:old?'Tournament updated':'Tournament created',detail:old?'Changes saved.':'Fixtures are ready to schedule.',tone:'success'});
   if(old)router.back();else router.replace({pathname:'/tournaments/[id]',params:{id}});
  }catch(e){finished.current=false;notify({title:'Check tournament details',detail:e instanceof Error?e.message:String(e),tone:'error'})}finally{lock.current=false;setBusy(false)}
 }
 const steps=locked?['Details']:['Details','Format','Rules','Teams','Review'];
 const last=step===steps.length-1;
 const validOvers=/^\d+$/.test(overs)&&Number(overs)>=1&&Number(overs)<=100;
 const [openedAt]=useState(()=>Date.now());
 const validCapacity=(!maxCap||(/^\d+$/.test(maxCap)&&Number(maxCap)>=minimum&&Number(maxCap)<=maxTeams))&&/^\d+$/.test(squadSize)&&Number(squadSize)>=11&&Number(squadSize)<=15;
 const validWindow=(!regStartDate||validSchedule({date:regStartDate}))&&(!deadline||!regStartDate||deadline>=regStartDate);
 const validDeadline=!deadline||validSchedule({date:deadline})&&new Date(deadline+'T23:59:59').getTime()>openedAt;
 const validDates=(!startDate||validSchedule({date:startDate}))&&(!endDate||validSchedule({date:endDate}))&&(!startDate||!endDate||endDate>=startDate);
 const canContinue=!!name.trim()&&validDates&&(locked||step<2||validOvers&&(step<3||(open?validWindow&&validCapacity&&validDeadline&&(step===3||!!session):count>=minimum&&count<=maxTeams&&!pickFrom)));

 const submit=open?'Publish & open registration':old?'Save changes':'Create tournament';
 const defaultBowlerCap=Math.max(1,Math.ceil((Number(overs)||6)/5));
 const bowlerCapLabel=maxBowlerOvers.trim()||String(defaultBowlerCap);
 const powerplayOvers=Math.max(1,Math.round((Number(overs)||6)*0.3));
 const formats=FORMAT_SPECS.filter(f=>f.supportedInCurrentEngine).map(f=>[f.id,f.icon,f.description] as const);
 return <Screen key={step} compact footer={
  <View style={{gap:8,paddingTop:8,paddingBottom:2,borderTopWidth:1,borderTopColor:palette.divider}}>
  {step===3&&!open&&<Text style={{fontSize:13,textAlign:'center',color:palette.ink,fontWeight:'700'}}>{count>maxTeams?'Remove '+(count-maxTeams)+' teams':count>=minimum?count+' teams · '+fixtureCount+' matches':'Add '+(minimum-count)+' more '+(minimum-count===1?'team':'teams')+' to continue'}</Text>}
   <View style={{flexDirection:'row',gap:10,alignItems:'center'}}>
    {step>0&&(
     <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      disabled={busy}
      onPress={()=>setStep(step-1)}
      style={({pressed})=>({
       flex:0.42,
       minHeight:50,
       borderRadius:18,
       backgroundColor:palette.card,
       borderColor:palette.cardBorder,
       borderWidth:1,
       flexDirection:'row',
       alignItems:'center',
       justifyContent:'center',
       gap:6,
       opacity:busy?0.45:pressed?0.78:1,
      })}
     >
      <Ionicons name="arrow-back" size={18} color={palette.ink}/>
      <Text style={{fontSize:14.5,fontWeight:'700',color:palette.ink}}>Back</Text>
     </Pressable>
    )}
    <Pressable
     accessibilityRole="button"
     accessibilityLabel={last?submit:'Next · '+steps[step+1]}
     disabled={busy||!canContinue}
     onPress={()=>last?void save():setStep(step+1)}
     style={({pressed})=>({
      flex:1,
      minHeight:50,
      borderRadius:18,
      overflow:'hidden',
      opacity:busy||!canContinue?0.45:pressed?0.84:1,
     })}
    >
     <LinearGradient
      colors={palette.actionGradient}
      start={{x:0,y:0}}
      end={{x:1,y:1}}
      style={{flex:1,minHeight:50,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,paddingHorizontal:16}}
     >
      <Text numberOfLines={1} style={{fontSize:14.5,fontWeight:'800',color:'#FFFFFF'}}>
       {last?submit:'Next · '+steps[step+1]}
      </Text>
      <Ionicons name={last&&!open?'trophy-outline':last?'checkmark-circle-outline':'arrow-forward'} size={18} color="#FFFFFF"/>
     </LinearGradient>
    </Pressable>
   </View>
  </View>
 }>
  <Back title={old?'Tournament settings':'Create tournament'} right={!old?<Pressable accessibilityRole="button" accessibilityLabel="Save draft and exit" disabled={busy} onPress={()=>void saveDraft()} style={{minHeight:44,minWidth:44,justifyContent:'center'}}><Text style={{color:palette.accent,fontWeight:'800'}}>Save</Text></Pressable>:undefined}/>
  {draftError&&<Body>Draft could not be saved on this device. Try Save again.</Body>}
  {!locked&&(
   <View style={{flexDirection:'row',gap:6,padding:5,borderRadius:20,backgroundColor:palette.card,borderWidth:1,borderColor:palette.cardBorder}}>
    {steps.map((title,n)=>{
     const active=n===step;
     const done=n<step;
     return (
      <Pressable
       key={n}
       accessibilityRole="button"
       disabled={busy||n>step}
       accessibilityState={{selected:active}}
       onPress={()=>setStep(n)}
       style={{
        flex:1,
        minHeight:42,
        borderRadius:15,
        backgroundColor:active?palette.accent:done?palette.accentSoft:'transparent',
        flexDirection:'column',
        alignItems:'center',
        justifyContent:'center',
        paddingVertical:6,
        paddingHorizontal:1,
       }}
      >
       <View style={{
        width:22,
        height:22,
        borderRadius:11,
        backgroundColor:active?'rgba(255,255,255,0.22)':done?palette.accent:palette.chipBg,
        alignItems:'center',
        justifyContent:'center',
       }}>
        {done
         ?<Ionicons name="checkmark" size={13} color="#FFFFFF"/>
         :<Text style={{fontSize:11,fontWeight:'800',color:active?'#FFFFFF':palette.sub}}>{n+1}</Text>}
       </View>
       <Text style={{color:active?'#FFFFFF':done?palette.accent:palette.sub,fontWeight:'800',fontSize:11,textAlign:'center'}}>
        {title}
       </Text>
      </Pressable>
     );
    })}
   </View>
  )}
  <View style={{backgroundColor:'#241333',borderRadius:24,overflow:'hidden',justifyContent:'center',height:132}}>
   <Image accessible={false} fadeDuration={0} source={bannerUri?{uri:bannerUri}:require('../../../assets/cricket/stadium.jpg')} resizeMode="cover" style={{position:'absolute',top:0,right:0,bottom:0,left:0,width:'100%',height:'100%'}}/>
   <LinearGradient colors={['rgba(36,19,51,0.95)','rgba(36,19,51,0.82)','rgba(36,19,51,0.10)']} locations={[0,0.55,1]} start={{x:0,y:0.5}} end={{x:1,y:0.5}} style={{position:'absolute',top:0,right:0,bottom:0,left:0}}/>
   <View style={{paddingHorizontal:18,paddingVertical:14,gap:8,flexDirection:'row',alignItems:'center',width:'80%'}}>
    {!!logoUri&&<Image source={{uri:logoUri}} style={{width:46,height:46,borderRadius:14,borderWidth:1.5,borderColor:'rgba(255,255,255,0.35)'}}/>}
    <View style={{flex:1,gap:4}}>
     <Text style={{color:'#E3C6FF',letterSpacing:1.2,fontSize:10,fontWeight:'800'}}>{open?'PUBLIC REGISTRATION':'ON THIS DEVICE'}</Text>
     <Text numberOfLines={2} style={{fontFamily:'PlusJakartaSans_800ExtraBold',fontSize:20,lineHeight:25,color:'#fff'}}>{name.trim()||'Your tournament'}</Text>
     <Text numberOfLines={1} style={{fontSize:12.5,fontWeight:'600',color:'#EFE4FF'}}>{formatLabel(format)} · {validOvers?overs+' ov':'—'}</Text>
    </View>
   </View>
  </View>
  {step===0&&<>
   <Card style={{gap:10}}>
    <Heading>Tournament details</Heading>
    <Field label="Tournament name" value={name} placeholder="e.g. Vellore Premier League" maxLength={70} onChangeText={setName}/>
    <View style={{gap:8}}>
     <Text style={{fontSize:12.5,fontWeight:'700',color:palette.sub}}>Logo & banner (optional)</Text>
     <View style={{flexDirection:'row',gap:8}}>
      <Pressable accessibilityRole="button" onPress={()=>void pickImage('logo')} style={{flex:1,minHeight:54,borderRadius:15,borderWidth:1,borderColor:palette.cardBorder,backgroundColor:palette.chipBg,paddingHorizontal:10,flexDirection:'row',alignItems:'center',gap:8}}>
       {logoUri?<Image source={{uri:logoUri}} style={{width:34,height:34,borderRadius:10}}/>:<Ionicons name="image-outline" size={22} color={palette.accent}/>}
       <Text style={{flex:1,fontSize:12.5,fontWeight:'700',color:palette.ink}} numberOfLines={1}>{logoUri?'Change logo':'Add logo'}</Text>
       {!!logoUri&&<Pressable hitSlop={8} onPress={()=>setLogoUri('')}><Ionicons name="close-circle" size={18} color={palette.sub}/></Pressable>}
      </Pressable>
      <Pressable accessibilityRole="button" onPress={()=>void pickImage('banner')} style={{flex:1,minHeight:54,borderRadius:15,borderWidth:1,borderColor:palette.cardBorder,backgroundColor:palette.chipBg,paddingHorizontal:10,flexDirection:'row',alignItems:'center',gap:8}}>
       {bannerUri?<Image source={{uri:bannerUri}} style={{width:34,height:24,borderRadius:6}}/>:<Ionicons name="albums-outline" size={22} color={palette.accent}/>}
       <Text style={{flex:1,fontSize:12.5,fontWeight:'700',color:palette.ink}} numberOfLines={1}>{bannerUri?'Change banner':'Add banner'}</Text>
       {!!bannerUri&&<Pressable hitSlop={8} onPress={()=>setBannerUri('')}><Ionicons name="close-circle" size={18} color={palette.sub}/></Pressable>}
      </Pressable>
     </View>
    </View>
    <Field label="Location / venue (optional)" value={ground} placeholder="Ground or city" maxLength={150} onChangeText={setGround}/>
    <Field label="Ground details (optional)" value={groundDetails} placeholder="e.g. Main Ground (turf), Ground B (matting)" maxLength={200} onChangeText={setGroundDetails}/>
    <Field label="Organizer (optional)" value={organizer} placeholder="Club or organizer name" maxLength={70} onChangeText={setOrganizer}/>
    <Field label="Description (optional)" value={description} placeholder="Short competition summary" maxLength={240} multiline style={{minHeight:72,textAlignVertical:'top'}} onChangeText={setDescription}/>
    <DateField label="Start date (optional)" value={startDate} onChangeText={setStartDate}/>
    <DateField label="End date (optional)" value={endDate} onChangeText={setEndDate}/>
    {!validDates&&<Body>End date must be on or after the start date.</Body>}
    <Body muted>Time zone: {timeZone}</Body>
   </Card>
   {locked&&<Card><Heading>Fixtures locked</Heading><Body muted>Only the name and venue can change after a fixture edit or scored match.</Body></Card>}
  </>}
  {step===1&&<>
   <Card style={{gap:8,padding:14}}><Heading>Competition format</Heading>
   {formats.map(([f,icon,description])=>{
    const spec=FORMAT_SPECS.find(x=>x.id===f);
    const sampleTeams=Math.max(count,spec?.minTeams??2);
    const est=spec?spec.estimateMatches(sampleTeams):0;
    const reqGrounds=Math.max(1,Math.min(4,Math.ceil(est/6)));
    const approxDays=Math.max(1,Math.ceil(est/(reqGrounds*2)));
    return <Pressable key={f} accessibilityRole="radio" accessibilityLabel={formatLabel(f)} accessibilityState={{checked:f===format}} onPress={()=>setFormat(f)} style={[s.row,{padding:10,borderRadius:15,borderWidth:1,borderColor:f===format?palette.accent:palette.cardBorder,backgroundColor:f===format?palette.accentSoft:palette.chipBg}]}>
     <Ionicons name={icon} size={21} color={palette.accent}/><View style={{flex:1,gap:2}}><Text style={[s.label,{color:palette.ink}]}>{formatLabel(f)}</Text>
     <Text style={{color:palette.sub,fontSize:12}}>{description}</Text>
     {spec&&<Text style={{color:palette.accent,fontSize:11,fontWeight:'700'}}>{spec.minTeams}–{spec.maxTeams} teams · ~{est} matches · {reqGrounds} {reqGrounds===1?'ground':'grounds'} · ~{approxDays} {approxDays===1?'day':'days'}</Text>}</View>
     {f===format&&<Ionicons name="checkmark-circle" size={21} color={palette.accent}/>}
    </Pressable>;
   })}
   <Body muted>{minimum}–{maxTeams} teams · Both innings scored</Body>
   {!!leagueWarn&&<Body muted>{leagueWarn}</Body>}</Card>
  </>}
  {step===2&&<>
   <Card style={{gap:10}}><Heading>Overs & match rules</Heading>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{MATCH_PRESETS.filter(p=>p.id!=='CUSTOM').map(p=><Chip key={p.id} label={`${p.label} (${p.overs})`} selected={overs===String(p.overs)} onPress={()=>setOvers(String(p.overs))}/>)}</View>
    <Field label="Custom overs (1–100)" value={overs} keyboardType="number-pad" onChangeText={setOvers}/>
    {!validOvers&&<Body>Enter a whole number from 1 to 100.</Body>}
    {!old||old.rules?<Body muted>Playing XI: 11 starters and up to 4 reserves per squad.</Body>:<Field label="Players per side" value={players} keyboardType="number-pad" onChangeText={setPlayers}/>}
    <Field label="Max overs per bowler" value={maxBowlerOvers} placeholder={String(defaultBowlerCap)} keyboardType="number-pad" onChangeText={setMaxBowlerOvers}/>
    <View style={{borderTopWidth:1,borderTopColor:palette.divider,paddingTop:10,gap:8}}>
     <Heading>Powerplay & extras</Heading>
     <View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>
      <Chip label={`Powerplay (${powerplayOvers} ov)`} selected={powerplay==='standard'} onPress={()=>setPowerplay('standard')}/>
      <Chip label="No powerplay" selected={powerplay==='off'} onPress={()=>setPowerplay('off')}/>
      <Chip label={freeHits?'Free hits: On':'Free hits: Off'} selected={freeHits} onPress={()=>setFreeHits(v=>!v)}/>
     </View>
     <Body muted>Wide & no-ball add 1 extra run and re-bowl; consecutive overs by the same bowler are blocked.</Body>
    </View>
    <View style={{borderTopWidth:1,borderTopColor:palette.divider,paddingTop:10,gap:8}}>
     <Heading>Tie-break & rain policy</Heading>
     <View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>
      <Chip label="Super over" selected={tiePolicy==='super-over'} onPress={()=>setTiePolicy('super-over')}/>
      <Chip label="On-field tie-break" selected={tiePolicy==='tie-break'} onPress={()=>setTiePolicy('tie-break')}/>
      <Chip label="Shared points" selected={tiePolicy==='share'} onPress={()=>setTiePolicy('share')}/>
     </View>
     <View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>
      <Chip label="No result (rain)" selected={rainPolicy==='no-result'} onPress={()=>setRainPolicy('no-result')}/>
      <Chip label="Reschedule fixture" selected={rainPolicy==='reschedule'} onPress={()=>setRainPolicy('reschedule')}/>
     </View>
    </View>
   </Card>
  </>}
  {step===3&&<>   {!old&&<Card><Heading>How will teams join?</Heading>
    {([false,true] as const).map(publicEntry=><Pressable key={String(publicEntry)} accessibilityRole="radio" accessibilityState={{checked:publicEntry===open}} onPress={()=>{setOpen(publicEntry);setPickFrom(undefined)}} style={[s.row,{padding:12,borderRadius:18,borderWidth:1,borderColor:open===publicEntry?palette.accent:palette.cardBorder,backgroundColor:open===publicEntry?palette.accentSoft:palette.chipBg}]}>
     <Ionicons name={publicEntry?'globe-outline':'people-outline'} size={23} color={palette.accent}/>
     <View style={{flex:1,gap:3}}><Text style={[s.label,{color:palette.ink}]}>{publicEntry?'Open registration':'Pick squads'}</Text>
     <Text style={{fontSize:12,color:palette.sub}}>{publicEntry?'Review applications from registered teams.':'Choose or create teams offline.'}</Text></View>
     <Ionicons name={open===publicEntry?'radio-button-on':'radio-button-off'} size={20} color={palette.accent}/>
    </Pressable>)}
    {open&&!session&&<Body muted>Sign in before publishing.</Body>}
   </Card>}
</>}
  {step===3&&open&&<Card style={{gap:10}}><Heading>Registration settings</Heading>
   <Field label={`Max teams (${minimum}–${maxTeams})`} value={maxCap} placeholder={String(maxTeams)} keyboardType="number-pad" onChangeText={setMaxCap}/>
   <Body muted>Minimum squad size: 11 players</Body>
   <Field label="Maximum squad size (11–15)" value={squadSize} keyboardType="number-pad" onChangeText={setSquadSize}/>
   <DateField label="Registration opening date (optional)" value={regStartDate} onChangeText={setRegStartDate}/>
   <DateField label="Registration closing date (optional)" value={deadline} onChangeText={setDeadline}/>
   <Field label="Team eligibility requirements (optional)" value={eligibility} placeholder="e.g. Local clubs only, ID check at ground" maxLength={160} onChangeText={setEligibility}/>
   <Field label="Organizer instructions (optional)" value={instructions} placeholder="Check-in time, kit rules, entry notes" maxLength={240} multiline style={{minHeight:68,textAlignVertical:'top'}} onChangeText={setInstructions}/>
   <View style={{gap:6}}>
    <Text style={{fontSize:12.5,fontWeight:'700',color:palette.sub}}>Squad replacement rules</Text>
    <View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>
     <Chip label="Before lock only" selected={replacementRule==='before-lock'} onPress={()=>setReplacementRule('before-lock')}/>
     <Chip label="Organizer approval" selected={replacementRule==='approval'} onPress={()=>setReplacementRule('approval')}/>
    </View>
   </View>
   {!validCapacity&&<Body>Choose {minimum}–{maxTeams} teams and 11–15 players per squad.</Body>}
   {!validWindow&&<Body>Check the opening date and deadline.</Body>}
   <Body muted>{validDeadline?`Closes at 11:59 pm (${timeZone}), or close manually.`:'Choose a valid date today or later.'}</Body>
   <Body muted>Points: Win 2 · Tie / No result 1 · Loss 0 · Ranked by NRR.</Body>
   <Body muted>Once published, the tournament becomes discoverable to all signed-in users.</Body>
   {!session&&<Action secondary label="Sign in from Profile" onPress={()=>router.push('/(tabs)/profile')}/>}
  </Card>}
   {step===3&&!open&&<Card><View style={s.between}><Heading>Squads</Heading><Text style={{fontSize:12,fontWeight:'800',color:palette.accent}}>{count}/{maxTeams} selected</Text></View>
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
  {step===4&&<>
   <Card><Heading>Ready to {open?'publish':'create'}?</Heading>
    {[[0,'Details',name.trim()+' · '+(ground.trim()||'Venue TBD')+(groundDetails.trim()?' · '+groundDetails.trim():'')],[1,'Competition',formatLabel(format)],[2,'Match rules',overs+' ov · Max '+bowlerCapLabel+' ov/bowler · '+(powerplay==='standard'?'Powerplay '+powerplayOvers+' ov':'No PP')+' · Free hit '+(freeHits?'On':'Off')+' · '+(tiePolicy==='super-over'?'Super over':tiePolicy==='share'?'Shared points':'Tie-break')],[3,'Registration / Teams',open?'Public · Squad 11–'+(squadSize||'15')+' · '+(deadline||'Manual close')+(eligibility.trim()?' · '+eligibility.trim():''):count+' squads · '+fixtureCount+' matches']].map(([n,title,value])=>
      <Pressable key={n} accessibilityRole="button" disabled={busy} onPress={()=>setStep(Number(n))} style={[s.row,{borderTopColor:palette.divider,borderTopWidth:1,paddingTop:10}]}>
       <View style={{flex:1,gap:4}}><Text style={{color:palette.sub,fontSize:12}}>{title}</Text><Text style={[s.label,{color:palette.ink}]}>{value}</Text></View><Ionicons name="pencil-outline" color={palette.accent} size={18}/>
      </Pressable>)}
    {open&&<Body muted>Once published, the tournament becomes discoverable and registration opens.</Body>}
    {!old&&<Action label="Save draft" secondary icon="bookmark-outline" disabled={busy} onPress={()=>void saveDraft()}/>}
    {open&&!session&&<Action label="Sign in from Profile" secondary onPress={()=>router.push('/(tabs)/profile')}/>}
   </Card>
   {!open&&format==='group-knockout'&&<Body>{defaultGroupCount(count)} groups · Top two from each group qualify</Body>}
   {open?<Card><Body>Approve {minimum}–{maxTeams} teams. Each team submits 11 starters and up to four reserves.</Body></Card>:<Card style={{backgroundColor:palette.accentSoft,borderColor:palette.accent,gap:6}}><Heading>{count>=minimum?fixtureCount+' playable fixtures':'Choose at least '+minimum+' squads'}</Heading><Body muted>{count>=minimum?formatLabel(format)+' · '+count+' squads':'Add squads to generate the schedule.'}</Body>{format==='knockout'&&count>=2&&generateFixtures({id:'preview',name:'Preview',format,teams:selected,overs:6,playersPerSide:11,ground:'',edits:{},createdAt:''}).length>fixtureCount&&<Body muted>First-round byes are advanced automatically.</Body>}</Card>}
  </>}
 </Screen>
}
