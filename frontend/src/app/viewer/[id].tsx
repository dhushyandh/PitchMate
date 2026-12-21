import {useOnPull} from '../../components/Refresh';
import {useCallback,useEffect,useState} from 'react';
import {useLocalSearchParams} from 'expo-router';
import {api,useCloud,type ViewerSnapshot} from '../../lib/cloud';
import {Action,Back,Body,IconButton,Loading,Screen} from '../../components/ui';
import {ScoreSummary,ScorecardDetails} from '../../components/MatchBoard';
import {MatchAnalytics,MatchTabs,type MatchTab} from '../../components/MatchInsights';
import {useVictory,VictoryDialog} from '../../components/Victory';
import {useShareStudio} from '../../lib/share-studio';
export default function Viewer(){const {id}=useLocalSearchParams<{id:string}>();const {viewerCredential}=useCloud();const credential=viewerCredential(id);const [snap,setSnap]=useState<ViewerSnapshot|null>(null),[error,setError]=useState(''),[tab,setTab]=useState<MatchTab>('Scorecard');
 const refresh=useCallback(async()=>{if(!credential)return;try{const r=await api<ViewerSnapshot>('/public/matches/'+encodeURIComponent(id),{viewerCredential:credential});setSnap(old=>!old||r.version>=old.version?r:old);setError('')}catch(e){setError(String(e))}},[id,credential]);
 useOnPull(refresh);
 useEffect(()=>{const first=setTimeout(()=>void refresh(),0);const tick=setInterval(()=>void refresh(),5000);return()=>{clearTimeout(first);clearInterval(tick)}},[refresh]);
 if(!credential)return <Screen><Back title="Viewer"/><Body>Open the invitation again to follow this match.</Body></Screen>;
 if(!snap)return error?<Screen><Back title="Viewer"/><Body>{error}</Body></Screen>:<Loading/>;
 return <ViewerBoard snap={snap} error={error} tab={tab} setTab={setTab}/>
}
function ViewerBoard({snap,error,tab,setTab}:{snap:ViewerSnapshot;error:string;tab:MatchTab;setTab:(tab:MatchTab)=>void}){
 const victory=useVictory(snap.matchId,snap.scorecard.phase);const studio=useShareStudio();
 const cfg={id:snap.matchId,teams:[{id:'0',name:snap.teams[0].name,players:[]},{id:'1',name:snap.teams[1].name,players:[]}] as [{id:string;name:string;players:string[]},{id:string;name:string;players:string[]}],overs:snap.overs,playersPerSide:11,battingFirst:0 as const,ground:snap.ground,createdAt:''};
 const share=()=>studio.open({config:cfg,state:snap.scorecard,origin:'shared',verified:snap.verified});
 return <><Screen compact><Back title={cfg.teams[0].name+' vs '+cfg.teams[1].name} right={snap.scorecard.innings.length?<IconButton icon="share-social-outline" label="Share scorecard image" onPress={share}/>:undefined}/><ScoreSummary match={{config:cfg}} state={snap.scorecard} mode="Viewer" onCelebrate={snap.scorecard.phase==='completed'?victory.open:undefined}/>{error&&<Body muted>Connection unavailable · showing last score</Body>}<MatchTabs tabs={['Scorecard','Analytics']} selected={tab} onChange={setTab}/>{tab==='Analytics'?<MatchAnalytics state={snap.scorecard} config={cfg}/>:<ScorecardDetails state={snap.scorecard} config={cfg}/>}{snap.verified&&<Body>Verified result</Body>}{!!snap.scorecard.innings.length&&<Action label="Share scorecard image" icon="share-social-outline" onPress={share} secondary/>}</Screen><VictoryDialog config={cfg} state={snap.scorecard} visible={victory.visible} onClose={()=>{victory.close();setTab('Scorecard')}} onShare={share}/></>
}
