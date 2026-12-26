import {pendingGuestLink,setGuestLink} from '../../lib/guest-tournament-link';
import {canOrganizeLocal,prepareGuestLink,linkGuestTournament,type GuestLink} from '../../lib/tournament-access';
import {LocalOrganizer} from '../../components/LocalOrganizer';
import {useShareStudio} from '../../lib/share-studio';
import {useFeedback} from '../../components/Feedback';
import {Dashboard,ToolRow,Activity} from '../../components/OrganizerDashboard';
import {ManualPairing} from '../../components/ManualPairing';
import {DrawEditor} from '../../components/DrawEditor';
import {getFormatLimit} from '../../../../shared/tournament/limits';
import {previewDisciplineImpact,type LeagueDisciplinePolicy,type TeamDisciplineStatus} from '../../../../shared/tournament/discipline';
import {useData} from '../../lib/data';
import {applyDisciplineStatus,reinstateTeam} from '../../../../shared/tournament/discipline';
import {changeCompetition,type Control} from '../../../../shared/tournament/controls';
import {tournamentView} from '../../../../shared/tournament/index';
import {useEffect,useRef,useState} from 'react';
import {View,Text} from 'react-native';
import {router,useLocalSearchParams} from 'expo-router';
import {Action,Back,Body,Card,Chip,Field,Heading,Loading,Screen} from '../../components/ui';
import {useTheme} from '../../lib/theme';
import {api,useCloud} from '../../lib/cloud';
import {livePath,useLiveResource} from '../../lib/live-tournament';
import type {LiveTournamentDetail} from '../../../../shared/live-tournament/types';

