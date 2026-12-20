import {useState} from 'react';
import {Pressable,ScrollView,Text,View} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {analyzeInnings,chaseStats,type OverSummary} from '../../../shared/scoring-engine/analytics';
import {oversText,runRate,type DeliveryRecord,type Innings,type MatchConfig,type ScoreState} from '../../../shared/scoring-engine/index';
import {Badge,Body,Card,Heading,s,colors} from './ui';

export type MatchTab='Scoring'|'Scorecard'|'Analytics';
const small={fontSize:12,color:colors.sub,fontWeight:'600' as const};
const label={fontSize:14,fontWeight:'700' as const,color:colors.ink};
const divider={height:1,backgroundColor:'#E1D4EC'};
export function MatchTabs({tabs,selected,onChange}:{tabs:MatchTab[];selected:MatchTab;onChange:(tab:MatchTab)=>void}){
 return <View style={{flexDirection:'row',backgroundColor:'#FFFFFF94',padding:4,borderRadius:24,gap:4}}>{tabs.map(t=><Pressable key={t} accessibilityRole="button" accessibilityState={{selected:selected===t}} onPress={()=>onChange(t)} style={{flex:1,borderRadius:21,backgroundColor:selected===t?colors.accent:'transparent',alignItems:'center',justifyContent:'center',minHeight:39,paddingHorizontal:4}}><Text style={{fontSize:13,fontWeight:'700',color:selected===t?'white':colors.ink}}>{t}</Text></Pressable>)}</View>
}
export function InningsPicker({state,config,selected,onChange}:{state:ScoreState;config:MatchConfig;selected:number;onChange:(index:number)=>void}){
 if(!state.innings.length)return null;
 return <View style={{flexDirection:'row',gap:7}}>{state.innings.map((i,n)=><Pressable key={n} accessibilityRole="button" accessibilityState={{selected:selected===n}} accessibilityLabel={config.teams[i.batting].name+' innings '+(n+1)} onPress={()=>onChange(n)} style={{flex:1,backgroundColor:selected===n?'#E8D6FA':'#FFFFFF99',borderColor:selected===n?'#B896DE':'#FFFFFF',borderWidth:1,borderRadius:18,padding:9,flexDirection:'row',alignItems:'center',gap:8}}><Badge team={config.teams[i.batting]} size={31}/><View style={{flex:1}}><Text style={label} numberOfLines={1}>{config.teams[i.batting].name}</Text><Text style={small}>{i.runs}/{i.wickets} · {oversText(i.balls)} ov</Text></View>{selected===n&&<Ionicons name="checkmark-circle" color={colors.accent} size={17}/>}</Pressable>)}</View>;
}
function Ball({d}:{d:DeliveryRecord}){
 const highlight=!d.extra&&(d.batRuns===4||d.batRuns===6);
 const bg=d.dismissal?'#F8D3DE':d.extra?'#F6E2BE':highlight?'#DCC5F8':'#FFFFFFD9';
 return <View style={{minWidth:31,height:31,borderRadius:16,paddingHorizontal:6,alignItems:'center',justifyContent:'center',backgroundColor:bg}}><Text style={{fontSize:11,fontWeight:'700',color:d.dismissal?'#A52343':d.extra?'#875717':highlight?'#61369B':colors.ink}}>{d.label}</Text></View>
}
function deliveryText(d:DeliveryRecord){
 if(d.dismissal)return 'Wicket · '+d.dismissal.replace('-',' ');
 if(d.extra){const name={'wide':'Wide','no-ball':'No-ball','bye':'Bye','leg-bye':'Leg-bye'}[d.extra];return name+' · '+d.runs+' run'+(d.runs===1?'':'s')+(d.extra==='no-ball'&&d.batRuns?' ('+d.batRuns+' off bat)':'')}
 return d.runs===0?'Dot ball':d.batRuns===4?'Four':d.batRuns===6?'Six':d.runs+' run'+(d.runs===1?'':'s');
}
export function OverHistory({innings}:{innings:Innings}){
 const a=analyzeInnings(innings);const [expanded,setExpanded]=useState<number|null>(null);const [limit,setLimit]=useState(8);
 return <View style={{gap:9}}><View style={s.between}><Heading>Over history</Heading><Text style={small}>{a.overs.length?'Latest first':''}</Text></View>
 {!a.overs.length&&<Card><Body muted>{innings.deliveries.length?'Detailed history is unavailable for this snapshot.':'No deliveries yet.'}</Body></Card>}
 {[...a.overs].reverse().slice(0,limit).map(o=><Card key={o.over} style={{padding:13,gap:11}}><Pressable accessibilityRole="button" accessibilityLabel={(expanded===o.over?'Collapse':'Expand')+' over '+o.over} accessibilityState={{expanded:expanded===o.over}} onPress={()=>setExpanded(expanded===o.over?null:o.over)}><View style={s.between}><View style={{flex:1,gap:3}}><View style={[s.row,{gap:7}]}><Text style={label}>Over {o.over}</Text>{!o.complete&&<Text style={{...small,color:colors.accent}}>{innings.ended?'Partial':'In progress'}</Text>}</View><Text style={small}>{o.bowler} · {o.runs} runs · {o.wickets} W</Text></View><View style={{alignItems:'flex-end'}}><Text style={{fontSize:21,fontWeight:'700',color:colors.ink}}>{o.total}/{o.totalWickets}</Text><Text style={small}>{o.legalBalls}/6 legal balls</Text></View><Ionicons name={expanded===o.over?'chevron-up':'chevron-down'} size={19} color={colors.accent}/></View></Pressable>
 <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{o.deliveries.map(d=><Ball d={d} key={d.number}/>)}</View>
 {expanded===o.over&&<><View style={divider}/>{o.deliveries.map(d=><View key={d.number} style={{gap:5}}><View style={[s.row,{gap:9}]}><Text style={{...small,width:36}}>{d.over-1}.{d.ball}{!d.legal?'*':''}</Text><Ball d={d}/><View style={{flex:1,gap:4}}><Text style={label}>{deliveryText(d)}</Text><Text style={small} numberOfLines={2}>{d.bowler} to {d.batter}</Text></View><Text style={small}>{d.totalAfter}/{d.wicketsAfter}</Text></View></View>)}{o.deliveries.some(d=>!d.legal)&&<Text style={small}>* Extra delivery; does not advance the legal-ball count.</Text>}</>}
 </Card>)}
 {a.overs.length>limit&&<Pressable accessibilityRole="button" onPress={()=>setLimit(v=>v+8)} style={{padding:12,alignItems:'center'}}><Text style={{color:colors.accent,fontWeight:'700'}}>Show {Math.min(8,a.overs.length-limit)} more overs</Text></Pressable>}
 {a.falls.length>0&&<Card style={{gap:12}}><Heading>Fall of wickets</Heading>{a.falls.map(f=><View key={f.wicket} style={s.between}><View style={{flex:1}}><Text style={label}>{f.batter}</Text><Text style={small}>{f.dismissal.replace('-',' ')} · {f.overs} ov</Text></View><Text style={label}>{f.score}/{f.wicket}</Text></View>)}</Card>}
 </View>
}
function Metric({name,value,detail}:{name:string;value:string|number;detail?:string}){
 return <Card style={{flex:1,padding:12,gap:4,borderRadius:20}}><Text style={small}>{name}</Text><Text style={{fontSize:25,fontWeight:'700',letterSpacing:-.8,color:colors.ink}} numberOfLines={1}>{value}</Text>{detail&&<Text style={small} numberOfLines={1}>{detail}</Text>}</Card>
}
function RunsChart({overs}:{overs:OverSummary[]}){
 const max=Math.max(1,...overs.map(o=>o.runs));const best=Math.max(...overs.map(o=>o.runs),0);
 return <Card style={{gap:12,padding:14}}><View style={s.between}><Heading>Runs per over</Heading><Text style={small}>Total runs</Text></View>{!overs.length?<Body muted>No deliveries yet.</Body>:<ScrollView horizontal showsHorizontalScrollIndicator={overs.length>7} contentContainerStyle={{alignItems:'flex-end',gap:8,flexGrow:1,paddingBottom:4}}>{overs.map(o=><View key={o.over} style={{flex:overs.length<=6?1:0,width:overs.length>6?44:undefined,minWidth:38,alignItems:'center',gap:5}} accessibilityLabel={'Over '+o.over+', '+o.runs+' runs'}><Text style={label}>{o.runs}</Text><View style={{height:94,width:'100%',justifyContent:'flex-end',backgroundColor:'#E6D7F368',borderRadius:10,overflow:'hidden'}}><View style={{height:Math.max(3,o.runs/max*94),backgroundColor:o.runs===best?'#8852C5':'#C596E7',borderRadius:10}}/></View><Text style={small}>{o.over}{!o.complete?'*':''}</Text></View>)}</ScrollView>}{overs.some(o=>!o.complete)&&<Text style={small}>* Partial over</Text>}</Card>
}
function InningsComparison({state,config}:{state:ScoreState;config:MatchConfig}){
 if(state.innings.length<2)return null;
 const [a,b]=state.innings,first=analyzeInnings(a).overs,second=analyzeInnings(b).overs;
 const count=Math.max(first.length,second.length),max=Math.max(1,a.runs,b.runs);
 const colorA='#8751C6',colorB='#C479B4';
 return <Card style={{gap:12,padding:14}}><Heading>Innings comparison</Heading><View style={{flexDirection:'row',gap:12}}>{[a,b].map((i,n)=><View key={n} style={{flex:1,flexDirection:'row',alignItems:'center',gap:6}}><View style={{width:9,height:9,borderRadius:5,backgroundColor:n?colorB:colorA}}/><Text style={{...small,flex:1}} numberOfLines={1}>{config.teams[i.batting].name}</Text></View>)}</View>
 <Text style={small}>Cumulative score at each over</Text>
 {count===0?<Body muted>No deliveries recorded.</Body>:<ScrollView horizontal showsHorizontalScrollIndicator={count>6} contentContainerStyle={{alignItems:'flex-end',gap:9,flexGrow:1,paddingBottom:4}}>{Array.from({length:count},(_,idx)=><View key={idx} style={{flex:count<=5?1:0,width:count>5?60:undefined,minWidth:49,gap:5,alignItems:'center'}}><View style={{height:116,flexDirection:'row',alignItems:'flex-end',gap:4,justifyContent:'center'}}>{[first[idx],second[idx]].map((o,n)=>o?<View key={n} style={{width:22,alignItems:'center',gap:3}}><Text style={{...small,fontSize:10}}>{o.total}</Text><View style={{height:Math.max(3,o.total/max*88),width:20,borderRadius:6,backgroundColor:n?colorB:colorA,opacity:o.complete?1:.62}}/></View>:<View key={n} style={{width:22}}/>)}</View><Text style={small}>{idx+1}</Text></View>)}</ScrollView>}
 {(first.some(o=>!o.complete)||second.some(o=>!o.complete))&&<Text style={small}>Lighter bars indicate partial overs.</Text>}</Card>
}
export function MatchAnalytics({state,config}:{state:ScoreState;config:MatchConfig}){
 const [selected,setSelected]=useState<number|null>(null);const index=Math.min(selected??state.innings.length-1,state.innings.length-1),i=state.innings[index];
 if(!i)return <Card><Body muted>Analytics will appear after the innings starts.</Body></Card>;
 const a=analyzeInnings(i),chase=index===1&&state.target!==undefined?chaseStats(state.target,i,config.overs):null;
 return <View style={{gap:12}}><InningsPicker state={state} config={config} selected={index} onChange={setSelected}/>
 {chase&&<Card style={{gap:10,padding:13}}><Heading>Chase tracker</Heading><View style={{flexDirection:'row',justifyContent:'space-between',gap:8}}>{[[chase.remaining,'Runs needed'],[chase.ballsLeft,'Balls left'],[chase.requiredRate===null?'—':chase.requiredRate.toFixed(2),'Required rate']].map(([value,name])=><View key={name} style={{alignItems:'center',flex:1,gap:3}}><Text style={{fontSize:22,fontWeight:'700',color:colors.ink}}>{value}</Text><Text style={{...small,textAlign:'center'}}>{name}</Text></View>)}</View></Card>}
 <View style={{flexDirection:'row',gap:9}}><Metric name="Run rate" value={runRate(i.runs,i.balls)}/><Metric name="Dot balls" value={a.dots} detail="Legal balls, zero runs"/></View>
 <View style={{flexDirection:'row',gap:9}}><Metric name="Boundaries" value={a.fours+a.sixes} detail={a.fours+' fours · '+a.sixes+' sixes'}/><Metric name="Best over" value={a.bestOver?a.bestOver.runs+' runs':'—'} detail={a.bestOver?'Over '+a.bestOver.over:undefined}/></View>
 <RunsChart overs={a.overs}/>
 <InningsComparison state={state} config={config}/>
 <Card style={{gap:12}}><Heading>Partnerships</Heading>{a.partnerships.length?a.partnerships.map((p,n)=><View key={n} style={{gap:6}}><View style={s.between}><View style={{flex:1}}><Text style={label} numberOfLines={1}>{p.players.join(' & ')}</Text><Text style={small}>{p.balls} legal balls{p.ended?'':' · Ongoing'}</Text></View><Text style={{...label,color:colors.accent}}>{p.runs} runs</Text></View><View style={{height:7,borderRadius:4,backgroundColor:'#E5D6F3',overflow:'hidden'}}><View style={{height:7,width:`${p.runs/Math.max(1,...a.partnerships.map(x=>x.runs))*100}%`,backgroundColor:'#A46BCF',borderRadius:4}}/></View></View>):<Body muted>No deliveries yet.</Body>}</Card>
 {i.history?.length>0&&<Card style={{gap:12}}><Heading>Innings highlights</Heading>{a.topBatter&&<View style={s.between}><View style={{flex:1}}><Text style={small}>Leading batter</Text><Text style={label}>{a.topBatter.name}</Text></View><Text style={label}>{a.topBatter.runs} ({a.topBatter.balls})</Text></View>}{a.bestBowler&&<View style={s.between}><View style={{flex:1}}><Text style={small}>Leading bowler</Text><Text style={label}>{a.bestBowler.name}</Text></View><Text style={label}>{a.bestBowler.wickets}/{a.bestBowler.runs}</Text></View>}</Card>}
 </View>
}
