import {useMemo,useState} from 'react';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ActivityIndicator,Modal,Pressable,Text,View,useWindowDimensions} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {LinearGradient} from 'expo-linear-gradient';
import {derive,oversText,pendingSelection,runRate,recordedTotal,type Command,type Dismissal,type Extra,type Innings,type Match,type MatchConfig,type ScoreState} from '../../../shared/scoring-engine/index';
import {Action,Back,Badge,Body,Card,Chip,Field,Heading,IconButton,Screen,s} from './ui';
import {InningsPicker,MatchAnalytics,MatchTabs,OverHistory,type MatchTab} from './MatchInsights';
import {PlayerPickerField} from './PlayerPickerModal';
import {ScoringPromptSheet} from './ScoringPromptSheet';
import {useVictory,VictoryDialog} from './Victory';
import {PlayerOfTheMatchCard} from './PlayerOfTheMatchCard';
import {PlayerAvatar} from './PlayerAvatar';
import {useFeedback} from './Feedback';
import {useShareStudio} from '../lib/share-studio';
import {useTheme} from '../lib/theme';
import {useData} from '../lib/data';
export function PlayerField({label,value,onChange,names}:{label:string;value:string;onChange:(v:string)=>void;names:string[]}){const options=names.filter(n=>n.toLowerCase().includes(value.toLowerCase())&&n!==value).slice(0,5);return <View style={{gap:7}}><Field label={label} value={value} onChangeText={onChange} placeholder="Search or enter name"/>{options.map(n=><Chip key={n} label={n} selected={false} onPress={()=>onChange(n)}/>)}</View>}
export function ScoreTable({
 i,
 team,
 compact=false,
 onReplaceBatter,
 onChangeBowler
}:{
 i:Innings;
 team?:MatchConfig['teams'][number];
 compact?:boolean;
 onReplaceBatter?:(role:'striker'|'nonStriker',name:string)=>void;
 onChangeBowler?:(name:string)=>void;
}){
 const {palette}=useTheme();
 const sm={fontSize:12,fontWeight:'600' as const,color:palette.sub};
 const cl={fontSize:14,fontWeight:'600' as const,color:palette.ink,textAlign:'right' as const,width:32};
 const bats=compact?i.batters.filter(b=>b.name===i.striker||b.name===i.nonStriker):i.batters;
 const bowls=compact?i.bowlers.filter(b=>b.name===i.bowler||(!i.bowler&&b.name===i.lastBowler)):i.bowlers;
 return <Card style={{padding:12,gap:compact?7:9}}><View style={[s.row,{gap:3}]}><Text style={{...sm,flex:1}}>Batting</Text>{['R','B','4s','6s','SR'].map(x=><Text key={x} style={{...cl,...sm,width:x==='SR'?48:28}}>{x}</Text>)}</View>{bats.map((b,idx)=>{
  const role:'striker'|'nonStriker'|null=b.name===i.striker?'striker':b.name===i.nonStriker?'nonStriker':null;
  const canTap=!!onReplaceBatter&&!!role&&!i.vacancy;
  const nameRow=(
   <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
    <PlayerAvatar name={b.name} size={compact?28:32}/>
    <View style={{flex:1,minWidth:0,gap:1}}>
     <View style={{flexDirection:'row',alignItems:'center',gap:4}}>
      <Text style={{fontSize:13,fontWeight:'700',color:palette.ink,flexShrink:1}} numberOfLines={1}>{b.name}{b.name===i.striker?' *':''}</Text>
      {([['C',team?.captain],['WK',team?.keeper]] as const).map(([tag,name])=>name===b.name?<Text key={tag} style={{fontSize:9.5,fontWeight:'800',color:'white',backgroundColor:tag==='C'?'#6634AA':'#036E70',paddingHorizontal:5,paddingVertical:1,borderRadius:8,overflow:'hidden'}}>{tag}</Text>:null)}
      {canTap&&<Ionicons name="swap-horizontal-outline" size={13} color={palette.accent}/>}
     </View>
     {!compact&&<Text style={{...sm,fontSize:11}} numberOfLines={1}>{b.dismissal||(b.retiredHurt?'retired hurt':'not out')}</Text>}
    </View>
   </View>
  );
  return <View key={b.name} style={[s.row,{gap:3,paddingTop:idx===0?0:compact?2:5,borderTopWidth:idx===0||compact?0:1,borderTopColor:palette.divider}]}><View style={{flex:1,minWidth:0}}>{canTap?<Pressable accessibilityRole="button" accessibilityLabel={`Replace ${b.name} (retired hurt)`} onPress={()=>onReplaceBatter(role,b.name)} style={({pressed})=>({opacity:pressed?0.6:1,paddingVertical:2})}>{nameRow}</Pressable>:nameRow}</View>{[b.runs,b.balls,b.fours,b.sixes,b.balls?(b.runs*100/b.balls).toFixed(1):'0.0'].map((v,n)=><Text key={n} style={{...cl,width:n===4?48:28,fontVariant:['tabular-nums']}}>{v}</Text>)}</View>;
 })}<View style={{height:1,backgroundColor:palette.divider,marginVertical:2}}/><View style={[s.row,{gap:3}]}><Text style={{...sm,flex:1}}>Bowling</Text>{['O','R','W','Econ'].map(x=><Text key={x} style={{...cl,...sm,width:x==='Econ'?48:38}}>{x}</Text>)}</View>{bowls.map((b,idx)=>{
  const canTap=!!onChangeBowler&&b.name===i.bowler;
  const bowlRow=(
   <View style={{flexDirection:'row',alignItems:'center',gap:8,flex:1,minWidth:0}}>
    <PlayerAvatar name={b.name} size={compact?28:32}/>
    <Text style={{fontSize:13,fontWeight:'700',color:palette.ink,flexShrink:1}} numberOfLines={1}>{b.name}</Text>
    {canTap&&<Ionicons name="swap-horizontal-outline" size={13} color={palette.accent}/>}
   </View>
  );
  return <View key={b.name} style={[s.row,{gap:3,paddingTop:idx===0?0:compact?2:5,borderTopWidth:idx===0||compact?0:1,borderTopColor:palette.divider}]}>{canTap?<Pressable accessibilityRole="button" accessibilityLabel={`Change bowler ${b.name}`} onPress={()=>onChangeBowler(b.name)} style={({pressed})=>({flex:1,minWidth:0,opacity:pressed?0.6:1,paddingVertical:2})}>{bowlRow}</Pressable>:bowlRow}{[oversText(b.balls),b.runs,b.wickets,runRate(b.runs,b.balls)].map((v,n)=><Text key={n} style={{...cl,width:n===3?48:38,fontVariant:['tabular-nums']}}>{v}</Text>)}</View>;
 })}{!compact&&<View style={s.between}><Text style={sm}>Extras</Text><Text style={[s.label,{color:palette.ink}]}>{Object.values(i.extras).reduce((a,b)=>a+b,0)}</Text></View>}</Card>
}
export function ScorecardDetails({state,config}:{state:ScoreState;config:MatchConfig}){
 const {palette}=useTheme();
 const [selected,setSelected]=useState<number|null>(null);
 const index=Math.min(selected??state.innings.length-1,state.innings.length-1),i=state.innings[index];
 if(!i)return <Card><Text style={{fontSize:12,fontWeight:'600',color:palette.sub}}>No innings yet.</Text></Card>;
 return <View style={{gap:12}}><InningsPicker state={state} config={config} selected={index} onChange={setSelected}/><ScoreTable i={i} team={config.teams[i.batting]}/><OverHistory key={index} innings={i}/></View>
}
export function RecentBalls({i}:{i:Innings}){
 const {palette,isDark}=useTheme();
 const sm={fontSize:12,fontWeight:'600' as const,color:palette.sub};
 const currentOver=Math.floor(i.balls/6)+1;
 const hasHistory=Array.isArray(i.history)&&i.history.length>0;
 const thisOver=hasHistory?i.history.filter(d=>d.over===currentOver):[];
 const overRuns=thisOver.reduce((sum,d)=>sum+d.runs,0);
 return (
  <Card style={{padding:11,gap:8}}>
   <View style={s.between}>
    <View style={{gap:1}}>
     <Text style={{fontSize:12.5,fontWeight:'700',color:palette.ink}}>This over</Text>
     <Text style={{fontSize:11,fontWeight:'600',color:palette.sub}}>
      Over {currentOver}{thisOver.length?` · ${overRuns} ${overRuns===1?'run':'runs'}`:''}
     </Text>
    </View>
    <View style={{flexDirection:'row',gap:5,flexWrap:'wrap',flex:1,justifyContent:'flex-end',alignItems:'center'}}>
     {thisOver.length?thisOver.map(d=>{
      const isBoundary=!d.extra&&(d.batRuns===4||d.batRuns===6);
      const bg=d.dismissal
       ?(isDark?'#572135':'#FBD9E3')
       :d.extra
        ?(isDark?'#4A3519':'#F6E2BE')
        :isBoundary
         ?(isDark?'#492B72':'#D8B7FA')
         :palette.chipBg;
      const fg=d.dismissal
       ?(isDark?'#FF9BB4':'#A52343')
       :d.extra
        ?(isDark?'#FCD085':'#875717')
        :isBoundary
         ?(isDark?'#E6CEFF':'#5B2D96')
         :palette.ink;
      return (
       <View
        key={d.number}
        style={{
         backgroundColor:bg,
         minWidth:30,
         height:30,
         borderRadius:15,
         paddingHorizontal:6,
         alignItems:'center',
         justifyContent:'center'
        }}
       >
        <Text style={{fontSize:11,fontWeight:'800',color:fg}}>{d.label}</Text>
       </View>
      );
     }):<Text style={sm}>{i.balls===0?'No deliveries':'New over'}</Text>}
    </View>
   </View>
  </Card>
 );
}
export function ScoreSummary({match,state,mode,compact=false,onCelebrate}:{match:Pick<Match,'config'>;state:ScoreState;mode:string;compact?:boolean;onCelebrate?:()=>void}){
 const {palette,isDark}=useTheme();
 const sm={fontSize:12,fontWeight:'600' as const,color:palette.sub};
 const i=state.innings.at(-1),cfg=match.config;
 const status=state.phase==='completed'?'Completed':state.phase==='setup'?'Ready':state.phase==='innings-break'?'Innings break':'Live';
 return <View style={{borderRadius:29,borderWidth:1,borderColor:palette.cardBorder,overflow:'hidden',backgroundColor:palette.card}}>
 <LinearGradient colors={palette.cardGradient} start={{x:0,y:0}} end={{x:1,y:1}} style={{padding:compact?10:15,gap:compact?5:13}}>
 <View style={s.between}><View style={{borderRadius:18,backgroundColor:palette.circleBg,paddingHorizontal:9,paddingVertical:compact?4:6,flexDirection:'row',alignItems:'center',gap:5}}><View style={{height:7,width:7,borderRadius:4,backgroundColor:state.phase==='scoring'?palette.green:palette.accent}}/><Text style={{fontSize:11.5,fontWeight:'700',color:state.phase==='scoring'?palette.green:palette.sub}}>{status}</Text></View><Text style={sm}>{mode} · {cfg.overs} ov</Text></View>
 <View style={s.row}>{cfg.teams.map((team,side)=>{const inn=state.innings.find(x=>x.batting===side);const total=recordedTotal(state,cfg,side as 0|1);const active=i?.batting===side&&state.phase==='scoring';return <View key={team.id} style={{flex:1,alignItems:'center',gap:compact?2:5}}><Badge team={team} size={compact?34:52}/><Text style={{fontSize:compact?12:13,fontWeight:'700',color:palette.ink}} numberOfLines={1}>{team.name}</Text><Text style={{fontSize:compact?24:inn?33:30,fontWeight:'700',letterSpacing:-1.2,color:active?palette.ink:palette.sub}}>{inn?`${inn.runs}/${inn.wickets}`:total??'—'}</Text><Text style={{fontSize:compact?11:12,color:palette.sub}}>{inn?oversText(inn.balls)+' overs':total!==undefined?'Total only':cfg.battingOnly?'Not recorded':'Yet to bat'}</Text>{active&&<View style={{width:24,height:3,borderRadius:2,backgroundColor:palette.accent}}/>}</View>})}</View>
 {state.result&&<View style={{gap:8}}><Text style={{fontSize:14,fontWeight:'700',color:palette.green,textAlign:'center'}}>{state.result}</Text>{onCelebrate&&<Pressable accessibilityRole="button" accessibilityLabel="Replay celebration" onPress={onCelebrate} style={{alignSelf:'center',flexDirection:'row',alignItems:'center',gap:6,borderRadius:18,paddingVertical:9,paddingHorizontal:13,backgroundColor:palette.circleBg,borderWidth:1,borderColor:palette.cardBorder}}><Ionicons name="trophy-outline" color={palette.accent} size={16}/><Text style={{fontSize:12,fontWeight:'700',color:palette.accent}}>Match result</Text><Ionicons name="chevron-forward" size={13} color={palette.accent}/></Pressable>}</View>}
 {state.target!==undefined&&<View style={{backgroundColor:isDark?'#301E4A':'#F0DFF9B0',padding:compact?7:10,borderRadius:14}}><Text style={{fontSize:compact?12:13,fontWeight:'700',color:palette.accent,textAlign:'center'}}>Target {state.target}{i&&state.phase==='scoring'?` · Need ${Math.max(0,state.target-i.runs)} from ${cfg.overs*6-i.balls} balls`:''}</Text>{i&&state.phase==='scoring'&&<Text style={{fontSize:11,color:palette.sub,textAlign:'center',marginTop:2}}>Required rate {cfg.overs*6>i.balls?(Math.max(0,state.target-i.runs)*6/(cfg.overs*6-i.balls)).toFixed(2):'—'}</Text>}</View>}
 {state.phase==='scoring'&&i&&<><View style={{height:1,backgroundColor:palette.divider}}/><View style={s.between}><View style={{flexDirection:'row',alignItems:'baseline',gap:6}}><Text style={sm}>CRR</Text><Text style={{fontSize:compact?15:18,fontWeight:'700',color:palette.ink}}>{runRate(i.runs,i.balls)}</Text></View><View style={{flex:1,maxWidth:158,gap:3}}><Text style={{...sm,fontSize:11,textAlign:'right'}}>{i.balls} / {cfg.overs*6} balls</Text><View style={{height:5,borderRadius:4,backgroundColor:isDark?'#33224A':'#E4D3F3',overflow:'hidden'}}><LinearGradient colors={['#925ACB','#C77CDD']} start={{x:0,y:0}} end={{x:1,y:0}} style={{width:`${Math.min(100,i.balls/(cfg.overs*6)*100)}%`,height:5}}/></View></View></View></>}
 </LinearGradient></View>
}
type ScoreSync =
 | {kind:'update'; working:boolean; retry:()=>Promise<boolean>; delivery:boolean}
 | {kind:'connection'; working:boolean; retry:()=>Promise<void>};

