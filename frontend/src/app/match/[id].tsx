import {canEditLocalMatch} from '../../lib/tournament-access';
import {useMemo,useRef,useState} from 'react';
import {useLocalSearchParams} from 'expo-router';
import {append,derive,undo,type Command} from '../../../../shared/scoring-engine/index';
import {fixtureAccess} from '../../../../shared/tournament/index';
import {useData,id as eventId} from '../../lib/data';
import {Back,Body,Loading,Screen} from '../../components/ui';
import {MatchBoard} from '../../components/MatchBoard';
import {useFeedback} from '../../components/Feedback';
import {scoringMessage,vibrateScoring} from '../../lib/scoring-feedback';
export default function MatchScreen(){
 const {id,mode}=useLocalSearchParams<{id:string;mode?:string}>();const {data,ready,error,commit,actor}=useData();
 const viewer=mode==='viewer'||!canEditLocalMatch(data,id,actor);
 const m=data.matches.find(x=>x.config.id===id);const [busy,setBusy]=useState(false),lock=useRef(false);
 const {notify}=useFeedback();
 const access=useMemo(()=>viewer
  ? {blocked:true,undoBlocked:true,reason:'Read-only scorecard'}
  : fixtureAccess(data.tournaments,data.matches,id),[viewer,data.tournaments,data.matches,id]);
 if(error)return <Screen><Body>{error}</Body></Screen>;if(!ready)return <Loading/>;if(!m)return <Screen><Back title="Match"/><Body>Match not found.</Body></Screen>;
 async function command(c:Command){
  if(viewer||lock.current)return false;lock.current=true;setBusy(true);
  try {
   const updated:{message?:ReturnType<typeof scoringMessage>}={};
   await commit(d=>({...d,matches:d.matches.map(x=>{
    if(x.config.id!==id)return x;
    const access=fixtureAccess(d.tournaments,d.matches,id);if(access.blocked)throw new Error(access.reason);
    const next=append(x,c,eventId(),new Date().toISOString());
    updated.message=scoringMessage(c,derive(next),next.config);return next;
   })}));
   if(updated.message&&data.preferences.scoringHighlights)notify(updated.message);
   vibrateScoring(c,data.preferences);
   return true;
  }catch(e){notify({title:'Scoring not saved',detail:e instanceof Error?e.message:String(e),tone:'error'});return false}
  finally{lock.current=false;setBusy(false)}
 }
 async function resetLast(targetEventId:string){
  if(viewer||lock.current)return;lock.current=true;setBusy(true);
  try{await commit(d=>{const access=fixtureAccess(d.tournaments,d.matches,id);if(access.undoBlocked)throw new Error(access.reason);return {...d,matches:d.matches.map(x=>x.config.id===id?(x.events.at(-1)?.id===targetEventId?undo(x):(()=>{throw new Error('Last action changed. Review the scorecard.')})()):x)}});notify({title:'Last action undone',detail:'The scorecard has been recalculated.',tone:'info',icon:'arrow-undo-outline'})}
  catch(e){notify({title:'Undo failed',detail:String(e),tone:'error'})}
  finally{lock.current=false;setBusy(false)}
 }
 return <MatchBoard key={viewer?"viewer":"scorer"} match={m} busy={busy} canScore={!access.blocked&&derive(m).phase!=='completed'} mode={viewer?"Viewer":"Local scorer"} notice={access.reason} onCommand={command} onUndo={access.undoBlocked?undefined:target=>void resetLast(target)}/>
}
