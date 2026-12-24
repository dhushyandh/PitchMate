import {IllustratedEmpty} from './CricketArt';
import {Kicker,Panel,WhiteStats} from './Highlights';
import {useMemo,useState} from 'react';
import {Pressable,ScrollView,Text,View} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg,{Circle,Line,Polyline,Text as SvgText} from 'react-native-svg';
import {analyzeInnings,chaseStats,wormSeries,type OverSummary} from '../../../shared/scoring-engine/analytics';
import {oversText,runRate,type DeliveryRecord,type Innings,type MatchConfig,type ScoreState} from '../../../shared/scoring-engine/index';
import {Badge,Body,Card,Heading,s} from './ui';
import {useTheme} from '../lib/theme';

export type MatchTab='Scoring'|'Scorecard'|'Analytics';
const smallBase={fontSize:12,fontWeight:'600' as const};
const labelBase={fontSize:14,fontWeight:'700' as const};

export function MatchTabs({tabs,selected,onChange}:{tabs:MatchTab[];selected:MatchTab;onChange:(tab:MatchTab)=>void}){
 const {palette}=useTheme();
 return <View style={{flexDirection:'row',backgroundColor:palette.card,borderColor:palette.cardBorder,borderWidth:1,padding:4,borderRadius:24,gap:4}}>{tabs.map(t=><Pressable key={t} accessibilityRole="button" accessibilityState={{selected:selected===t}} onPress={()=>onChange(t)} style={{flex:1,borderRadius:21,backgroundColor:selected===t?palette.accent:'transparent',alignItems:'center',justifyContent:'center',minHeight:39,paddingHorizontal:4}}><Text style={{fontSize:13,fontWeight:'700',color:selected===t?'white':palette.ink}}>{t}</Text></Pressable>)}</View>;
}

export function InningsPicker({state,config,selected,onChange}:{state:ScoreState;config:MatchConfig;selected:number;onChange:(index:number)=>void}){
 const {palette}=useTheme();
 if(!state.innings.length)return null;
 return <View style={{flexDirection:'row',gap:7}}>{state.innings.map((i,n)=><Pressable key={n} accessibilityRole="button" accessibilityState={{selected:selected===n}} accessibilityLabel={config.teams[i.batting].name+' innings '+(n+1)} onPress={()=>onChange(n)} style={{flex:1,backgroundColor:selected===n?palette.accentSoft:palette.card,borderColor:selected===n?palette.accent:palette.cardBorder,borderWidth:1,borderRadius:18,padding:9,flexDirection:'row',alignItems:'center',gap:8}}><Badge team={config.teams[i.batting]} size={31}/><View style={{flex:1}}><Text style={[labelBase,{color:palette.ink}]} numberOfLines={1}>{config.teams[i.batting].name}</Text><Text style={[smallBase,{color:palette.sub}]}>{i.runs}/{i.wickets} · {oversText(i.balls)} ov</Text></View>{selected===n&&<Ionicons name="checkmark-circle" color={palette.accent} size={17}/>}</Pressable>)}</View>;
}

function Ball({d}:{d:DeliveryRecord}){
 const {palette,isDark}=useTheme();
 const highlight=!d.extra&&(d.batRuns===4||d.batRuns===6);
 const bg=d.dismissal?(isDark?'#4E1D2E':'#F8D3DE'):d.extra?(isDark?'#4A3519':'#F6E2BE'):highlight?(isDark?'#402563':'#DCC5F8'):palette.chipBg;
 const fg=d.dismissal?(isDark?'#FF9BB4':'#A52343'):d.extra?(isDark?'#FCD085':'#875717'):highlight?(isDark?'#E3C8FF':'#61369B'):palette.ink;
 return <View style={{minWidth:31,height:31,borderRadius:16,paddingHorizontal:6,alignItems:'center',justifyContent:'center',backgroundColor:bg}}><Text style={{fontSize:11,fontWeight:'700',color:fg}}>{d.label}</Text></View>
}