function SyncStatus({sync,onSaved}:{sync:ScoreSync;onSaved:()=>void}){
 const {palette,isDark}=useTheme();
 const reconnect=sync.kind==='connection';
 if(sync.working){
  return (
   <View style={{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,minHeight:20}}>
    <ActivityIndicator size="small" color={palette.accent}/>
    <Text style={{fontSize:12,fontWeight:'700',color:palette.ink}}>
     {reconnect?'Reconnecting…':'Saving…'}
    </Text>
   </View>
  );
 }
 const message=reconnect?'Connection lost':'Update unconfirmed';
 const action=reconnect?'Reconnect':'Retry';
 return (
  <Pressable
   accessibilityRole="button"
   accessibilityLabel={message+'. '+action}
   accessibilityHint={reconnect?'Refreshes the match score':'Resends the same update without scoring twice'}
   accessibilityLiveRegion="polite"
   onPress={async()=>{
    if(sync.kind==='connection') return sync.retry();
    if(await sync.retry() && sync.delivery) onSaved();
   }}
   style={({pressed})=>({
    flexDirection:'row',alignItems:'center',gap:8,minHeight:48,paddingHorizontal:12,
    borderRadius:14,backgroundColor:palette.accentSoft,opacity:pressed?0.75:1
   })}
  >
   <Ionicons name="cloud-offline-outline" size={18} color={palette.ink}/>
   <Text style={{flex:1,fontSize:13,fontWeight:'600',color:palette.ink}}>{message}</Text>
   <Ionicons name="refresh" size={17} color={isDark?'#DCC2FF':palette.accent}/>
   <Text style={{fontSize:14,fontWeight:'800',color:isDark?'#DCC2FF':palette.accent}}>{action}</Text>
  </Pressable>
 );
}