type Decision={label:string;kind:string;team?:string;a?:string;b?:string;order?:string[]};
export default function Manage(){
 const {session,loading}=useCloud(),{id,local}=useLocalSearchParams<{id:string;local?:string}>();
 if(loading)return <Loading/>;
 if(local==='1')return <LocalAccess key={JSON.stringify([id,session?.user.id])} id={id} account={session?.user.id} email={session?.user.email}/>;
 if(!session)return <Screen><Back title="Tournament"/><Body>Sign in to continue.</Body><Action label="Sign in from Profile" onPress={()=>router.push('/(tabs)/profile')}/></Screen>;
 return <Controls id={id} token={session.access_token} key={session.user.id+id}/>;
}
function LocalAccess({id,account,email}:{id:string;account?:string;email?:string}){
 const {data,ready,commitBackup}=useData();
 const {notify}=useFeedback();
 const [link,setLink]=useState<GuestLink|undefined>(()=>account?pendingGuestLink():undefined);
 const [busy,setBusy]=useState(false);
 useEffect(()=>{if(link?.id===id)setGuestLink()},[link,id]);
 async function linkEvent(){
  if(!account||!link||busy)return;
  setBusy(true);
  try{
   await commitBackup(state=>linkGuestTournament(state,link,account));
   setLink(undefined);
   notify({title:'Tournament linked',detail:'Choose Go live to publish a copy.',tone:'success'});
  }catch(e){notify({title:'Could not link tournament',detail:String(e),tone:'error'})}
  finally{setBusy(false)}
 }
 if(!ready)return <Loading/>;
 if(link&&link.id===id&&account&&canOrganizeLocal(data,id,null)&&data.tournaments.some(t=>t.id===id&&t.createdAt===link.createdAt))return <Screen><Back title="Link tournament"/>
  <Heading>{data.tournaments.find(t=>t.id===id)?.name}</Heading>
  <Body>Only {email||'this account'} will be able to manage this tournament on this device. It stays private until you publish it.</Body>
  <Action label="Link to this account" disabled={busy} onPress={()=>void linkEvent()}/>
  <Action label="Keep as guest tournament" secondary disabled={busy} onPress={()=>{setLink(undefined);router.replace({pathname:'/tournaments/[id]',params:{id}})}}/>
 </Screen>;
 return <LocalOrganizer id={id}><LocalControls id={id}/></LocalOrganizer>;
}
function Controls({id,token}:{id:string;token:string}){
 const r=useLiveResource<LiveTournamentDetail>(livePath(id),token),d=r.value;
 if(!d&&!r.error)return <Loading/>;
 if(!d||d.id!==id||d.role!=='owner')return <Screen><Back title="Tournament"/>
  <Body>{r.error||'Only the creator can manage this tournament.'}</Body>
  <Action label="View tournament" onPress={()=>router.replace({pathname:'/tournaments/public',params:{id}})}/>
  {!!r.error&&<Action secondary label="Retry" onPress={()=>void r.refresh()}/>}
 </Screen>;
 return <Panel d={d} online={d} errorMessage={r.error} send={async body=>{
  try{r.apply(await api<LiveTournamentDetail>(livePath(id)+'/manage',{token,method:'POST',body}))}catch(e){void r.refresh();throw e}
 }}/>;
}
function LocalControls({id}:{id:string}){
 const {data,commit}=useData(),t=data.tournaments.find(x=>x.id===id);
 if(!t)return <Loading/>;
 const view=tournamentView(t,data.matches,false);
 const d={...view,revision:t.history?.length??0,tournament:t,fixtures:view.fixtures.map(f=>({...f,started:!!f.match}))};
 return <Panel d={d} localTools={<LocalTools id={id}/>} errorMessage="" send={async body=>{
  await commit(state=>{
   const old=state.tournaments.find(x=>x.id===id);
   if(!old||old!==t)throw new Error('Tournament changed. Review the latest details.');
   const raw=body as Record<string,unknown>;
   const view=tournamentView(old,state.matches,false);
   const next=raw.kind==='disqualify'
    ?applyDisciplineStatus(old,view,{teamId:String(raw.team),targetStatus:(raw.targetStatus as Exclude<TeamDisciplineStatus,'active'>)??'disqualified',reason:String(raw.reason??''),policy:(raw.policy as LeagueDisciplinePolicy)??'preserve-and-walkover'}).tournament
    :raw.kind==='reinstate'
     ?reinstateTeam(old,view,String(raw.team),String(raw.reason??''))
     :changeCompetition(old,view,body as Control);
   return {...state,tournaments:state.tournaments.map(x=>x.id===id?next:x)};
  });
 }}/>;
}
function LocalTools({id}:{id:string}){
  const {data,actor}=useData();
  const {notify}=useFeedback();
  const t=data.tournaments.find(x=>x.id===id)!;
  const view=tournamentView(t,data.matches);
  const { session, configured, signingIn, signIn } = useCloud();
  const studio = useShareStudio();
  const [publishConfirm, setPublishConfirm] = useState(false),
    [publishing, setPublishing] = useState(false);
  const publishLock = useRef(false);
  async function signInToLink() {
    if (session || signingIn || publishLock.current) return;
    publishLock.current = true;
    try {
      setGuestLink(prepareGuestLink(data, id, actor));
      const result = await signIn();
      if (result === 'cancelled') setGuestLink();
    } catch (e) {
      setGuestLink();
      notify({title:'Could not sign in',detail:String(e),tone:'error'});
    } finally { publishLock.current = false; }
  }
  async function publish() {
    if (!session || publishLock.current) return;
    publishLock.current = true;
    setPublishing(true);
    try {
      const result = await api<LiveTournamentDetail>('/live-tournaments', {
        method: 'POST',
        token: session.access_token,
        body: {
          listed: true,
          tournament: t,
          matches: data.matches.filter((m) => view.fixtures.some((f) => f.matchId === m.config.id)),
        },
      });
      setPublishConfirm(false);
      router.push({ pathname: '/tournaments/online', params: { id: result.id } });
      notify({
        title: 'Live tournament opened',
        detail: 'Use the online copy for live scoring.',
        tone: 'success',
      });
    } catch (e) {
      notify({ title: 'Could not publish tournament', detail: String(e), tone: 'error' });
    } finally {
      publishLock.current = false;
      setPublishing(false);
    }
  }
  const openPosters = () =>
    studio.openTournament({
      name: t.name,
      format: t.format,
      completed: view.completed,
      total: view.total,
      finished: view.finished,
      champion: view.champion,
      table: view.table,
      leaders: view.leaders,
      origin: 'offline',
    });

  return <Card style={{padding:14,gap:6}}>
    <Heading>Tournament tools</Heading>
    {!t.archived&&<ToolRow icon="options-outline" title="Edit tournament" onPress={()=>router.push({pathname:'/tournaments/create',params:{id}})}/>}
    {!t.archived&&t.phase!=='cancelled'&&!view.finished&&<ToolRow icon="flash-outline" title="Auto-schedule" onPress={()=>router.push({pathname:'/tournaments/schedule',params:{id}})}/>}
    <ToolRow icon="trophy-outline" title="Awards"  onPress={()=>router.push({pathname:'/tournaments/awards',params:{id}})}/>
    <ToolRow icon="image-outline" title="Create a poster" onPress={openPosters}/>
    <ToolRow icon="eye-outline" title="Viewer preview" onPress={()=>router.push({pathname:'/tournaments/[id]',params:{id,mode:'viewer'}})}/>
    {!t.archived&&t.phase!=='cancelled'&&configured&&<ToolRow icon="radio-outline" title={session?'Go live':'Sign in to link this tournament'} detail={session?undefined:'Confirm the account before publishing a copy.'} onPress={()=>session?setPublishConfirm(!publishConfirm):void signInToLink()}/>}
    {publishConfirm&&session&&<>
      <Body>Publish an online copy? Player names, scores and standings will be visible in Discover. Continue scoring on the online copy.</Body>
      <Action label={publishing?'Publishing…':'Publish or open online copy'} disabled={publishing} onPress={()=>void publish()}/>
      <Action secondary label="Keep on device" disabled={publishing} onPress={()=>setPublishConfirm(false)}/>
    </>}
  </Card>
}
type PanelData=Pick<LiveTournamentDetail,'revision'|'finished'|'tournament'|'total'|'completed'>&{fixtures:Pick<LiveTournamentDetail['fixtures'][number],'started'|'edit'|'key'|'teams'|'roundLabel'|'status'>[]};
function Panel({d,online,localTools,errorMessage,send}:{online?:LiveTournamentDetail;localTools?:React.ReactNode;d:PanelData;errorMessage:string;send:(body:object)=>Promise<void>}){
 const {palette}=useTheme();
 const [decision,setDecision]=useState<(Decision&{revision:number})>(),[reason,setReason]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [statusFilter,setStatusFilter]=useState<string>('all');
 const [policy,setPolicy]=useState<LeagueDisciplinePolicy>('preserve-and-walkover');
 const [targetStatus,setTargetStatus]=useState<Exclude<TeamDisciplineStatus,'active'>>('disqualified');
 const t=d.tournament,phase=d.finished?'completed':t.phase??'live',entries=t.entries??[];
 const formatLimit=getFormatLimit(t.format),limit={...formatLimit,maxTeams:Math.min(t.maxTeams??64,formatLimit.maxTeams)};
 const countBy=(s:string)=>entries.filter(x=>x.status===s).length;
 const approvedCount=countBy('approved'),pendingCount=countBy('pending'),waitlistedCount=countBy('waitlisted'),rejectedCount=countBy('rejected'),changesCount=countBy('changes-requested');
 const remaining=Math.max(0,limit.maxTeams-approvedCount);
 const visibleEntries=entries.filter(x=>statusFilter==='all'||x.status===statusFilter);
 const needsReason=['pause','cancel','reject','request-changes','disqualify','reinstate'].includes(decision?.kind??'');
 const impactPreview=decision?.kind==='disqualify'&&decision.team
  ?previewDisciplineImpact(t,{...d,fixtures:d.fixtures} as unknown as ReturnType<typeof tournamentView>,{teamId:decision.team,targetStatus,reason:reason||'preview',policy})
  :null;
 const choose=(v:Decision)=>{setDecision({...v,revision:d.revision});setReason('');setError('')};
 async function confirm(){
  if(!decision||busy)return;
  const {kind,revision,team,a,b,order}=decision;
  setBusy(true);
  try{
   await send({kind,revision,team,a,b,order,...(needsReason?{reason:reason.trim()}:{}),...(kind==='disqualify'?{policy,targetStatus}:{})});
   setDecision(undefined);setError('');
   if(kind==='close'&&online)router.replace({pathname:'/tournaments/manage',params:{id:online.id,area:'home'}});
   else if(kind==='redraw'||kind==='cancel')router.back();
  }catch(e){setError(String(e))}finally{setBusy(false)}
 }
 type Area='home'|'teams'|'draw'|'schedule'|'tools'|'history';
 const [teamQuery,setTeamQuery]=useState('');
 const closed=!!t.archived||phase==='completed'||phase==='cancelled';
 const id=online?.id??t.id;
 const route=(fixture:string)=>router.push({pathname:online?'/tournaments/online-fixture':'/tournaments/fixture',params:{id,fixture}});
 const go=(section:Area)=>{
   const game=d.fixtures[0];
   if(section==='schedule'&&d.fixtures.length===1&&game.status==='ready'&&!game.started){
     if(online)return route(game.key);
     return router.push({pathname:'/tournaments/manual-fixture',params:{id,fixture:game.key}});
   }
   router.push({pathname:'/tournaments/manage',params:{id,...(!online?{local:'1'}:{}),area:section}});
 };
 const params=useLocalSearchParams<{area?:Area}>();
 const section=params.area&&['teams','draw','schedule','tools','history'].includes(params.area)?params.area:'home';
 const label={home:'Organizer',teams:'Teams',draw:'Matchups',schedule:'Schedule',tools:'Tournament tools',history:'Activity'}[section];

 return <Screen compact><Back title={label}/>
  {!!errorMessage&&<Body>{errorMessage}</Body>}
  {decision?<Card>
   <Heading>{decision.label}?</Heading>
   {decision.kind==='cancel'&&<Body>Scoring will stop permanently. Existing scorecards remain available. No champion will be declared.</Body>}
   {decision.kind==='disqualify'&&impactPreview&&<View style={{gap:6}}>
    <Body>Status: {targetStatus.toUpperCase()} · Stage: {impactPreview.stage}</Body>
    <View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>
     {(['withdrawn','suspended','disqualified'] as const).map(st=><Chip key={st} label={st[0].toUpperCase()+st.slice(1)} selected={targetStatus===st} onPress={()=>setTargetStatus(st)}/>)}
    </View>
    <View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>
     <Chip label="Policy A: Preserve & walkover" selected={policy==='preserve-and-walkover'} onPress={()=>setPolicy('preserve-and-walkover')}/>
     <Chip label="Policy B: Exclude NRR" selected={policy==='exclude-from-standings'} onPress={()=>setPolicy('exclude-from-standings')}/>
    </View>
    <Body muted>Affected matches: {impactPreview.affectedFixtureKeys.length} · Preserved completed: {impactPreview.completedPreserved} · Future walkovers: {impactPreview.futureWalkovers}</Body>
    {impactPreview.warnings.map((w,i)=><Body key={i} muted>{w}</Body>)}
   </View>}
   {decision.kind==='reinstate'&&<Body>Returns this team to active status and records a new audit entry without altering historical scorecards.</Body>}
   {decision.kind==='close'&&<Body>Pre-flight: {approvedCount} approved ({limit.minTeams}–{limit.maxTeams} required), {pendingCount} pending, {waitlistedCount} waitlisted. Closing freezes approved squad snapshots and generates fixtures.</Body>}
   {decision.kind==='request-changes'&&<Body>Explain what the team manager should fix before resubmitting.</Body>}
   {decision.kind==='waitlist'&&<Body>Moves this application to the waitlist until a slot opens or you promote it.</Body>}
   {decision.kind==='redraw'&&<Body>All rounds will use the revised team positions. Schedule times and assigned scorers stay with their slots.</Body>}
   {needsReason&&<Field label={decision.kind==='request-changes'?'Instructions for manager':'Reason'} value={reason} onChangeText={setReason} maxLength={200}/>}
   {!!error&&<Body>{error}</Body>}
   <Action label="Confirm" disabled={busy||!!errorMessage||(needsReason&&reason.trim().length<3)} onPress={()=>void confirm()}/>
   <Action secondary label="Go back" disabled={busy} onPress={()=>setDecision(undefined)}/>
  </Card>:<>
   {section==='home'&&<Dashboard cup={t} phase={phase} fixtures={d.fixtures} total={d.total} completed={d.completed}
     pending={pendingCount} approved={approvedCount} online={!!online} go={go} open={route}
     lifecycle={kind=>choose({kind,label:kind==='start'?'Start tournament':kind==='pause'?'Pause scoring':'Resume play'})}/>}
   {section==='home'&&online&&<Action secondary label={phase==='registration'?'View public registration':'Matches, standings & stats'}
     onPress={()=>router.push({pathname:phase==='registration'?'/tournaments/public':'/tournaments/online',params:{id}})}/>}
   {section==='teams'&&phase==='registration'&&<>
    <Card style={{gap:10}}>
     <Heading>Registration dashboard</Heading>
     <View style={{flexDirection:'row',borderWidth:1,borderColor:palette.cardBorder,borderRadius:16,overflow:'hidden',backgroundColor:palette.chipBg}}>
      {([['Pending',pendingCount],['Approved',approvedCount],['Waitlisted',waitlistedCount],['Rejected',rejectedCount]] as const).map(([label,count],idx)=>(
       <View key={label} style={{flex:1,alignItems:'center',paddingVertical:10,borderLeftWidth:idx===0?0:1,borderLeftColor:palette.divider,gap:2}}>
        <Text style={{fontSize:20,fontWeight:'800',color:palette.ink,fontVariant:['tabular-nums']}}>{count}</Text>
        <Text style={{fontSize:10.5,fontWeight:'700',color:palette.sub}}>{label}</Text>
       </View>
      ))}
     </View>
     <Body muted>Total: {entries.length} · Changes requested: {changesCount} · Capacity remaining: {remaining} of {limit.maxTeams} (min {limit.minTeams})</Body>
     {t.registrationDeadline&&<Body muted>Deadline: {new Date(t.registrationDeadline).toLocaleDateString()}</Body>}
     <Action label="Close registration & build fixtures" disabled={pendingCount>0||approvedCount<limit.minTeams} onPress={()=>choose({kind:'close',label:'Close registration'})}/>
     {pendingCount>0&&<Body muted>Resolve all {pendingCount} pending applications before closing registration.</Body>}
     {pendingCount===0&&approvedCount<limit.minTeams&&<Body muted>Approve at least {limit.minTeams-approvedCount} more team(s) to meet format requirements.</Body>}
    </Card>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
     {([['all','All'],['pending','Pending'],['approved','Approved'],['waitlisted','Waitlisted'],['changes-requested','Changes'],['rejected','Rejected'],['withdrawn','Withdrawn']] as const).map(([key,label])=>(
      <Chip key={key} label={label} selected={statusFilter===key} onPress={()=>setStatusFilter(key)}/>
     ))}
    </View>
    {visibleEntries.length===0&&<Card><Body muted>No applications in this status.</Body></Card>}
    {visibleEntries.map(({team,status,reason})=>{
     const warnings:string[]=[];
     if(team.players.length<11)warnings.push('Fewer than 11 players in squad');
     if(!team.captain)warnings.push('No captain designated');
     if(!team.keeper)warnings.push('No wicketkeeper designated');
     const roleSummary=team.roles?Object.entries(team.roles).filter(([name])=>team.players.includes(name)).map(([name,role])=>`${name} (${role})`).join(', '):'';
     return <Card key={team.id} style={{gap:6}}>
      <Heading>{team.name} · {status.replace('-',' ').toUpperCase()}</Heading>
      <Body>XI ({team.players.slice(0,11).length}) · {team.players.slice(0,11).join(', ')}</Body>
      <Body muted>C · {team.captain||'Not set'}   WK · {team.keeper||'Not set'}</Body>
      {!!roleSummary&&<Body muted>Roles · {roleSummary}</Body>}
      {team.players.length>11&&<Body muted>Reserves · {team.players.slice(11).join(', ')}</Body>}
      {warnings.map((w,i)=><Body key={i}>⚠ {w}</Body>)}
      {!!reason&&<Body muted>Note: {reason}</Body>}
      {(status==='pending'||status==='waitlisted')&&<Action label={status==='waitlisted'?'Promote & approve':'Approve'} disabled={approvedCount>=limit.maxTeams} onPress={()=>choose({kind:'approve',team:team.id,label:'Approve '+team.name})}/>}
      {status==='pending'&&<Action secondary label="Request changes" onPress={()=>choose({kind:'request-changes',team:team.id,label:'Request changes from '+team.name})}/>}
      {status==='pending'&&<Action secondary label="Move to waitlist" onPress={()=>choose({kind:'waitlist',team:team.id,label:'Waitlist '+team.name})}/>}
      {(status==='pending'||status==='waitlisted'||status==='changes-requested'||status==='approved')&&<Action secondary label={status==='approved'?'Remove approved team':'Reject with reason'} onPress={()=>choose({kind:'reject',team:team.id,label:(status==='approved'?'Remove ':'Reject ')+team.name})}/>}
     </Card>;
    })}
   </>}
   {section==='teams'&&phase!=='registration'&&<Card style={{gap:12}}>
     <Heading>Team eligibility</Heading>
     <Body muted>Review a withdrawal or disqualification and its effect on upcoming games before confirming.</Body>
     {t.teams.length>6&&<Field label="Find a team" value={teamQuery} onChangeText={setTeamQuery}/>}
     {closed?t.teams.map(x=><Body key={x.id}>{x.name}</Body>):<>    {t.teams.filter(x=>x.name.toLowerCase().includes(teamQuery.trim().toLowerCase())).map(x=>t.excluded?.includes(x.id)?<Action key={x.id} secondary label={'Reinstate '+x.name} onPress={()=>choose({kind:'reinstate',team:x.id,label:'Reinstate '+x.name})}/>:<Action key={x.id} secondary label={x.name+' · Review'} onPress={()=>choose({kind:'disqualify',team:x.id,label:'Update status for '+x.name})}/>)}</>}
   </Card>}
   {section==='draw'&&<Card style={{gap:12}}>
     {!closed&&phase!=='registration'&&!d.fixtures.some(f=>f.started||f.edit.noResult||f.edit.locked)&&!t.excluded?.length&&t.teams.length>2?
       <DrawEditor initiallyOpen key={d.revision} cup={t} review={order=>choose({kind:'redraw',order,label:'Apply this draw'})}/>:
       <Body>{t.teams.length===2?'Two teams have only one possible pairing.':'The draw is unavailable during registration or after a lock, result or exclusion.'}</Body>}
   </Card>}
   {section==='schedule'&&!closed&&phase!=='registration'&&<>
     {online?<ManualPairing detail={online}/>:<Card>
       <ToolRow icon="calendar-outline" title="Pick a game" onPress={()=>router.push({pathname:'/tournaments/manual-fixture',params:{id}})}/>
       <ToolRow icon="flash-outline" title="Auto-schedule" onPress={()=>router.push({pathname:'/tournaments/schedule',params:{id}})}/>
     </Card>}
     {!online&&d.fixtures.filter(f=>f.status==='ready'&&!f.started).slice(0,8).map(f=><Card key={f.key}><ToolRow icon={f.edit.locked?'lock-closed-outline':'calendar-outline'} title={f.teams.map(x=>x?.name).join(' vs ')} detail={[f.roundLabel,f.edit.date??'Pick time',f.edit.time].filter(Boolean).join(' · ')} onPress={()=>router.push({pathname:'/tournaments/manual-fixture',params:{id,fixture:f.key}})}/></Card>)}
     {d.fixtures.filter(f=>f.status!=='bye'&&(f.status!=='ready'||f.started)).slice(0,30).map(f=><Card key={f.key}><ToolRow icon={f.edit.locked?'lock-closed-outline':'time-outline'}
       title={f.teams.map(team=>team?.name??'TBD').join(' vs ')} detail={[f.roundLabel,f.edit.date||'Date pending',f.edit.time,f.edit.ground].filter(Boolean).join(' · ')} onPress={()=>route(f.key)}/></Card>)}
   </>}
   {section==='tools'&&<>
     {localTools}
     {online&&<Card>
       <ToolRow icon="trophy-outline" title="Awards" onPress={()=>router.push({pathname:'/tournaments/community',params:{id,name:t.name,tab:'awards'}})}/>
       <ToolRow icon="settings-outline" title="Settings" onPress={()=>router.push({pathname:'/tournaments/settings-v3',params:{id}})}/>
       <ToolRow icon="people-outline" title="Officials, grounds & updates" onPress={()=>router.push({pathname:'/tournaments/community',params:{id,name:t.name}})}/>
       <ToolRow icon="eye-outline" title="Public view" onPress={()=>router.push({pathname:'/tournaments/public',params:{id}})}/>
     </Card>}
     {!closed&&<Card><Heading>End tournament</Heading><Body muted>Stops play permanently. Recorded scores are kept.</Body>
       <ToolRow danger icon="stop-circle-outline" title="Cancel tournament" onPress={()=>choose({kind:'cancel',label:'Permanently cancel tournament'})}/></Card>}
   </>}
   {section==='history'&&<Activity cup={t}/>}
  </>}
 </Screen>;
}
