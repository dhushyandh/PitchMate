import {LocalOrganizer} from '../../components/LocalOrganizer';
import {useMemo,useRef,useState} from 'react';
import {View,Text} from 'react-native';
import {router,useLocalSearchParams} from 'expo-router';
import {createFixtureMatch,hasDependentMatch,tournamentView,updateFixture,validSchedule,type FixtureEdit,type FixtureView,type Tournament} from '../../../../shared/tournament/index';
import type {Side} from '../../../../shared/scoring-engine/index';
import {useData} from '../../lib/data';
import {Action,Back,Badge,Body,Card,Chip,Field,Heading,Loading,Screen} from '../../components/ui';
import {PlayingXI,type Lineups} from '../../components/Lineups';
import {DateField,TimeField} from '../../components/ScheduleFields';
import {useFeedback} from '../../components/Feedback';
import {useTheme} from '../../lib/theme';
export default function FixtureScreen() {
  const {id} = useLocalSearchParams<{id:string}>();
  return <LocalOrganizer id={id}><Editor key={id} /></LocalOrganizer>;
}
function Editor(){
 const {id,fixture}=useLocalSearchParams<{id:string;fixture:string}>(),{data,ready}=useData();
 const t=data.tournaments.find(x=>x.id===id),f=useMemo(()=>t?tournamentView(t,data.matches,false).fixtures.find(x=>x.key===fixture):undefined,[t,data.matches,fixture]);
 if(!ready)return <Loading/>;if(!t||!f)return <Screen><Back title="Fixture"/><Body>Fixture not found.</Body></Screen>;
 return <FixtureForm key={t.id+':'+f.key} t={t} f={f}/>;
}
function FixtureForm({t,f}:{t:Tournament;f:FixtureView}){
 const {commit,data}=useData();const {notify}=useFeedback(),{palette,isDark}=useTheme(),[date,setDate]=useState(f.edit.date??''),[time,setTime]=useState(f.edit.time??''),[ground,setGround]=useState(f.edit.ground??t.ground),[batting,setBatting]=useState<Side>(0),[tie,setTie]=useState(''),[confirm,setConfirm]=useState<'no-result'|'clear'|'tie'|null>(null),[busy,setBusy]=useState(false);const lock=useRef(false);
 const editable=t.phase!=='cancelled'&&!f.match?.events.length&&f.status!=='bye'&&f.status!=='completed'&&f.status!=='no-result'&&!t.archived;
 const [lineups,setLineups]=useState<Lineups>({});
 const active=!t.phase||t.phase==='live';
 const canStart=active&&f.status==='ready'&&!t.archived,canNoResult=active&&f.stage==='league'&&['ready','live'].includes(f.status)&&!t.archived;
 const canClear=active&&!!f.edit.noResult&&!t.archived&&!hasDependentMatch(tournamentView(t,data.matches,false),f.key);
 async function save(patch:FixtureEdit,title:string,kind:'schedule'|'no-result'|'clear'|'tie'){
  if(lock.current)return;lock.current=true;setBusy(true);try{
   await commit(d=>{const old=d.tournaments.find(x=>x.id===t.id);if(!old||old.archived)throw new Error('Tournament is archived or missing.');
    const view=tournamentView(old,d.matches,false),current=view.fixtures.find(x=>x.key===f.key);
    if(!current)throw new Error('Fixture changed.');
    if(kind==='schedule'&&(current.match?.events.length||current.status==='bye'||current.status==='completed'||current.status==='no-result'))throw new Error('Fixture is no longer editable.');
    if(kind==='no-result'&&(current.stage!=='league'||!['ready','live'].includes(current.status)))throw new Error('Fixture is no longer eligible for no result.');
    if(kind==='clear'&&hasDependentMatch(view,current.key))throw new Error('A dependent final already exists.');
    if(kind==='clear'&&!current.edit.noResult)throw new Error('No-result marker changed.');
    if(kind==='tie'&&(current.status!=='tie-break'||!current.teams.some(tm=>tm?.id===patch.tieWinnerId)))throw new Error('The tied result changed. Review the match.');
    const next=updateFixture(old,d.matches,f.key,patch);return {...d,tournaments:d.tournaments.map(x=>x.id===old.id?next:x),matches:kind==='schedule'&&current.match&&!current.match.events.length?d.matches.map(m=>m.config.id===current.matchId?{...m,config:{...m.config,ground:patch.ground??old.ground}}:m):d.matches};
   });setConfirm(null);notify({title,tone:'success'})
  }catch(e){notify({title:'Could not update fixture',detail:e instanceof Error?e.message:String(e),tone:'error'})}finally{lock.current=false;setBusy(false)}
 }
 async function start(){
  if(lock.current)return;lock.current=true;setBusy(true);try{
   await commit(d=>{
    const old=d.tournaments.find(x=>x.id===t.id);if(!old||old.archived)throw new Error('Tournament is archived or missing.');
    const current=tournamentView(old,d.matches,false).fixtures.find(x=>x.key===f.key);if(!current||!['ready','live'].includes(current.status))throw new Error('Fixture is no longer ready.');
    if(current.match)return d;
    // Save entered venue and schedule together with the match. The event and fixture cannot diverge.
    const patch={date:date.trim()||undefined,time:time.trim()||undefined,ground:ground.trim()||undefined};
    if(!validSchedule(patch))throw new Error('Use YYYY-MM-DD and 24-hour HH:mm.');
    const updated=updateFixture(old,d.matches,f.key,patch);
    const match=createFixtureMatch(updated,d.matches,f.key,batting,new Date().toISOString(),undefined,lineups);
    return {...d,tournaments:d.tournaments.map(x=>x.id===old.id?updated:x),matches:[match,...d.matches]};
   });
   router.push({pathname:'/match/[id]',params:{id:f.matchId}});
  }catch(e){notify({title:'Could not start fixture',detail:e instanceof Error?e.message:String(e),tone:'error'})}finally{lock.current=false;setBusy(false)}
 }
 return <Screen compact><Back title={f.roundLabel+' fixture'}/>
  <Card style={{gap:15}}><View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-around',gap:10}}>{f.teams.map((team,n)=><View key={n} style={{flex:1,alignItems:'center',gap:6}}>{team?<Badge team={team} size={60}/>:<View style={{width:60,height:60,borderRadius:30,backgroundColor:palette.accentSoft}}/>}<Text style={{fontWeight:'800',fontSize:14,color:palette.ink,textAlign:'center'}}>{team?.name??(f.status==='bye'?'Bye':'To be decided')}</Text></View>)}<Text style={{position:'absolute',fontWeight:'800',color:palette.sub}}>VS</Text></View><Body muted>{t.overs} overs · {t.playersPerSide} players per side</Body>{f.score?.result&&<Heading>{f.score.result}</Heading>}{f.reason&&<Body>{f.reason}</Body>}</Card>
  {editable&&f.edit.locked&&<Card><Heading>Schedule locked</Heading><Action label="Unlock schedule" secondary disabled={busy} onPress={()=>void save({date:f.edit.date,time:f.edit.time,ground:f.edit.ground,locked:undefined},'Schedule unlocked','schedule')}/></Card>}
  {editable&&!f.edit.locked&&<Card><Heading>Schedule fixture</Heading><DateField value={date} onChangeText={setDate}/><TimeField value={time} onChangeText={setTime}/><Field label="Venue" placeholder="Cricket ground" value={ground} onChangeText={setGround} maxLength={150}/><Action label="Save fixture details" icon="calendar-outline" secondary disabled={busy} onPress={()=>void save({date:date.trim()||undefined,time:time.trim()||undefined,ground:ground.trim()||undefined},'Fixture scheduled','schedule')}/></Card>}
  {canStart&&!f.match&&<Card>{t.rules&&<PlayingXI teams={f.teams} value={lineups} onChange={setLineups}/>}<Heading>Who bats first?</Heading><View style={{gap:8}}>{([0,1] as const).map(n=><Chip key={n} label={f.teams[n]?.name??'Team '+(n+1)} selected={n===batting} onPress={()=>setBatting(n)}/>)}</View><Body muted>Choose the toss result. Both innings will be scored.</Body><Action label="Start scoring" icon="play-outline" disabled={busy} onPress={()=>void start()}/></Card>}
  {f.match&&<Action label={f.status==='live'||f.status==='ready'?'Open scorecard':'View scorecard'} icon="clipboard-outline" onPress={()=>router.push({pathname:'/match/[id]',params:{id:f.matchId}})}/>}
  {f.status==='waiting'&&<Card><Body muted>Teams are assigned automatically when the qualifying fixtures finish.</Body></Card>}
  {active&&f.status==='tie-break'&&<Card><Heading>Resolve tied knockout match</Heading><Body muted>After your on-field tie-break, select the advancing team. The original scorecard stays tied and its statistics stay unchanged.</Body>{f.teams.map(tm=>tm&&<Chip key={tm.id} label={tm.name} selected={tie===tm.id} onPress={()=>setTie(tm.id)}/>)}<Action label="Record tie-break winner" disabled={!tie||busy||t.archived} onPress={()=>setConfirm('tie')}/></Card>}
  {(canNoResult||canClear)&&<Card><Heading>Match result</Heading><Body muted>{canClear?'This fixture is flagged no result. Clear the marker to continue or restore its scorecard.':'If a fixture is abandoned, mark it as no result. Both squads receive one point; it does not affect NRR.'}</Body><Action label={canClear?'Clear no-result marker':'Mark no result'} secondary disabled={busy} onPress={()=>setConfirm(canClear?'clear':'no-result')}/></Card>}
  {confirm&&<Card style={{backgroundColor:isDark?'#3F1F2E':'#F8E3E9'}}><Heading>Confirm change</Heading><Body>{confirm==='tie'?'Record the selected team as the advancing winner?':confirm==='no-result'?'Mark this fixture no result? Its scorecard will be retained but excluded from tournament runs and wickets.':'Clear the no-result marker?'}</Body><Action label="Confirm" disabled={busy} onPress={()=>void(confirm==='tie'?save({tieWinnerId:tie},'Tie-break recorded','tie'):confirm==='no-result'?save({noResult:true},'No result recorded','no-result'):save({noResult:undefined},'No-result cleared','clear'))}/><Action label="Cancel" secondary onPress={()=>setConfirm(null)}/></Card>}
 </Screen>
}