function deliveryText(d:DeliveryRecord){
 if(d.dismissal){
  const kind=d.dismissal.replace('-',' ');
  const extra=d.dismissal==='run-out'&&d.runs>0?' · '+d.runs+' run'+(d.runs===1?'':'s'):'';
  const who=d.outBatterName&&d.outBatterName!==d.batter?' ('+d.outBatterName+')':'';
  return 'Wicket · '+kind+extra+who;
 }
 if(d.extra){const name={'wide':'Wide','no-ball':'No-ball','bye':'Bye','leg-bye':'Leg-bye'}[d.extra];return name+' · '+d.runs+' run'+(d.runs===1?'':'s')+(d.extra==='no-ball'&&d.batRuns?' ('+d.batRuns+' off bat)':'')}
 return d.runs===0?'Dot ball':d.batRuns===4?'Four':d.batRuns===6?'Six':d.runs+' run'+(d.runs===1?'':'s');
}

export function OverHistory({innings}:{innings:Innings}){
 const {palette}=useTheme();
 const small={...smallBase,color:palette.sub};
 const label={...labelBase,color:palette.ink};
 const divider={height:1,backgroundColor:palette.divider};
 const a=useMemo(()=>analyzeInnings(innings),[innings]);
 const [expanded,setExpanded]=useState<number|null>(null);
 const [limit,setLimit]=useState(8);
 return <View style={{gap:9}}><View style={s.between}><Heading>Over history</Heading><Text style={small}>{a.overs.length?'Latest first':''}</Text></View>
 {!a.overs.length&&<Card><Body muted>{innings.deliveries.length?'Detailed history is unavailable for this snapshot.':'No deliveries yet.'}</Body></Card>}
 {[...a.overs].reverse().slice(0,limit).map(o=><Card key={o.over} style={{padding:13,gap:11}}><Pressable accessibilityRole="button" accessibilityLabel={(expanded===o.over?'Collapse':'Expand')+' over '+o.over} accessibilityState={{expanded:expanded===o.over}} onPress={()=>setExpanded(expanded===o.over?null:o.over)}><View style={s.between}><View style={{flex:1,gap:3}}><View style={[s.row,{gap:7}]}><Text style={label}>Over {o.over}</Text>{!o.complete&&<Text style={{...small,color:palette.accent}}>{innings.ended?'Partial':'In progress'}</Text>}</View><Text style={small}>{o.bowler} · {o.runs} runs · {o.wickets} W</Text></View><View style={{alignItems:'flex-end'}}><Text style={{fontSize:21,fontWeight:'700',color:palette.ink}}>{o.total}/{o.totalWickets}</Text><Text style={small}>{o.legalBalls}/6 legal balls</Text></View><Ionicons name={expanded===o.over?'chevron-up':'chevron-down'} size={19} color={palette.accent}/></View></Pressable>
 <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{o.deliveries.map(d=><Ball d={d} key={d.number}/>)}</View>
 {expanded===o.over&&<><View style={divider}/>{o.deliveries.map(d=><View key={d.number} style={{gap:5}}><View style={[s.row,{gap:9}]}><Text style={{...small,width:36}}>{d.over-1}.{d.ball}{!d.legal?'*':''}</Text><Ball d={d}/><View style={{flex:1,gap:4}}><Text style={label}>{deliveryText(d)}</Text><Text style={small} numberOfLines={2}>{d.bowler} to {d.batter}</Text></View><Text style={small}>{d.totalAfter}/{d.wicketsAfter}</Text></View></View>)}{o.deliveries.some(d=>!d.legal)&&<Text style={small}>* Extra delivery; does not advance the legal-ball count.</Text>}</>}
 </Card>)}
 {a.overs.length>limit&&<Pressable accessibilityRole="button" onPress={()=>setLimit(v=>v+8)} style={{padding:12,alignItems:'center'}}><Text style={{color:palette.accent,fontWeight:'700'}}>Show {Math.min(8,a.overs.length-limit)} more overs</Text></Pressable>}
 {a.falls.length>0&&<Card style={{gap:12}}><Heading>Fall of wickets</Heading>{a.falls.map(f=><View key={f.wicket} style={s.between}><View style={{flex:1}}><Text style={label}>{f.batter}</Text><Text style={small}>{f.dismissal.replace('-',' ')} · {f.overs} ov</Text></View><Text style={label}>{f.score}/{f.wicket}</Text></View>)}</Card>}
 </View>
}

