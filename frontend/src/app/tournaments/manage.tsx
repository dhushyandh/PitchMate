import {getFormatLimit} from '../../../../shared/tournament/limits';
import {previewDisciplineImpact,type LeagueDisciplinePolicy,type TeamDisciplineStatus} from '../../../../shared/tournament/discipline';
import {useData} from '../../lib/data';
import {applyDisciplineStatus,reinstateTeam} from '../../../../shared/tournament/discipline';
import {changeCompetition,type Control} from '../../../../shared/tournament/controls';
import {tournamentView} from '../../../../shared/tournament/index';
import {useState} from 'react';
import {View,Text} from 'react-native';
import {useLocalSearchParams} from 'expo-router';
import {Action,Back,Body,Card,Chip,Field,Heading,Screen} from '../../components/ui';
import {useTheme} from '../../lib/theme';
import {api,useCloud} from '../../lib/cloud';
import {livePath,useLiveResource} from '../../lib/live-tournament';
import type {LiveTournamentDetail} from '../../../../shared/live-tournament/types';

type Decision={label:string;kind:string;team?:string;a?:string;b?:string};
export default function Manage(){
 const {session}=useCloud(),{id,local}=useLocalSearchParams<{id:string;local?:string}>();
 if(local==='1')return <LocalControls id={id}/>;
 if(!session)return <Screen><Back title="Organizer"/><Body>Sign in to continue.</Body></Screen>;
 return <Controls id={id} token={session.access_token} key={session.user.id+id}/>;
}
function Controls({id,token}:{id:string;token:string}){
 const r=useLiveResource<LiveTournamentDetail>(livePath(id),token),d=r.value;
 if(!d||d.role!=='owner')return <Screen><Back title="Organizer"/><Body>{r.error||(d?'Organizer access required':'Loading…')}</Body></Screen>;
 return <Panel d={d} errorMessage={r.error} send={async body=>{
  try{r.apply(await api<LiveTournamentDetail>(livePath(id)+'/manage',{token,method:'POST',body}))}catch(e){void r.refresh();throw e}
 }}/>;
}
function LocalControls({id}:{id:string}){
 const {data,commit}=useData(),t=data.tournaments.find(x=>x.id===id);
 if(!t)return <Screen><Back title="Organizer"/><Body>Loading…</Body></Screen>;
 const view=tournamentView(t,data.matches,false);
 const d={...view,revision:t.history?.length??0,tournament:t,fixtures:view.fixtures.map(f=>({started:!!f.match,edit:f.edit}))};
 return <Panel d={d} errorMessage="" send={async body=>{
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
type PanelData=Pick<LiveTournamentDetail,'revision'|'finished'|'tournament'|'total'|'completed'>&{fixtures:Pick<LiveTournamentDetail['fixtures'][number],'started'|'edit'>[]};
function Panel({d,errorMessage,send}:{d:PanelData;errorMessage:string;send:(body:object)=>Promise<void>}){
 const {palette}=useTheme();
 const [decision,setDecision]=useState<(Decision&{revision:number})>(),[reason,setReason]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[seed,setSeed]=useState('');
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
  const {kind,revision,team,a,b}=decision;
  setBusy(true);
  try{
   await send({kind,revision,team,a,b,...(needsReason?{reason:reason.trim()}:{}),...(kind==='disqualify'?{policy,targetStatus}:{})});
   setDecision(undefined);setSeed('');setError('');
  }catch(e){setError(String(e))}finally{setBusy(false)}
 }
 const closed=phase==='completed'||phase==='cancelled';
 return <Screen><Back title="Organizer"/><Heading>{t.name}</Heading>
  <Body muted>{phase.toUpperCase()} · {d.completed}/{d.total} fixtures resolved</Body>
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
   {decision.kind==='swap'&&<Body>This exchanges both teams across all rounds. Schedule times and assigned scorers stay with their slots.</Body>}
   {needsReason&&<Field label={decision.kind==='request-changes'?'Instructions for manager':'Reason'} value={reason} onChangeText={setReason} maxLength={200}/>}
   {!!error&&<Body>{error}</Body>}
   <Action label="Confirm" disabled={busy||!!errorMessage||(needsReason&&reason.trim().length<3)} onPress={()=>void confirm()}/>
   <Action secondary label="Go back" disabled={busy} onPress={()=>setDecision(undefined)}/>
  </Card>:<>
   {phase==='registration'&&<>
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
   {!closed&&phase!=='registration'&&<Card>
    <Heading>Competition controls</Heading>
    <Body muted>Use Fixtures to set the ground, date, time and scorer for each game.</Body>
    {phase==='scheduled'?<Action label="Start tournament" onPress={()=>choose({kind:'start',label:'Start tournament'})}/>:phase==='paused'?<Action label="Resume" onPress={()=>choose({kind:'resume',label:'Resume play'})}/>:<Action label="Pause scoring" onPress={()=>choose({kind:'pause',label:'Pause all matches'})}/>}
    {!d.fixtures.some(f=>f.started||f.edit.noResult)&&!t.excluded?.length&&<>
     <Heading>Swap draw positions</Heading>
     <Body muted>Choose two teams to exchange their fixture slots.</Body>
     <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{t.teams.map(x=><Chip key={x.id} label={x.name} selected={seed===x.id} onPress={()=>!seed||seed===x.id?setSeed(seed?'':x.id):choose({kind:'swap',a:seed,b:x.id,label:'Swap '+t.teams.find(y=>y.id===seed)?.name+' and '+x.name})}/>)}</View>
    </>}
    <Heading>Discipline & exceptions</Heading>
    {t.teams.map(x=>t.excluded?.includes(x.id)?<Action key={x.id} secondary label={'Reinstate '+x.name} onPress={()=>choose({kind:'reinstate',team:x.id,label:'Reinstate '+x.name})}/>:<Action key={x.id} secondary label={'Discipline / withdraw '+x.name} onPress={()=>choose({kind:'disqualify',team:x.id,label:'Update status for '+x.name})}/>)}
   </Card>}
   {!closed&&<Action secondary label="Cancel tournament" onPress={()=>choose({kind:'cancel',label:'Permanently cancel tournament'})}/>}
   {!!t.history?.length&&<Card><Heading>Activity</Heading>{t.history.slice().reverse().map((h,i)=><View key={i}><Body>{h.action} {h.reason}</Body><Body muted>{new Date(h.at).toLocaleString()}</Body></View>)}</Card>}
  </>}
 </Screen>;
}