const extraLabels:Record<Extra,string>={'wide':'Wide','no-ball':'No-ball','bye':'Bye','leg-bye':'Leg-bye'};
function ExtraKeys({selected,disabled,onChange}:{
 selected:Extra|null;disabled:boolean;onChange:(value:Extra|null)=>void;
}){
 const {palette,isDark}=useTheme();
 const {width,fontScale}=useWindowDimensions();
 const twoRows=width<350 || fontScale>1.2;
 return (
  <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
   {(['wide','no-ball','bye','leg-bye'] as const).map(value=>{
    const chosen=selected===value;
    return (
     <Pressable
      key={value}
      accessibilityRole="button"
      accessibilityState={{selected:chosen,disabled}}
      accessibilityHint={chosen?'Tap to clear this extra':'Select this extra, then choose runs'}
      disabled={disabled}
      onPress={()=>onChange(chosen?null:value)}
      style={({pressed})=>({
       flexBasis:twoRows?'45%':'21%',flexGrow:1,minHeight:48,paddingVertical:6,
       justifyContent:'center',alignItems:'center',borderRadius:13,borderWidth:1,
       borderColor:chosen?palette.accent:palette.divider,
       backgroundColor:chosen?palette.accent:pressed?palette.accentSoft:palette.secondaryBg,
       opacity:disabled?0.65:pressed?0.78:1
      })}
     >
      <Text style={{fontSize:14,fontWeight:'700',textAlign:'center',color:chosen?(isDark?'#190F29':'#FFFFFF'):palette.ink}}>
       {extraLabels[value]}
      </Text>
     </Pressable>
    );
   })}
  </View>
 );
}