function RunsChart({overs}:{overs:OverSummary[]}){
 const {palette,isDark}=useTheme();
 const small={...smallBase,color:palette.sub};
 const label={...labelBase,color:palette.ink};
 const max=Math.max(1,...overs.map(o=>o.runs));const best=Math.max(...overs.map(o=>o.runs),0);
 return (
  <Card style={{gap:12,padding:14}}>
   <View style={s.between}><Heading>Runs per over</Heading><Text style={small}>Manhattan</Text></View>
   {!overs.length?<Body muted>No deliveries yet.</Body>:(
    <ScrollView horizontal showsHorizontalScrollIndicator={overs.length>7} contentContainerStyle={{alignItems:'flex-end',gap:8,flexGrow:1,paddingBottom:4}}>
     {overs.map(o=>(
      <View key={o.over} style={{flex:overs.length<=6?1:0,width:overs.length>6?44:undefined,minWidth:38,alignItems:'center',gap:4}} accessibilityLabel={'Over '+o.over+', '+o.runs+' runs'}>
       <View style={{flexDirection:'row',gap:2,minHeight:9,alignItems:'center'}}>
        {Array.from({length:Math.min(o.wickets,4)},(_,k)=><View key={k} style={{width:7,height:7,borderRadius:4,backgroundColor:'#E0527A'}}/>)}
       </View>
       <Text style={label}>{o.runs}</Text>
       <View style={{height:92,width:'100%',justifyContent:'flex-end',backgroundColor:isDark?'#2F2144':'#E6D7F368',borderRadius:10,overflow:'hidden'}}>
        <View style={{height:Math.max(3,o.runs/max*92),backgroundColor:o.runs===best?palette.accent:isDark?'#6D459E':'#C596E7',borderRadius:10}}/>
       </View>
       <Text style={small}>{o.over}{!o.complete?'*':''}</Text>
      </View>
     ))}
    </ScrollView>
   )}
   {overs.some(o=>o.wickets>0)&&<View style={[s.row,{gap:6}]}><View style={{width:7,height:7,borderRadius:4,backgroundColor:'#E0527A'}}/><Text style={small}>Red dot = wicket fell in over</Text></View>}
  </Card>
 );
}

