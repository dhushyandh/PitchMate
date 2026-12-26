import {IllustratedEmpty} from './CricketArt';
import {Kicker,Panel} from './Highlights';
import {tempo} from '../lib/tempo';
import {useMemo,useRef,useState} from 'react';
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
 const scrollable=tabs.length>3;
 const content=tabs.map(t=>(
  <Pressable
   key={t}
   accessibilityRole="button"
   accessibilityState={{selected:selected===t}}
   onPress={()=>onChange(t)}
   style={{
    ...(scrollable?{paddingHorizontal:14}:{flex:1,paddingHorizontal:6}),
    borderRadius:21,
    backgroundColor:selected===t?palette.accent:'transparent',
    alignItems:'center',
    justifyContent:'center',
    minHeight:39,
   }}
  >
   <Text numberOfLines={1} style={{fontSize:13,fontWeight:'700',color:selected===t?'white':palette.ink}}>{t}</Text>
  </Pressable>
 ));
 if(scrollable){
  return (
   <View style={{backgroundColor:palette.card,borderColor:palette.cardBorder,borderWidth:1,borderRadius:24,overflow:'hidden'}}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{padding:4,gap:6,flexGrow:1}}>
     {content}
    </ScrollView>
   </View>
  );
 }
 return <View style={{flexDirection:'row',backgroundColor:palette.card,borderColor:palette.cardBorder,borderWidth:1,padding:4,borderRadius:24,gap:4}}>{content}</View>;
}

export function InningsPicker({state,config,selected,onChange}:{state:ScoreState;config:MatchConfig;selected:number;onChange:(index:number)=>void}){
 const {palette}=useTheme();
 if(!state.innings.length)return null;
 return <View style={{flexDirection:'row',gap:7}}>{state.innings.map((i,n)=><Pressable key={n} accessibilityRole="button" accessibilityState={{selected:selected===n}} accessibilityLabel={config.teams[i.batting].name+' innings '+(n+1)} onPress={()=>onChange(n)} style={{flex:1,backgroundColor:selected===n?palette.accentSoft:palette.card,borderColor:selected===n?palette.accent:palette.cardBorder,borderWidth:1,borderRadius:18,padding:9,flexDirection:'row',alignItems:'center',gap:8}}><Badge team={config.teams[i.batting]} size={31}/><View style={{flex:1}}><Text style={[labelBase,{color:palette.ink}]} numberOfLines={1}>{config.teams[i.batting].name}</Text><Text style={[smallBase,{color:palette.sub}]}>{i.runs}/{i.wickets} · {oversText(i.balls)} ov</Text></View>{selected===n&&<Ionicons name="checkmark-circle" color={palette.accent} size={17}/>}</Pressable>)}</View>;
}