type Props={posterOrigin?:'local'|'shared'|'tournament';match:Match;busy:boolean;canScore:boolean;mode:string;onCommand:(c:Command)=>Promise<boolean>;onUndo?:(targetEventId:string)=>void;correctionCount?:number;sync?:ScoreSync;onInvite?:()=>void;onConfirmInnings?:()=>void;onFallback?:()=>void;onConfirmResult?:()=>void;firstInningsConfirmed?:boolean;confirmed?:boolean;verified?:boolean;notice?:string;activeScorerTeam?:string;representatives?:[boolean,boolean];autoCelebration?:boolean};
export function MatchBoard({posterOrigin,match,busy,canScore,mode,onCommand,onUndo,correctionCount,sync,onInvite,onConfirmInnings,onFallback,onConfirmResult,firstInningsConfirmed,confirmed,verified,notice,activeScorerTeam,representatives,autoCelebration=true}:Props){
 const {palette,isDark}=useTheme();
 const {data:localData}=useData();
 const [dismissedKey,setDismissedKey]=useState<string|null>(null);
 const small={fontSize:12,fontWeight:'600' as const,color:palette.sub};
 const state=useMemo(()=>derive(match),[match]),i=state.innings.at(-1),cfg=match.config,bat=cfg.teams[state.batting],bowl=cfg.teams[1-state.batting];const scoring=state.phase==='scoring';
 const [striker,setStriker]=useState(''),[nonStriker,setNonStriker]=useState(''),[bowler,setBowler]=useState(''),[next,setNext]=useState(''),[tab,setTab]=useState<MatchTab>('Scoring'),[extra,setExtra]=useState<Extra|null>(null),[wicket,setWicket]=useState(false);
 const [runOutMode,setRunOutMode]=useState(false),[runOutRuns,setRunOutRuns]=useState(0),[runOutBatter,setRunOutBatter]=useState(''),[crossed,setCrossed]=useState(false),[opponentTotal,setOpponentTotal]=useState('');
 const [undoTarget,setUndoTarget]=useState<string|null>(null);
 const [retiring,setRetiring]=useState<{role:'striker'|'nonStriker';name:string}|null>(null);
 const [changingBowler,setChangingBowler]=useState<string|null>(null);
 const [replacementName,setReplacementName]=useState('');const askUndo=()=>setUndoTarget(match.events.at(-1)?.id??null);const {notify}=useFeedback();
 const previousBowler=!!i?.lastBowler&&next.trim().toLocaleLowerCase()===i.lastBowler.trim().toLocaleLowerCase();
 async function confirmBowler(){if(previousBowler){notify({title:'Choose another bowler',detail:i?.lastBowler+' bowled the previous over.',tone:'warning'});return}if(await onCommand({type:'new-bowler',name:next}))setNext('')}
 const victory=useVictory(cfg.id,state.phase,autoCelebration);
 const studio=useShareStudio();const onShare=state.innings.length?()=>studio.open({config:cfg,state,origin:posterOrigin??(onInvite?'shared':'local'),verified}):undefined;
 const setup=canScore&&(state.phase==='setup'||(state.phase==='innings-break'&&!cfg.battingOnly&&(!onConfirmInnings||firstInningsConfirmed)));
 const showScoring=canScore&&(scoring||setup);
 const tabs:MatchTab[]=showScoring?['Scoring','Scorecard','Analytics']:['Scorecard','Analytics'];
 const selectedTab=tabs.includes(tab)?tab:'Scorecard';
 const {height,width,fontScale}=useWindowDimensions();
 const {top,bottom}=useSafeAreaInsets();
 // Keep the keypad reachable without squeezing the score into a tiny viewport.
 const inlineKeys=height-top-bottom<680 || width<350 || fontScale>1.2;
 const active=canScore&&scoring&&selectedTab==='Scoring';
 const needSelection=active?pendingSelection(state):null;
 const selectionKey=needSelection?`${match.events.at(-1)?.id??'init'}:${needSelection}`:null;
 const promptVisible=!!needSelection&&!!selectionKey&&dismissedKey!==selectionKey;
 const blocked=busy||!i?.striker||!i.nonStriker||!i.bowler||!!i.vacancy;
 async function start(){if(await onCommand({type:'start',striker,nonStriker,bowler})){setStriker('');setNonStriker('');setBowler('');setTab('Scoring')}}
 function clearDelivery(){
  setExtra(null);setWicket(false);setRunOutMode(false);setRunOutRuns(0);setRunOutBatter('');setCrossed(false);
 }
 async function delivery(runs:number){
  if(await onCommand({type:'delivery',runs,...(extra?{extra}:{})}))clearDelivery();
 }
 async function dismiss(dismissal:Dismissal){
  if(dismissal==='run-out'){setRunOutRuns(0);setRunOutBatter(i?.striker??'');setCrossed(false);setRunOutMode(true);return}
  if(await onCommand({type:'delivery',runs:0,dismissal}))clearDelivery();
 }
 async function confirmRunOut(){
  const ok=await onCommand({type:'delivery',runs:runOutRuns,dismissal:'run-out',dismissedBatter:runOutBatter,crossed,...(extra?{extra}:{})});
  if(ok)clearDelivery();
 }
 // Reuse the keypad heading while saving so every ball leaves the keys in place.
 const syncStatus=sync?<SyncStatus sync={sync} onSaved={clearDelivery}/>:null;
 const footer=active&&i&&!i.vacancy&&i.bowler?<Card style={{padding:9,gap:6,backgroundColor:isDark?'#1D132B':'#FCF7FD',borderColor:palette.cardBorder,borderRadius:22}}>
  {syncStatus}
  {wicket?(runOutMode?<><View style={s.between}><Heading>Run-out details</Heading><Text style={small}>{runOutRuns?`${runOutRuns}+W`:'W'}</Text></View><Text style={small}>Runs completed before run-out</Text><View style={{flexDirection:'row',gap:6}}>{[0,1,2,3,4,5,6].map(r=><Pressable key={r} accessibilityRole="button" onPress={()=>setRunOutRuns(r)} style={{flex:1,minHeight:38,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:runOutRuns===r?palette.accent:palette.chipBg}}><Text style={{fontSize:15,fontWeight:'800',color:runOutRuns===r?'white':palette.ink}}>{r}</Text></Pressable>)}</View><Text style={small}>Batter out</Text><View style={{flexDirection:'row',gap:6}}>{([i.striker,i.nonStriker].filter((n):n is string=>!!n)).map(labelName=><Pressable key={labelName} accessibilityRole="button" onPress={()=>setRunOutBatter(labelName)} style={{flex:1,minHeight:36,borderRadius:12,paddingHorizontal:8,alignItems:'center',justifyContent:'center',backgroundColor:runOutBatter===labelName?'#A52343':palette.chipBg}}><Text numberOfLines={1} style={{fontSize:13,fontWeight:'700',color:runOutBatter===labelName?'white':palette.ink}}>{labelName}</Text></Pressable>)}</View><Chip label="Crossed on unfinished run" selected={crossed} onPress={()=>setCrossed(v=>!v)}/>{extra&&<Text style={small}>Extra: {extra} · enter completed runs only</Text>}<View style={s.row}><View style={{flex:1}}><Action label="Back" secondary onPress={()=>setRunOutMode(false)}/></View><View style={{flex:1}}><Action label="Record run-out" disabled={busy||!runOutBatter} onPress={()=>void confirmRunOut()}/></View></View></>:<><Heading>Dismissal</Heading><View style={[s.row,{flexWrap:'wrap',gap:6}]}>{(['bowled','caught','lbw','run-out','stumped','hit-wicket'] as const).filter(d=>!extra||d==='run-out').map(d=><Chip key={d} label={d} selected={false} onPress={()=>void dismiss(d)}/>)}</View><Action label="Cancel wicket" secondary onPress={()=>{setWicket(false);setRunOutMode(false)}}/></>):<>
  {!syncStatus&&(
   <View style={[s.between,{minHeight:20,gap:8}]}>
    <Text style={small}>
     {extra==='wide'?'Wide +1 · Add runs':extra==='no-ball'?'No-ball +1 · Bat runs':extra?extraLabels[extra]+' runs':'Add runs'}
    </Text>
    <Text style={[small,{flexShrink:1}]} numberOfLines={1}>{i.striker} on strike</Text>
   </View>
  )}
  <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{[0,1,2,3,4,5,6,'W'].map(n=><Pressable key={n} accessibilityRole="button" accessibilityLabel={n==='W'?'Wicket':'Score '+n+' runs'} disabled={blocked} onPress={()=>n==='W'?setWicket(true):void delivery(n as number)} style={({pressed})=>({width:'23%',flexGrow:1,minHeight:39,backgroundColor:n==='W'?(isDark?'#4E1E31':'#F8D4DF'):n===4||n===6?'#9560C9':palette.chipBg,borderRadius:13,alignItems:'center',justifyContent:'center',opacity:blocked?0.5:pressed?0.72:1,transform:[{scale:pressed?0.96:1}]})}><Text style={{fontSize:20,fontWeight:'800',color:n==='W'?(isDark?'#FF9AB4':'#A52343'):n===4||n===6?'white':palette.ink}}>{n}</Text></Pressable>)}</View>
  <ExtraKeys selected={extra} disabled={blocked} onChange={setExtra}/>
 </>}
 <View style={{flexDirection:'row',gap:6}}>{onUndo&&<Pressable accessibilityRole="button" accessibilityLabel="Undo" disabled={busy||!match.events.length} onPress={askUndo} style={({pressed})=>({flex:1,minHeight:38,borderRadius:13,borderWidth:1,borderColor:palette.secondaryBorder,backgroundColor:palette.secondaryBg,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,opacity:busy||!match.events.length?0.45:pressed?0.75:1})}><Ionicons name="arrow-undo-outline" size={16} color={palette.ink}/><Text style={{fontSize:13,fontWeight:'700',color:palette.ink}}>Undo</Text></Pressable>}<Pressable accessibilityRole="button" accessibilityLabel="Swap strike" disabled={blocked||wicket} onPress={()=>void onCommand({type:'swap'})} style={({pressed})=>({flex:1,minHeight:38,borderRadius:13,borderWidth:1,borderColor:palette.secondaryBorder,backgroundColor:palette.secondaryBg,alignItems:'center',justifyContent:'center',opacity:blocked||wicket?0.45:pressed?0.75:1})}><Text style={{fontSize:13,fontWeight:'700',color:palette.ink}}>Swap strike</Text></Pressable></View></Card>:undefined;
 // Keep the live table above the keypad. Only routine connection details
 // move below the over log. Sync failures and pending updates stay up top.
 const deferAccess = active && !!i && !!representatives && !notice;
 const accessPanel = posterOrigin==='tournament' ? (
  notice?<Text style={[small,{paddingHorizontal:6}]}>{notice}</Text>:null
 ) : (notice||representatives)&&(
  <View
   style={{
    backgroundColor:palette.card,
    borderColor:palette.cardBorder,
    borderWidth:1,
    borderRadius:18,
    paddingHorizontal:12,
    paddingVertical:10,
    gap:7,
   }}
  >
   <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
    <View
     style={{
      width:28,
      height:28,
      borderRadius:10,
      backgroundColor:canScore||verified?(isDark?'#173B2A':'#DFF3E8'):palette.accentSoft,
      alignItems:'center',
      justifyContent:'center',
      flexShrink:0,
     }}
    >
     <Ionicons name={canScore?'create-outline':verified?'shield-checkmark-outline':'eye-outline'} size={15} color={canScore||verified?palette.green:palette.accent}/>
    </View>
    <Text style={{flex:1,minWidth:0,fontWeight:'800',color:palette.ink,fontSize:13}} numberOfLines={1}>
     {activeScorerTeam?`${activeScorerTeam} scoring`:mode}
    </Text>
    <View
     style={{
      flexShrink:0,
      paddingHorizontal:8,
      paddingVertical:3,
      borderRadius:9,
      backgroundColor:canScore||verified?(isDark?'#173B2A':'#DFF3E8'):palette.chipBg,
      borderWidth:1,
      borderColor:canScore||verified?(isDark?'#276749':'#B7E4CC'):palette.cardBorder,
     }}
    >
     <Text style={{fontSize:10.5,fontWeight:'800',color:canScore||verified?palette.green:palette.sub}}>
      {canScore?'Active':verified?'Verified':state.phase==='completed'?'Final':'Read-only'}
     </Text>
    </View>
   </View>
   {!!notice&&notice!=='You have read-only access for now.'&&(
    <Text style={{fontSize:12,color:palette.sub,lineHeight:16}} numberOfLines={2}>{notice}</Text>
   )}
   {representatives&&(
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
     {cfg.teams.map((t,n)=>{
      const joined=representatives[n];
      return (
       <View
        key={t.id}
        style={{
         flexDirection:'row',
         alignItems:'center',
         gap:4,
         paddingHorizontal:8,
         paddingVertical:4,
         borderRadius:10,
         backgroundColor:joined?(isDark?'#152E23':'#EEF9F3'):palette.chipBg,
         borderWidth:1,
         borderColor:joined?(isDark?'#276749':'#CBEBD9'):palette.cardBorder,
         maxWidth:'48%',
        }}
       >
        <Ionicons
         name={joined?'checkmark-circle':'time-outline'}
         size={13}
         color={joined?palette.green:palette.sub}
        />
        <Text style={{fontSize:11,fontWeight:'700',color:joined?palette.green:palette.sub,flexShrink:1}} numberOfLines={1}>
         {t.name}
        </Text>
       </View>
      );
     })}
    </View>
   )}
   {!!correctionCount&&(
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderTopWidth:1,borderColor:palette.divider,paddingTop:6}}>
     <View style={{flexDirection:'row',alignItems:'center',gap:5}}>
      <Ionicons name="arrow-undo-outline" size={13} color={palette.accent}/>
      <Text style={{fontSize:11.5,fontWeight:'600',color:palette.sub}}>
       {correctionCount} {correctionCount===1?'correction':'corrections'} recorded
      </Text>
     </View>
     <Text style={{fontSize:10.5,fontWeight:'700',color:palette.accent}}>Audited</Text>
    </View>
   )}
  </View>
 );
 return <><Screen compact footer={inlineKeys?undefined:footer}><Back title={cfg.teams[0].name+' vs '+cfg.teams[1].name} right={onInvite?<IconButton icon="qr-code-outline" label="Share match access" onPress={onInvite}/>:onShare?<IconButton icon="share-social-outline" label="Share scorecard image" onPress={onShare}/>:undefined}/><ScoreSummary match={match} state={state} mode={mode} compact={active} onCelebrate={state.phase==='completed'?victory.open:undefined}/>{state.phase==='completed'&&<PlayerOfTheMatchCard config={cfg} state={state} canEdit/>}{!deferAccess&&accessPanel}
 {state.phase==='innings-break'&&cfg.battingOnly&&<Card><Heading>Record match result</Heading><Body muted>Your batting innings is saved. Enter the opposition’s final score when the match ends.</Body><Field label="Opposition total" value={opponentTotal} onChangeText={setOpponentTotal} keyboardType="number-pad" placeholder="Enter score"/><Action label="Complete match" disabled={busy||!opponentTotal.trim()||!Number.isInteger(Number(opponentTotal))||Number(opponentTotal)<0||Number(opponentTotal)>2000} onPress={()=>void onCommand({type:'record-opponent',runs:Number(opponentTotal)}).then(ok=>{if(ok)setOpponentTotal('')})}/></Card>}
 {state.phase==='innings-break'&&!cfg.battingOnly&&<Card style={{gap:10}}><View style={s.row}><View style={{width:39,height:39,borderRadius:20,backgroundColor:palette.accentSoft,alignItems:'center',justifyContent:'center'}}><Ionicons name="swap-horizontal-outline" size={23} color={palette.accent}/></View><View style={{flex:1}}><Heading>{firstInningsConfirmed?'Second innings ready':'Innings break'}</Heading><Text style={small}>{bat.name} to chase · Target {state.target}</Text></View></View>{onConfirmInnings&&!firstInningsConfirmed&&<Text style={{fontSize:13,color:palette.sub,lineHeight:19}}>{representatives?.[state.batting]?`Confirm the first innings to give ${bat.name}'s representative scoring access.`:'The current scorer can continue if the next representative has not joined.'}</Text>}{canScore&&onConfirmInnings&&!firstInningsConfirmed&&<Action label="Confirm & hand over" disabled={busy} onPress={onConfirmInnings}/>}</Card>}
 {state.phase==='innings-break'&&firstInningsConfirmed&&!canScore&&onFallback&&<Action label="Continue as fallback scorer" secondary disabled={busy} onPress={onFallback}/>}
 {!footer&&syncStatus}
 {!notice&&!representatives&&!!correctionCount&&<View style={{flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:8}}><Ionicons name="arrow-undo-outline" size={15} color={palette.sub}/><Text style={small}>{correctionCount} {correctionCount===1?'correction':'corrections'} recorded</Text></View>}
 {!!i&&<MatchTabs tabs={tabs} selected={selectedTab} onChange={setTab}/>}
 {inlineKeys&&footer}
 {setup&&selectedTab==='Scoring'&&<Card><Heading>{bat.name} batting</Heading><PlayerPickerField label="Opening striker" mode="batter" value={striker} onChange={setStriker} roles={bat.roles} names={bat.players} excludeNames={nonStriker?[nonStriker]:[]}/><PlayerPickerField label="Non-striker" mode="batter" value={nonStriker} onChange={setNonStriker} roles={bat.roles} names={bat.players} excludeNames={striker?[striker]:[]}/><PlayerPickerField label="Opening bowler" mode="bowler" value={bowler} onChange={setBowler} roles={bowl.roles} names={bowl.players}/><Action label="Start innings" disabled={busy} onPress={()=>void start()}/></Card>}

 {active&&i?<><ScoreTable i={i} team={bat} compact onReplaceBatter={busy||!!i.vacancy?undefined:(role,name)=>{setReplacementName('');setRetiring({role,name})}} onChangeBowler={busy||!i.bowler?undefined:name=>{setReplacementName('');setChangingBowler(name)}}/><RecentBalls i={i}/>{deferAccess&&accessPanel}{needSelection&&!promptVisible&&<Card style={{padding:13,gap:9,backgroundColor:palette.accentSoft,borderColor:palette.accent}}><View style={s.between}><View style={{flex:1,gap:2}}><Heading>{needSelection==='bowler'?'Next bowler required':needSelection==='batter-and-bowler'?'Next batter & bowler required':'Incoming batter required'}</Heading><Text style={small}>Delivery entry is paused until selection is complete.</Text></View><Ionicons name="hand-left-outline" size={20} color={palette.accent}/></View><Action label={needSelection==='bowler'?'Select next bowler':'Select incoming batter'} icon="person-add-outline" disabled={busy} onPress={()=>setDismissedKey(null)}/></Card>}{!!i.vacancy&&<Card><Heading>New batter</Heading><PlayerPickerField label="Player name" mode="batter" value={next} onChange={setNext} roles={bat.roles} names={bat.players} excludeNames={i.batters.filter(b=>!b.retiredHurt||!!b.dismissal).map(b=>b.name)}/><Action label="Confirm batter" disabled={busy} onPress={()=>void onCommand({type:'new-batter',name:next}).then(ok=>{if(ok)setNext('')})}/></Card>}{!i.bowler&&!i.vacancy&&<Card><Heading>New over — select bowler</Heading><PlayerPickerField label="Bowler" mode="bowler" value={next} onChange={setNext} roles={bowl.roles} names={bowl.players} bowlers={i.bowlers} lastBowler={i.lastBowler}/>{i.lastBowler&&<View style={{padding:10,borderRadius:12,backgroundColor:previousBowler?(isDark?'#461E2E':'#FDE3E7'):palette.accentSoft,flexDirection:'row',alignItems:'center',gap:7}}><Ionicons name={previousBowler?'alert-circle-outline':'information-circle-outline'} size={19} color={previousBowler?palette.pink:palette.accent}/><Text style={{fontSize:12,flex:1,color:previousBowler?palette.pink:palette.sub,fontWeight:'600'}}>Previous over: {i.lastBowler}. Choose a different bowler.</Text></View>}<Action label="Confirm bowler" disabled={busy} onPress={()=>void confirmBowler()}/></Card>}</>:i&&selectedTab==='Analytics'?<MatchAnalytics state={state} config={cfg}/>:i&&selectedTab==='Scorecard'?<ScorecardDetails state={state} config={cfg}/>:null}
 {state.phase==='completed'&&onConfirmResult&&<Action label={verified?'Verified result':confirmed?'Result confirmed':'Confirm final result'} disabled={busy||confirmed||verified} onPress={onConfirmResult}/>}
 {!active&&onShare&&state.innings.length>0&&<Action label="Share scorecard image" icon="share-social-outline" secondary onPress={onShare}/>}
 
 {!footer&&onUndo&&match.events.length>0&&<Action label="Undo last action" secondary disabled={busy} onPress={askUndo}/>}
 </Screen><Modal visible={undoTarget!==null} transparent animationType="fade" onRequestClose={()=>setUndoTarget(null)} accessibilityViewIsModal><View style={{flex:1,justifyContent:'center',alignItems:'center',padding:24,backgroundColor:isDark?'#090412CC':'#241532A6'}}><Card style={{width:'100%',maxWidth:365,padding:22,gap:16,backgroundColor:isDark?'#211630':'#FCF5FF',borderRadius:28}}><View style={{alignSelf:'center',width:54,height:54,borderRadius:19,backgroundColor:palette.accentSoft,alignItems:'center',justifyContent:'center'}}><Ionicons name="arrow-undo-outline" size={27} color={palette.accent}/></View><Text style={{fontSize:22,fontWeight:'800',textAlign:'center',color:palette.ink}}>Undo last action?</Text><Text style={{fontSize:14,lineHeight:20,textAlign:'center',color:palette.sub}}>Are you sure? The scorecard and statistics will be recalculated.</Text><View style={{flexDirection:'row',gap:9}}><View style={{flex:1}}><Action label="No, keep it" secondary onPress={()=>setUndoTarget(null)}/></View><View style={{flex:1}}><Action label="Yes, undo" disabled={busy||!onUndo||undoTarget!==match.events.at(-1)?.id} onPress={()=>{const target=undoTarget;setUndoTarget(null);setExtra(null);setWicket(false);if(target)onUndo?.(target)}}/></View></View></Card></View></Modal>
 <Modal visible={retiring!==null} transparent animationType="fade" onRequestClose={()=>setRetiring(null)} accessibilityViewIsModal>
  <View style={{flex:1,justifyContent:'center',alignItems:'center',padding:20,backgroundColor:isDark?'#090412CC':'#241532A6'}}>
   <Card style={{width:'100%',maxWidth:380,padding:20,gap:14,backgroundColor:isDark?'#1E142C':'#FBF6FF',borderRadius:26}}>
    <Heading>{retiring?`Retire ${retiring.name}?`:'Replace batter'}</Heading>
    <Body muted>Marks {retiring?.name} as retired hurt (no wicket counted) and brings in the new batter.</Body>
    <PlayerPickerField label="New batter" mode="batter" value={replacementName} onChange={setReplacementName} roles={bat.roles} names={bat.players} excludeNames={i?.batters.map(b=>b.name)??[]}/>
    <View style={{flexDirection:'row',gap:9}}>
     <View style={{flex:1}}><Action label="Cancel" secondary onPress={()=>setRetiring(null)}/></View>
     <View style={{flex:1}}><Action label="Confirm" disabled={busy||!replacementName.trim()} onPress={()=>{const target=retiring;const nextName=replacementName.trim();setRetiring(null);setReplacementName('');if(target&&nextName)void onCommand({type:'retire-batter',outBatter:target.role,name:nextName})}}/></View>
    </View>
   </Card>
  </View>
 </Modal>
 <Modal visible={changingBowler!==null} transparent animationType="fade" onRequestClose={()=>setChangingBowler(null)} accessibilityViewIsModal>
  <View style={{flex:1,justifyContent:'center',alignItems:'center',padding:20,backgroundColor:isDark?'#090412CC':'#241532A6'}}>
   <Card style={{width:'100%',maxWidth:380,padding:20,gap:14,backgroundColor:isDark?'#1E142C':'#FBF6FF',borderRadius:26}}>
    <Heading>{changingBowler?`Replace bowler ${changingBowler}`:'Change bowler'}</Heading>
    <Body muted>Choose a teammate to finish the remaining balls of the current over.</Body>
    <PlayerPickerField label="New bowler" mode="bowler" value={replacementName} onChange={setReplacementName} roles={bowl.roles} names={bowl.players} bowlers={i?.bowlers} lastBowler={i?.lastBowler} excludeNames={[...(changingBowler?[changingBowler]:[]),...(i?.lastBowler?[i.lastBowler]:[])]}/>
    {i?.lastBowler&&<Text style={small}>Previous over: {i.lastBowler} cannot bowl consecutive overs.</Text>}
    <View style={{flexDirection:'row',gap:9}}>
     <View style={{flex:1}}><Action label="Cancel" secondary onPress={()=>setChangingBowler(null)}/></View>
     <View style={{flex:1}}><Action label="Confirm" disabled={busy||!replacementName.trim()||(!!i?.lastBowler&&replacementName.trim().toLocaleLowerCase()===i.lastBowler.trim().toLocaleLowerCase())} onPress={()=>{const nextName=replacementName.trim();setChangingBowler(null);setReplacementName('');if(nextName)void onCommand({type:'change-bowler',name:nextName})}}/></View>
    </View>
   </Card>
  </View>
 </Modal>
 {i&&<ScoringPromptSheet visible={promptVisible} kind={needSelection} innings={i} battingRoles={bat.roles} bowlingRoles={bowl.roles} battingSquad={bat.players} bowlingSquad={bowl.players} busy={busy} vibrate={localData.preferences.scoringVibration} onSelectBatter={name=>onCommand({type:'new-batter',name})} onSelectBowler={name=>onCommand({type:'new-bowler',name})} onUndo={onUndo&&match.events.length>0?askUndo:undefined} onDismiss={()=>setDismissedKey(selectionKey)}/>}
 <VictoryDialog config={cfg} state={state} visible={victory.visible} onClose={()=>{victory.close();setTab('Scorecard')}} onShare={onShare}/></>
}
