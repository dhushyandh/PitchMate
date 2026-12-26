import {readPending,writePending} from '../../lib/scoring-outbox';
import {useEffect,useRef,useState} from 'react';
import {useLocalSearchParams} from 'expo-router';
import {api,ApiHttpError,useCloud} from '../../lib/cloud';
import {fixturePath,useLiveResource} from '../../lib/live-tournament';
import {useData,id as eventId} from '../../lib/data';
import {MatchBoard} from '../../components/MatchBoard';
import {Action,Back,Body,Loading,Screen} from '../../components/ui';
import {useFeedback} from '../../components/Feedback';
import {scoringMessage,vibrateScoring} from '../../lib/scoring-feedback';
import {derive,type Command} from '../../../../shared/scoring-engine/index';
import type {LiveMatch} from '../../../../shared/live-tournament/types';
type Pending={path:'/events'|'/undo';body:Record<string,unknown>;command?:Command};
export default function OnlineMatch(){
 const {id,fixture}=useLocalSearchParams<{id:string;fixture:string}>(),{session,loading}=useCloud();
 if(loading)return <Loading/>;if(!session)return <Screen><Back title="Live match"/><Body>Sign in to score this fixture.</Body></Screen>;
 return <Board key={session.user.id+':'+id+':'+fixture} id={id} fixture={fixture} token={session.access_token} user={session.user.id}/>;
}
const same=(a:LiveMatch,b:LiveMatch)=>a.version===b.version&&a.canScore===b.canScore&&a.canUndo===b.canUndo&&a.notice===b.notice;
function Board({id,fixture,token,user}:{id:string;fixture:string;token:string;user:string}){
 const path=fixturePath(id,fixture),resource=useLiveResource<LiveMatch>(path+'/match',token,6500,same),{data}=useData(),{notify}=useFeedback(),[saving,setSaving]=useState(false),[pending,setPending]=useState<Pending|null>(null);const lock=useRef(false),pendingRef=useRef<Pending|null>(null);const snap=resource.value;
 const scope='fixture:'+user+':'+id+':'+fixture;
 const [outboxReady,setOutboxReady]=useState(false),[outboxError,setOutboxError]=useState(false);
 useEffect(()=>{let alive=true;readPending<Pending>(scope).then(p=>{if(alive){pendingRef.current=p;setPending(p);setOutboxReady(true)}}).catch(()=>{if(alive)setOutboxError(true)});return()=>{alive=false}},[scope]);
 const store=(p:Pending|null)=>{pendingRef.current=p;setPending(p)};
 async function submit(p:Pending){if(!outboxReady||lock.current||pendingRef.current!==p)return false;lock.current=true;setSaving(true);try{await writePending(scope,p);const value=await api<LiveMatch>(path+p.path,{method:'POST',token,body:p.body});resource.apply(value);await writePending(scope,null);store(null);if(p.command){const msg=scoringMessage(p.command,derive(value.match),value.match.config);if(msg&&data.preferences.scoringHighlights)notify(msg);vibrateScoring(p.command,data.preferences)}else notify({title:'Last action undone',tone:'success'});return true}
 catch(e){if(e instanceof ApiHttpError&&e.status>=400&&e.status<500&&![408,429].includes(e.status)){try{await writePending(scope,null);store(null)}catch{notify({title:'Unable to clear queued action',tone:'warning'});return false}notify({title:'Update needs review',detail:e.message,tone:'warning'})}void resource.refresh();return false}finally{lock.current=false;setSaving(false)}}
 async function command(c:Command){const r=resource.current.current;if(!outboxReady||!r?.canScore||pendingRef.current||resource.error)return false;const p:Pending={path:'/events',body:{version:r.version,eventId:eventId(),command:c},command:c};store(p);return submit(p)}
 function correct(target:string){const r=resource.current.current;if(!outboxReady||!r?.canUndo||pendingRef.current||resource.error||r.match.events.at(-1)?.id!==target)return;const p:Pending={path:'/undo',body:{version:r.version,targetEventId:target}};store(p);void submit(p)}
 const [reconnecting,setReconnecting]=useState(false);
 async function reconnect(){
  setReconnecting(true);
  try{await resource.refresh()}finally{setReconnecting(false)}
 }
 if(!snap)return resource.error?<Screen><Back title="Live match"/><Body>{resource.error}</Body><Action label="Retry" onPress={()=>void resource.refresh()}/></Screen>:<Loading/>;
 const notice=!outboxReady
  ? outboxError?'Unable to read saved updates. Reopen the match.':'Checking saved scoring updates…'
  : !snap.canScore&&!snap.canUndo?snap.notice:undefined;
 return (
  <MatchBoard
   match={snap.match}
   busy={saving||!outboxReady||!!pending||!!resource.error}
   canScore={snap.canScore}
   mode="Tournament scorer"
   posterOrigin="tournament"
   onCommand={command}
   onUndo={snap.canUndo?correct:undefined}
   notice={notice}
   sync={pending
    ? {kind:'update',working:saving,retry:()=>submit(pending),delivery:pending.command?.type==='delivery'}
    : resource.error?{kind:'connection',working:reconnecting,retry:reconnect}:undefined}
  />
 );
}
