import {Text,View} from 'react-native';
import {nrrText,type Leader,type Standing} from '../../../shared/tournament/index';
import {oversText,runRate} from '../../../shared/scoring-engine/index';
import {Badge,Card,s} from './ui';
import {useTheme} from '../lib/theme';
export function Standings({rows}:{rows:Standing[]}){
 const {palette}=useTheme();
 const meta={color:palette.sub,fontSize:12,fontWeight:'600' as const};
 const cols=[['P','played'],['W','wins'],['L','losses'],['T','ties'],['NR','noResults'],['Pts','points']] as const;
 return <Card style={{padding:10,gap:8}}><View style={{flexDirection:'row',alignItems:'center',gap:1,paddingVertical:6}}><Text style={{...meta,width:21}}>#</Text><Text style={{...meta,flex:1}}>Team</Text>{cols.map(([label])=><Text key={label} style={{...meta,width:26,textAlign:'center'}}>{label}</Text>)}<Text style={{...meta,width:56,textAlign:'right'}}>NRR</Text></View>
  {rows.map((row,n)=><View key={row.team.id} style={{flexDirection:'row',alignItems:'center',gap:1,paddingVertical:10,borderTopWidth:1,borderColor:palette.divider,backgroundColor:n===0?palette.accentSoft:'transparent',borderRadius:8}}><Text style={{fontSize:12,fontWeight:'800',color:palette.accent,width:21,textAlign:'center'}}>{n+1}</Text><View style={{flex:1,flexDirection:'row',alignItems:'center',gap:4}}><Badge team={row.team} size={25}/><Text style={{flex:1,fontSize:12,fontWeight:'700',color:palette.ink}} numberOfLines={2}>{row.team.name}</Text></View>{cols.map(([label,key])=><Text key={label} style={{width:26,textAlign:'center',fontVariant:['tabular-nums'],fontSize:12,fontWeight:key==='points'?'800':'500',color:key==='points'?palette.accent:palette.ink}}>{row[key]}</Text>)}<Text style={{width:56,textAlign:'right',fontSize:12,fontWeight:'700',color:row.nrr===null?palette.sub:row.nrr>=0?palette.green:palette.pink}}>{nrrText(row.nrr)}</Text></View>)}
 </Card>
}
export function LeaderCard({p,rank,mode}:{p:Leader;rank:number;mode:'Runs'|'Wickets'}){
 const {palette}=useTheme();
 const meta={color:palette.sub,fontSize:12,fontWeight:'600' as const};
 return <Card style={{padding:13,gap:7}}><View style={s.row}><View style={{width:26,height:26,borderRadius:13,backgroundColor:rank===1?palette.accentSoft:palette.chipBg,alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:12,color:palette.accent,fontWeight:'800'}}>{rank}</Text></View><Badge team={p.team} size={38}/><View style={{flex:1,gap:2}}><Text style={[s.label,{color:palette.ink}]}>{p.name}</Text><Text style={meta}>{p.team.name} · {p.matches} matches</Text></View><View style={{alignItems:'flex-end'}}><Text style={{fontSize:26,letterSpacing:-1,fontWeight:'800',color:palette.accent}}>{mode==='Runs'?p.runs:p.wickets}</Text><Text style={meta}>{mode.toLowerCase()}</Text></View></View><View style={{flexDirection:'row',justifyContent:'space-between',paddingLeft:30}}>{(mode==='Runs'?[['Highest',p.highScore],['SR',p.balls?(p.runs*100/p.balls).toFixed(1):'—'],['4s / 6s',p.fours+' / '+p.sixes]]:[['Overs',oversText(p.bowledBalls)],['Runs',p.conceded],['Econ',p.bowledBalls?runRate(p.conceded,p.bowledBalls):'—']]).map(([label,v])=><View key={label} style={{gap:2,alignItems:'center'}}><Text style={meta}>{label}</Text><Text style={{fontSize:13,fontWeight:'700',color:palette.ink}}>{v}</Text></View>)}</View></Card>
}