function Ball({d}:{d:DeliveryRecord}){
 const {palette,isDark}=useTheme();
 const highlight=!d.dismissal&&(d.batRuns===4||d.batRuns===6);
 const bg=d.dismissal?(isDark?'#4E1D2E':'#F8D3DE'):d.extra&&!highlight?(isDark?'#4A3519':'#F6E2BE'):highlight?(isDark?'#402563':'#DCC5F8'):palette.chipBg;
 const fg=d.dismissal?(isDark?'#FF9BB4':'#A52343'):d.extra&&!highlight?(isDark?'#FCD085':'#875717'):highlight?(isDark?'#E3C8FF':'#61369B'):palette.ink;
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

function ScoringTempo({overs}:{overs:OverSummary[]}) {
 const {palette,isDark}=useTheme();
 const [windowSize,setWindowSize]=useState(0);
 const [focus,setFocus]=useState<number|null>(null);
 const chart=useRef<React.ComponentRef<typeof ScrollView>>(null);
 const recent=useMemo(()=>windowSize?overs.slice(-windowSize):overs,[overs,windowSize]);
 const active=recent.find(o=>o.over===focus)??recent.at(-1);
 const t=useMemo(()=>tempo(recent),[recent]);
 if(!active)return <IllustratedEmpty kind="chart" title="Scoring trends" detail="Record a delivery to see the scoring breakdown."/>;
 const maxRaw=Math.max(6,...recent.map(o=>o.runs));
 const step=maxRaw<=12?2:maxRaw<=24?4:6;
 const max=Math.ceil(maxRaw/step)*step;
 const avgRR=t.balls?(t.runs*6)/t.balls:0;
 const barSlot=Math.max(44,Math.min(64,Math.floor(260/Math.max(recent.length,1))));
 const svgW=Math.max(260,recent.length*barSlot+44);
 const plotTop=22,plotH=108,plotBottom=plotTop+plotH,axisLeft=28,plotRight=svgW-10;
 const yFor=(v:number)=>plotBottom-Math.max(0,Math.min(1,v/max))*plotH;
 const sources=[
  {name:t.fours+' fours',value:t.fours*4,color:'#9761ED'},
  {name:t.sixes+' sixes',value:t.sixes*6,color:'#EA5893'},
  {name:'Other bat runs',value:t.other,color:'#25B3A1'},
  {name:'Extras',value:t.extras,color:'#E69B41'}
 ];
 const pale='#EEDBFF';
 return <>
 <Panel>
  <View style={s.between}>
   <View style={{flexDirection:'row',gap:4,backgroundColor:'#FFFFFF14',padding:3,borderRadius:16}}>
    {[0,3,5].map(n=><Pressable key={n} accessibilityRole="button" accessibilityState={{selected:windowSize===n}} onPress={()=>{setWindowSize(n);setFocus(null)}} style={{paddingHorizontal:11,paddingVertical:6,borderRadius:13,backgroundColor:windowSize===n?'#EDD8FF':'transparent'}}>
     <Text style={{color:windowSize===n?'#301546':'#EFE3FF',fontSize:11.5,fontWeight:'700'}}>{n?'Last '+n:'All'}</Text>
    </Pressable>)}
   </View>
   <View style={{flexDirection:'row',gap:8,alignItems:'center'}}>
    <View style={{flexDirection:'row',alignItems:'center',gap:3}}><View style={{width:7,height:7,borderRadius:3.5,backgroundColor:'#FF85B5'}}/><Text style={{color:pale,fontSize:10.5,fontWeight:'600'}}>W</Text></View>
    <View style={{flexDirection:'row',alignItems:'center',gap:3}}><View style={{width:10,height:1.5,backgroundColor:'#FFD699'}}/><Text style={{color:pale,fontSize:10.5,fontWeight:'600'}}>Avg</Text></View>
   </View>
  </View>
  <View style={s.between}>
   <View style={{gap:1}}><Kicker>RUN RATE</Kicker><Text style={{color:'white',fontSize:32,fontWeight:'800',letterSpacing:-1,fontVariant:['tabular-nums']}}>{t.balls?runRate(t.runs,t.balls):'—'}</Text></View>
   <View style={{alignItems:'flex-end',gap:2}}><Text style={{fontSize:20,fontWeight:'800',color:'#FFF',fontVariant:['tabular-nums']}}>{t.runs}/{t.wickets}</Text><Text style={{color:pale,fontSize:11.5,fontWeight:'600'}}>{oversText(t.balls)} overs</Text></View>
  </View>
  <ScrollView key={windowSize} horizontal showsHorizontalScrollIndicator={false} ref={chart} onContentSizeChange={()=>{if(focus===null)chart.current?.scrollToEnd({animated:false})}}>
   <View style={{width:svgW,height:plotBottom+24}}>
    <Svg width={svgW} height={plotBottom+24}>
     {[0,max/2,max].map(tick=>{
      const y=yFor(tick);
      return (
       <Line
        key={'g'+tick}
        x1={axisLeft}
        y1={y}
        x2={plotRight}
        y2={y}
        stroke={tick===0?'#FFFFFF55':'#FFFFFF1E'}
        strokeWidth={tick===0?1.2:1}
        strokeDasharray={tick===0?undefined:'4,4'}
       />
      );
     })}
     {[0,max/2,max].map(tick=>(
      <SvgText
       key={'t'+tick}
       x={axisLeft-6}
       y={yFor(tick)+3.5}
       fill="#D8C2F2"
       fontSize={10}
       fontWeight="600"
       textAnchor="end"
      >
       {Math.round(tick)}
      </SvgText>
     ))}
     {avgRR>0&&avgRR<=max&&(
      <Line
       x1={axisLeft}
       y1={yFor(avgRR)}
       x2={plotRight}
       y2={yFor(avgRR)}
       stroke="#FFD699"
       strokeWidth={1.3}
       strokeDasharray="5,4"
      />
     )}
     {recent.map((o,idx)=>{
      const selected=o.over===active.over;
      const cx=axisLeft+idx*barSlot+barSlot/2;
      const h=o.runs>0?Math.max(5,(o.runs/max)*plotH):2;
      const y=plotBottom-h;
      return (
       <SvgText key={'lbl'+o.over} x={cx} y={y-6} fill={selected?'#FFCA94':'#FFFFFF'} fontSize={10.5} fontWeight="700" textAnchor="middle">
        {o.runs}
       </SvgText>
      );
     })}
     {recent.map((o,idx)=>{
      const selected=o.over===active.over;
      const cx=axisLeft+idx*barSlot+barSlot/2;
      const barW=Math.min(26,barSlot*0.54);
      const h=o.runs>0?Math.max(5,(o.runs/max)*plotH):2;
      const y=plotBottom-h;
      return (
       <Polyline
        key={'bar'+o.over}
        points={`${cx-barW/2},${plotBottom} ${cx-barW/2},${y+4} ${cx+barW/2},${y+4} ${cx+barW/2},${plotBottom}`}
        fill={selected?'#FFCA94':'#B894FA'}
        stroke={selected?'#FFCA94':'#B894FA'}
        strokeWidth={barW>10?6:2}
        strokeLinejoin="round"
       />
      );
     })}
     {recent.map((o,idx)=>{
      if(!o.wickets)return null;
      const cx=axisLeft+idx*barSlot+barSlot/2;
      const h=o.runs>0?Math.max(5,(o.runs/max)*plotH):2;
      const cy=Math.max(7,plotBottom-h-20);
      return (
       <Circle key={'wk'+o.over} cx={cx} cy={cy} r={4.5} fill="#FF79B0"/>
      );
     })}
     {recent.map((o,idx)=>{
      const selected=o.over===active.over;
      const cx=axisLeft+idx*barSlot+barSlot/2;
      return (
       <SvgText key={'ox'+o.over} x={cx} y={plotBottom+16} fill={selected?'#FFCA94':'#D8C2F2'} fontSize={10.5} fontWeight={selected?'800':'600'} textAnchor="middle">
        {`${o.over}${o.complete?'':'*'}`}
       </SvgText>
      );
     })}
    </Svg>
    <View style={{position:'absolute',top:0,left:axisLeft,right:10,bottom:0,flexDirection:'row'}}>
     {recent.map(o=>(
      <Pressable
       key={'hit'+o.over}
       accessibilityRole="button"
       accessibilityLabel={'Over '+o.over+', '+o.runs+' runs, '+o.wickets+' wickets'}
       accessibilityState={{selected:o.over===active.over}}
       onPress={()=>setFocus(o.over===recent.at(-1)?.over?null:o.over)}
       style={{width:barSlot,height:plotBottom+24}}
      />
     ))}
    </View>
   </View>
  </ScrollView>
  <View style={{gap:8,borderTopWidth:1,borderTopColor:'#FFFFFF2E',paddingTop:10}}>
   <View style={s.between}>
    <Text style={{color:'white',fontWeight:'700',fontSize:13}}>Over {active.over} · {active.bowler}</Text>
    <Text style={{color:pale,fontSize:12,fontWeight:'600'}}>{active.runs} runs · {active.wickets} W{!active.complete?' · in progress':''}</Text>
   </View>
   <View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>{active.deliveries.map(d=><Ball key={d.number} d={d}/>)}</View>
  </View>
 </Panel>
 <Card style={{gap:14,padding:16}}>
  <View style={s.between}><Heading>Run sources</Heading><Text style={{color:palette.sub,fontSize:12}}>{windowSize?'Last '+recent.length+' overs':'Full innings'}</Text></View>
  <View style={{height:13,flexDirection:'row',gap:2,borderRadius:9,overflow:'hidden',backgroundColor:palette.divider}}>
   {sources.map(x=>x.value>0?<View key={x.name} style={{flex:x.value,backgroundColor:x.color}}/>:null)}
  </View>
  <View style={{flexDirection:'row',flexWrap:'wrap',rowGap:10,justifyContent:'space-between'}}>
   {sources.map(x=><View key={x.name} style={{width:'48%',flexDirection:'row',alignItems:'center',gap:5}}>
    <View style={{width:9,height:9,borderRadius:5,backgroundColor:x.color}}/><Text style={{flex:1,fontSize:12,color:palette.sub}}>{x.name}</Text><Text style={{fontWeight:'800',color:palette.ink}}>{x.value}</Text>
   </View>)}
  </View>
  <View style={{flexDirection:'row',backgroundColor:isDark?'#35254C':palette.accentSoft,padding:12,borderRadius:16}}>
   {[['Boundary runs',t.boundaryShare],['Dot balls',t.dotShare]].map(([label,value])=><View key={label} style={{flex:1,gap:3,alignItems:'center'}}><Text style={{fontSize:20,fontWeight:'800',color:palette.accent}}>{value===null?'—':value+'%'}</Text><Text style={{fontSize:12,color:palette.ink}}>{label}</Text></View>)}
  </View>
 </Card>
 </>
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
 if(!a.overs.length&&i.deliveries.length)return <Body muted>Ball-by-ball analytics are unavailable for this snapshot.</Body>;
 const isChaseInnings=(index===1||config.initialTarget!==undefined)&&state.target!==undefined;
 const chase=isChaseInnings?chaseStats(state.target!,i,config.overs):null;
 return <View style={{gap:12}}><InningsPicker state={state} config={config} selected={index} onChange={setSelected}/>
 {chase&&<Card style={{gap:10,padding:13}}><Heading>Chase tracker</Heading><View style={{flexDirection:'row',justifyContent:'space-between',gap:8}}>{[[chase.remaining,'Runs needed'],[chase.ballsLeft,'Balls left'],[chase.requiredRate===null?'—':chase.requiredRate.toFixed(2),'Required rate']].map(([value,name])=><View key={name} style={{alignItems:'center',flex:1,gap:3}}><Text style={{fontSize:22,fontWeight:'700',color:palette.ink}}>{value}</Text><Text style={{...small,textAlign:'center'}}>{name}</Text></View>)}</View></Card>}
 <ScoringTempo key={index} overs={a.overs}/>
 <Card style={{padding:14,gap:10}}><Heading>Full innings</Heading>
 <View style={s.between}>{[['Dot balls',a.dots],['Boundaries',i.batters.reduce((n,b)=>n+b.fours+b.sixes,0)],['Best over',a.bestOver?a.bestOver.runs+' runs':'—']].map(([title,value])=><View key={title} style={{gap:4}}><Text style={small}>{title}</Text><Text style={label}>{value}</Text></View>)}</View></Card>
 <InningsComparison state={state} config={config}/>

 <Card style={{gap:12}}><Heading>Partnerships</Heading>{a.partnerships.length?a.partnerships.map((p,n)=><View key={n} style={{gap:6}}><View style={s.between}><View style={{flex:1}}><Text style={label} numberOfLines={1}>{p.players.join(' & ')}</Text><Text style={small}>{p.balls} legal balls{p.ended?'':' · Ongoing'}</Text></View><Text style={{...label,color:palette.accent}}>{p.runs} runs</Text></View><View style={{height:7,borderRadius:4,backgroundColor:isDark?'#35254C':'#E5D6F3',overflow:'hidden'}}><View style={{height:7,width:`${p.runs/Math.max(1,...a.partnerships.map(x=>x.runs))*100}%`,backgroundColor:palette.accent,borderRadius:4}}/></View></View>):<Body muted>No deliveries yet.</Body>}</Card>
 {i.history?.length>0&&<Card style={{gap:12}}><Heading>Innings highlights</Heading>{a.topBatter&&<View style={s.between}><View style={{flex:1}}><Text style={small}>Leading batter</Text><Text style={label}>{a.topBatter.name}</Text></View><Text style={label}>{a.topBatter.runs} ({a.topBatter.balls})</Text></View>}{a.bestBowler&&<View style={s.between}><View style={{flex:1}}><Text style={small}>Leading bowler</Text><Text style={label}>{a.bestBowler.name}</Text></View><Text style={label}>{a.bestBowler.wickets}/{a.bestBowler.runs}</Text></View>}</Card>}
 </View>
}
