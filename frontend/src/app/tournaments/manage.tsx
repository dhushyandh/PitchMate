import {useData} from '../../lib/data';
import {changeCompetition,type Control} from '../../../../shared/tournament/controls';
import {tournamentView} from '../../../../shared/tournament/index';
import {useState} from 'react';
import {View} from 'react-native';
import {useLocalSearchParams} from 'expo-router';
import {Action,Back,Body,Card,Chip,Field,Heading,Screen} from '../../components/ui';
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
   const next=changeCompetition(old,tournamentView(old,state.matches,false),body as Control);
   return {...state,tournaments:state.tournaments.map(x=>x.id===id?next:x)};
  });
 }}/>;
}
type PanelData=Pick<LiveTournamentDetail,'revision'|'finished'|'tournament'|'total'|'completed'>&{fixtures:Pick<LiveTournamentDetail['fixtures'][number],'started'|'edit'>[]};
function Panel({d,errorMessage,send}:{d:PanelData;errorMessage:string;send:(body:object)=>Promise<void>}){
 const [decision,setDecision]=useState<(Decision&{revision:number})>(),[reason,setReason]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[seed,setSeed]=useState('');
 const t=d.tournament,phase=d.finished?'completed':t.phase??'live',entries=t.entries??[];
 const needsReason=['pause','cancel','reject','disqualify'].includes(decision?.kind??'');
 const choose=(v:Decision)=>{setDecision({...v,revision:d.revision});setReason('');setError('')};
 async function confirm(){
  if(!decision||busy)return;
  const {kind,revision,team,a,b}=decision;
  setBusy(true);
  try{
   await send({kind,revision,team,a,b,...(needsReason?{reason:reason.trim()}:{})});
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
   {decision.kind==='disqualify'&&<Body>Completed results stand. Remaining opponents receive walkovers without extra NRR. This team cannot advance.</Body>}
   {decision.kind==='close'&&<Body>Freeze the approved squads and generate all fixtures. You can review pairings before starting.</Body>}
   {decision.kind==='swap'&&<Body>This exchanges both teams across all rounds. Schedule times and assigned scorers stay with their slots.</Body>}
   {needsReason&&<Field label="Reason" value={reason} onChangeText={setReason} maxLength={200}/>}
   {!!error&&<Body>{error}</Body>}
   <Action label="Confirm" disabled={busy||!!errorMessage||(needsReason&&reason.trim().length<3)} onPress={()=>void confirm()}/>
   <Action secondary label="Go back" disabled={busy} onPress={()=>setDecision(undefined)}/>
  </Card>:<>
   {phase==='registration'&&<>
    <Card><Heading>Team applications</Heading><Body>{entries.filter(x=>x.status==='approved').length} approved · {entries.filter(x=>x.status==='pending').length} pending</Body>
     <Body muted>Teams apply from Discover. Review every entry before closing registration.</Body>
     <Action label="Close registration & build fixtures" onPress={()=>choose({kind:'close',label:'Close registration'})}/>
    </Card>
    {entries.map(({team,status,reason})=><Card key={team.id}>
     <Heading>{team.name} · {status}</Heading>
     <Body>XI · {team.players.slice(0,11).join(', ')}</Body>
     <Body muted>C · {team.captain}   WK · {team.keeper}</Body>
     {team.players.length>11&&<Body muted>Reserves · {team.players.slice(11).join(', ')}</Body>}
     {status==='pending'&&<Action label="Approve" onPress={()=>choose({kind:'approve',team:team.id,label:'Approve '+team.name})}/>}
     {status!=='rejected'?<Action secondary label="Return with reason" onPress={()=>choose({kind:'reject',team:team.id,label:'Return '+team.name})}/>:<Body>{reason}</Body>}
    </Card>)}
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
    <Heading>Discipline</Heading>
    {t.teams.map(x=>t.excluded?.includes(x.id)?<Body key={x.id}>{x.name} · Disqualified</Body>:<Action key={x.id} secondary label={'Disqualify '+x.name} onPress={()=>choose({kind:'disqualify',team:x.id,label:'Disqualify '+x.name})}/>)}
   </Card>}
   {!closed&&<Action secondary label="Cancel tournament" onPress={()=>choose({kind:'cancel',label:'Permanently cancel tournament'})}/>}
   {!!t.history?.length&&<Card><Heading>Activity</Heading>{t.history.slice().reverse().map((h,i)=><View key={i}><Body>{h.action} {h.reason}</Body><Body muted>{new Date(h.at).toLocaleString()}</Body></View>)}</Card>}
  </>}
 </Screen>;
}
