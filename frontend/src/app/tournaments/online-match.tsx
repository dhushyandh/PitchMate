import {useRef,useState} from 'react';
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
 return <Board key={session.user.id+':'+id+':'+fixture} id={id} fixture={fixture} token={session.access_token}/>;
}
const same=(a:LiveMatch,b:LiveMatch)=>a.version===b.version&&a.canScore===b.canScore&&a.canUndo===b.canUndo&&a.notice===b.notice;
function Board({id,fixture,token}:{id:string;fixture:string;token:string}){
 const path=fixturePath(id,fixture),resource=useLiveResource<LiveMatch>(path+'/match',token,6500,same),{data}=useData(),{notify}=useFeedback(),[saving,setSaving]=useState(false),[pending,setPending]=useState<Pending|null>(null);const lock=useRef(false),pendingRef=useRef<Pending|null>(null);const snap=resource.value;
 const store=(p:Pending|null)=>{pendingRef.current=p;setPending(p)};
 async function submit(p:Pending){if(lock.current||pendingRef.current!==p)return false;lock.current=true;setSaving(true);try{const value=await api<LiveMatch>(path+p.path,{method:'POST',token,body:p.body});resource.apply(value);store(null);if(p.command){const msg=scoringMessage(p.command,derive(value.match),value.match.config);if(msg&&data.preferences.scoringHighlights)notify(msg);vibrateScoring(p.command,data.preferences)}else notify({title:'Last action undone',tone:'success'});return true}
 catch(e){if(e instanceof ApiHttpError&&e.status>=400&&e.status<500&&![408,429].includes(e.status)){store(null);notify({title:'Update needs review',detail:e.message,tone:'warning'})}else notify({title:'Update not confirmed',detail:'Retry this exact action before scoring another ball.',tone:'warning'});void resource.refresh();return false}finally{lock.current=false;setSaving(false)}}
 async function command(c:Command){const r=resource.current.current;if(!r?.canScore||pendingRef.current||resource.error)return false;const p:Pending={path:'/events',body:{version:r.version,eventId:eventId(),command:c},command:c};store(p);return submit(p)}
 function correct(target:string){const r=resource.current.current;if(!r?.canUndo||pendingRef.current||resource.error||r.match.events.at(-1)?.id!==target)return;const p:Pending={path:'/undo',body:{version:r.version,targetEventId:target}};store(p);void submit(p)}
 if(!snap)return resource.error?<Screen><Back title="Live match"/><Body>{resource.error}</Body><Action label="Retry" onPress={()=>void resource.refresh()}/></Screen>:<Loading/>;
 return <MatchBoard match={snap.match} busy={saving||!!pending||!!resource.error} canScore={snap.canScore} mode="Tournament scorer" posterOrigin="tournament" onCommand={command} onUndo={snap.canUndo?correct:undefined} notice={pending?'Last update not confirmed. Retry the same action before adding another ball.':resource.error?'Connection interrupted. Scoring paused.':snap.notice} syncAction={pending?()=>void submit(pending):resource.error?()=>void resource.refresh():undefined} syncRetrying={saving}/>;
}