function InningsComparison({state,config}:{state:ScoreState;config:MatchConfig}){
 const {palette,isDark}=useTheme();
 const small={...smallBase,color:palette.sub};
 const [selectedOver,setSelectedOver]=useState<number|null>(null);
 const [chartWidth,setChartWidth]=useState(300);

 const isChaseOnly=config.initialTarget!==undefined&&state.innings.length===1;
 const hasComparison=state.innings.length>=1;
 const inningsA=state.innings[0];
 const inningsB=state.innings[1];
 const oversA=useMemo(()=>inningsA?analyzeInnings(inningsA).overs:[],[inningsA]);
 const oversB=useMemo(()=>inningsB?analyzeInnings(inningsB).overs:[],[inningsB]);
 const wormA=useMemo(()=>inningsA?wormSeries(inningsA):null,[inningsA]);
 const wormB=useMemo(()=>inningsB?wormSeries(inningsB):null,[inningsB]);

 if(!hasComparison||!inningsA||!wormA)return null;

 const colorA=isDark?'#B98EFF':'#7642B9',colorB=isDark?'#FF75A8':'#D94F86';
 const maxOvers=Math.max(1,config.overs,Math.ceil(wormA.endOver),Math.ceil(wormB?.endOver??0));
 const rawMaxRuns=Math.max(10,inningsA.runs,inningsB?.runs??0,state.target??0);
 const yMax=Math.ceil(rawMaxRuns/10)*10;

 const padL=32,padR=14,padT=16,padB=26;
 const height=228;
 const plotW=Math.max(120,chartWidth-padL-padR);
 const plotH=height-padT-padB;
 const xFor=(ov:number)=>padL+(Math.min(ov,maxOvers)/maxOvers)*plotW;
 const yFor=(runs:number)=>padT+plotH-(Math.min(runs,yMax)/yMax)*plotH;

 const toPolyline=(pts:{overFloat:number;runs:number}[])=>pts.map(p=>`${xFor(p.overFloat).toFixed(1)},${yFor(p.runs).toFixed(1)}`).join(' ');
 const yTicks=[0,0.25,0.5,0.75,1].map(t=>Math.round(yMax*t));
 const xStep=maxOvers<=6?1:maxOvers<=12?2:maxOvers<=20?4:Math.ceil(maxOvers/5);
 const xTicks:number[]=[];
 for(let o=0;o<=maxOvers;o+=xStep)xTicks.push(o);
 if(xTicks.at(-1)!==maxOvers)xTicks.push(maxOvers);

 const maxRecordedOvers=Math.max(oversA.length,oversB.length);
 const activeOver=selectedOver!==null?Math.min(selectedOver,maxRecordedOvers):maxRecordedOvers;
 const snapA=activeOver>0?oversA[activeOver-1]:undefined;
 const snapB=activeOver>0?oversB[activeOver-1]:undefined;

 return (
  <Card style={{gap:12,padding:14}}>
   <View style={s.between}>
    <Heading>{isChaseOnly?'Chase progression':inningsB?'Innings comparison':'Innings progression'}</Heading>
    <Text style={small}>Cumulative runs</Text>
   </View>

   <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>
    {[inningsA,...(inningsB?[inningsB]:[])].map((inn,idx)=>(
     <View key={idx} style={{flexDirection:'row',alignItems:'center',gap:6}}>
      <View style={{width:11,height:3,borderRadius:2,backgroundColor:idx?colorB:colorA}}/>
      <Text style={small} numberOfLines={1}>{config.teams[inn.batting].name}</Text>
     </View>
    ))}
    {state.target!==undefined&&!config.battingOnly&&(
     <View style={{flexDirection:'row',alignItems:'center',gap:6}}>
      <View style={{width:11,height:2,backgroundColor:isDark?'#4CE08A':'#16834A'}}/>
      <Text style={small}>Target {state.target}</Text>
     </View>
    )}
   </View>

   <View onLayout={e=>{const w=Math.floor(e.nativeEvent.layout.width);if(w>0&&Math.abs(w-chartWidth)>2)setChartWidth(w)}}>
    <Svg width={chartWidth} height={height}>
     {yTicks.map(v=>(
      <Line key={'g'+v} x1={padL} y1={yFor(v)} x2={padL+plotW} y2={yFor(v)} stroke={palette.divider} strokeWidth={1}/>
     ))}
     {yTicks.map(v=>(
      <SvgText key={'yt'+v} x={padL-6} y={yFor(v)+4} fontSize={10} fill={palette.sub} textAnchor="end" fontWeight="600">{v}</SvgText>
     ))}
     {xTicks.map(o=>(
      <SvgText key={'xt'+o} x={xFor(o)} y={height-7} fontSize={10} fill={palette.sub} textAnchor="middle" fontWeight="600">{o}</SvgText>
     ))}
     {state.target!==undefined&&!config.battingOnly&&(
      <Line x1={padL} y1={yFor(state.target)} x2={padL+plotW} y2={yFor(state.target)} stroke={isDark?'#4CE08A':'#16834A'} strokeWidth={1.6} strokeDasharray="5,4"/>
     )}
     {activeOver>0&&<Line x1={xFor(activeOver)} y1={padT} x2={xFor(activeOver)} y2={padT+plotH} stroke={isDark?'#6F5596':'#C2AED8'} strokeDasharray="3,4" strokeWidth={1}/>}
     <Polyline points={toPolyline(wormA.points)} fill="none" stroke={colorA} strokeWidth={2.8} strokeLinejoin="round" strokeLinecap="round"/>
     {wormB&&(
      <Polyline points={toPolyline(wormB.points)} fill="none" stroke={colorB} strokeWidth={2.8} strokeLinejoin="round" strokeLinecap="round"/>
     )}
     {wormA.wickets.map((wp,n)=>(
      <Circle key={'wa'+n} cx={xFor(wp.overFloat)} cy={yFor(wp.runs)} r={4.2} fill={colorA} stroke={palette.card} strokeWidth={1.6}/>
     ))}
     {wormB?.wickets.map((wp,n)=>(
      <Circle key={'wb'+n} cx={xFor(wp.overFloat)} cy={yFor(wp.runs)} r={4.2} fill={colorB} stroke={palette.card} strokeWidth={1.6}/>
     ))}
    </Svg>
   </View>

   {maxRecordedOvers>0&&(
    <View style={{gap:8}}>
     <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:6}}>
      {Array.from({length:maxRecordedOvers},(_,idx)=>{
       const ov=idx+1;
       const active=ov===activeOver;
       return (
        <Pressable
         key={ov}
         accessibilityRole="button"
         onPress={()=>setSelectedOver(ov)}
         style={{paddingHorizontal:10,paddingVertical:5,borderRadius:12,backgroundColor:active?palette.accent:palette.chipBg}}
        >
         <Text style={{fontSize:11,fontWeight:'700',color:active?'#FFFFFF':palette.ink}}>Ov {ov}</Text>
        </Pressable>
       );
      })}
     </ScrollView>
     <View style={{backgroundColor:palette.accentSoft,borderRadius:14,padding:10,flexDirection:'row',justifyContent:'space-between',gap:8}}>
      <Text style={{fontSize:12,fontWeight:'700',color:colorA,flex:1}} numberOfLines={1}>
       {config.teams[inningsA.batting].name}: {snapA?`${snapA.total}/${snapA.totalWickets}`:'—'}
      </Text>
      {inningsB&&(
       <Text style={{fontSize:12,fontWeight:'700',color:colorB,flex:1,textAlign:'right'}} numberOfLines={1}>
        {config.teams[inningsB.batting].name}: {snapB?`${snapB.total}/${snapB.totalWickets}`:'—'}
       </Text>
      )}
     </View>
    </View>
   )}
   {snapA?.complete&&snapB?.complete&&<View style={{borderRadius:14,padding:10,backgroundColor:palette.accentSoft}}><Text style={{fontSize:12,fontWeight:'700',color:palette.ink,textAlign:'center'}}>{snapA.total===snapB.total?'Level after over '+activeOver:config.teams[(snapA.total>snapB.total?inningsA:inningsB!).batting].name+' ahead by '+Math.abs(snapA.total-snapB.total)+' at the same over'}</Text></View>}
   {isChaseOnly&&<Text style={small}>Only recorded deliveries are plotted. Opposition ball-by-ball data is unavailable.</Text>}
   <Text style={small}>Dots mark wickets. Select an over to compare the scores.</Text>
  </Card>
 );
}

export function MatchAnalytics({state,config}:{state:ScoreState;config:MatchConfig}){
 const {palette,isDark}=useTheme();
 const small={...smallBase,color:palette.sub};
 const label={...labelBase,color:palette.ink};
 const [selected,setSelected]=useState<number|null>(null);
 const index=Math.min(selected??state.innings.length-1,state.innings.length-1),i=state.innings[index];
 const a=useMemo(()=>i?analyzeInnings(i):null,[i]);
 if(!i||!a)return <IllustratedEmpty kind="chart" title="Match analytics" detail="Start the innings to see scoring patterns and partnerships."/>;
 const isChaseInnings=(index===1||config.initialTarget!==undefined)&&state.target!==undefined;
 const chase=isChaseInnings?chaseStats(state.target!,i,config.overs):null;
 return <View style={{gap:12}}><InningsPicker state={state} config={config} selected={index} onChange={setSelected}/>
 {chase&&<Card style={{gap:10,padding:13}}><Heading>Chase tracker</Heading><View style={{flexDirection:'row',justifyContent:'space-between',gap:8}}>{[[chase.remaining,'Runs needed'],[chase.ballsLeft,'Balls left'],[chase.requiredRate===null?'—':chase.requiredRate.toFixed(2),'Required rate']].map(([value,name])=><View key={name} style={{alignItems:'center',flex:1,gap:3}}><Text style={{fontSize:22,fontWeight:'700',color:palette.ink}}>{value}</Text><Text style={{...small,textAlign:'center'}}>{name}</Text></View>)}</View></Card>}
 <Panel>
  <View style={s.between}><Kicker>{a.overs.length>10?'LAST 10 OVERS':'SCORING TEMPO'}</Kicker><Text style={{color:'#EADCF8',fontSize:12}}>Runs per over</Text></View>
  <View style={{flexDirection:'row',alignItems:'baseline',gap:8}}><Text style={{color:'white',fontSize:38,fontWeight:'800',letterSpacing:-1}}>{runRate(i.runs,i.balls)}</Text><Text style={{color:'#ECD9FF',fontSize:13}}>current rate</Text></View>
  {a.overs.length>0&&<View style={{flexDirection:'row',alignItems:'flex-end',gap:6}}>{a.overs.slice(-10).map(o=><View key={o.over} style={{flex:1,alignItems:'center',gap:4}}>
    <Text style={{fontSize:11,color:'#FFF',fontWeight:'700'}}>{o.runs}</Text>
    <View style={{width:'85%',maxWidth:38,borderRadius:6,height:Math.max(3,66*o.runs/Math.max(1,a.bestOver?.runs??0)),backgroundColor:o.over===a.bestOver?.over?'#FEC490':'#CFABFF'}}/>
    <Text style={{fontSize:11,color:'#EDDFFF'}}>{o.over}{o.complete?'':'*'}</Text>
  </View>)}</View>}
  {a.overs.at(-1)?.complete===false&&<Text style={{color:'#EADCF8',fontSize:11}}>* Over in progress</Text>}
  <WhiteStats items={[[ 'Dot balls',a.dots],['Boundaries',a.fours+a.sixes],['Best over',a.bestOver?.runs??'—']]}/>
 </Panel>
 <Card style={{gap:10}}><View style={s.between}><Heading>Run sources</Heading><Text style={small}>{i.runs} runs</Text></View>
 <View style={{flexDirection:'row',gap:3,height:12,borderRadius:8,overflow:'hidden',backgroundColor:isDark?'#35254C':'#EADFF4'}}>{[a.fours*4,a.sixes*6,Math.max(0,i.runs-a.fours*4-a.sixes*6)].map((v,n)=>v>0?<View key={n} style={{flex:v,backgroundColor:['#8B5CF6','#EC4899','#14B8A6'][n]}}/>:null)}</View>
 <View style={s.between}>{[a.fours+' fours',a.sixes+' sixes','Other runs'].map((text,n)=><View key={text} style={{gap:3}}><Text style={small}>{text}</Text><Text style={label}>{[a.fours*4,a.sixes*6,i.runs-a.fours*4-a.sixes*6][n]}</Text></View>)}</View></Card>
 <InningsComparison state={state} config={config}/>
 <RunsChart overs={a.overs}/>
 <Card style={{gap:12}}><Heading>Partnerships</Heading>{a.partnerships.length?a.partnerships.map((p,n)=><View key={n} style={{gap:6}}><View style={s.between}><View style={{flex:1}}><Text style={label} numberOfLines={1}>{p.players.join(' & ')}</Text><Text style={small}>{p.balls} legal balls{p.ended?'':' · Ongoing'}</Text></View><Text style={{...label,color:palette.accent}}>{p.runs} runs</Text></View><View style={{height:7,borderRadius:4,backgroundColor:isDark?'#35254C':'#E5D6F3',overflow:'hidden'}}><View style={{height:7,width:`${p.runs/Math.max(1,...a.partnerships.map(x=>x.runs))*100}%`,backgroundColor:palette.accent,borderRadius:4}}/></View></View>):<Body muted>No deliveries yet.</Body>}</Card>
 {i.history?.length>0&&<Card style={{gap:12}}><Heading>Innings highlights</Heading>{a.topBatter&&<View style={s.between}><View style={{flex:1}}><Text style={small}>Leading batter</Text><Text style={label}>{a.topBatter.name}</Text></View><Text style={label}>{a.topBatter.runs} ({a.topBatter.balls})</Text></View>}{a.bestBowler&&<View style={s.between}><View style={{flex:1}}><Text style={small}>Leading bowler</Text><Text style={label}>{a.bestBowler.name}</Text></View><Text style={label}>{a.bestBowler.wickets}/{a.bestBowler.runs}</Text></View>}</Card>}
 </View>
}
