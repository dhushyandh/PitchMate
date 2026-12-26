import {ScrollView,Text,View,useWindowDimensions} from 'react-native';
import {nrrText,type Leader,type Standing} from '../../../shared/tournament/index';
import {oversText,runRate} from '../../../shared/scoring-engine/index';
import {Badge,Card,s} from './ui';
import {PlayerAvatar} from './PlayerAvatar';
import {useTheme} from '../lib/theme';

export function Standings({rows,cut=2}:{rows:Standing[];cut?:number}){
 const {palette,isDark}=useTheme();
 const {width}=useWindowDimensions();
 const compact=width<460;
 const meta={color:palette.sub,fontSize:11,fontWeight:'700' as const};
 const cols=[
  {label:'P',key:'played',w:30},
  {label:'W',key:'wins',w:30},
  {label:'L',key:'losses',w:30},
  {label:'T',key:'ties',w:28},
  {label:'NR',key:'noResults',w:32},
  {label:'Pts',key:'points',w:38},
 ] as const;
 const tableMinWidth=compact?430:undefined;

 return (
  <Card style={{padding:0,overflow:'hidden',gap:0}}>
   <ScrollView
    horizontal
    showsHorizontalScrollIndicator={compact}
    contentContainerStyle={{flexGrow:1,paddingHorizontal:10,paddingVertical:10}}
   >
    <View style={{flex:1,minWidth:tableMinWidth,gap:4}}>
     <View style={{flexDirection:'row',alignItems:'center',paddingVertical:7,paddingHorizontal:6}}>
      <Text style={{...meta,width:24}}>#</Text>
      <Text style={{...meta,flex:1,minWidth:138,paddingRight:6}}>Team</Text>
      {cols.map(c=>(
       <Text key={c.label} style={{...meta,width:c.w,textAlign:'center'}}>{c.label}</Text>
      ))}
      <Text style={{...meta,width:62,textAlign:'right'}}>NRR</Text>
     </View>

     {rows.map((row,n)=>{
      const qualified=!row.disqualified&&n<cut;
      return (
       <View
        key={row.team.id}
        style={{
         flexDirection:'row',
         alignItems:'center',
         paddingVertical:10,
         paddingHorizontal:6,
         borderTopWidth:n===0?0:1,
         borderColor:palette.divider,
         backgroundColor:n===0?palette.accentSoft:qualified?(isDark?'#251936':'#F7F0FC'):'transparent',
         borderRadius:10,
         borderLeftWidth:qualified?3:0,
         borderLeftColor:n===0?palette.accent:palette.green,
        }}
       >
        <Text
         style={{
          fontSize:12,
          fontWeight:'800',
          color:n===0?palette.accent:qualified?palette.green:palette.sub,
          width:24,
          textAlign:'center',
          fontVariant:['tabular-nums'],
         }}
        >
         {n+1}
        </Text>
        <View style={{flex:1,minWidth:138,flexDirection:'row',alignItems:'center',gap:7,paddingRight:6}}>
         <Badge team={row.team} size={26}/>
         <Text
          style={{flex:1,fontSize:12.5,fontWeight:'700',color:palette.ink}}
          numberOfLines={1}
         >
          {row.disqualified?'DQ · ':''}{row.team.name}
         </Text>
        </View>
        {cols.map(c=>{
         const isPts=c.key==='points';
         return (
          <View key={c.label} style={{width:c.w,alignItems:'center',justifyContent:'center'}}>
           {isPts?(
            <View style={{minWidth:28,paddingHorizontal:6,paddingVertical:2,borderRadius:8,backgroundColor:palette.accentSoft,alignItems:'center'}}>
             <Text style={{fontVariant:['tabular-nums'],fontSize:12,fontWeight:'800',color:palette.accent}}>
              {row[c.key]}
             </Text>
            </View>
           ):(
            <Text style={{textAlign:'center',fontVariant:['tabular-nums'],fontSize:12,fontWeight:'600',color:palette.ink}}>
             {row[c.key]}
            </Text>
           )}
          </View>
         );
        })}
        <Text
         style={{
          width:62,
          textAlign:'right',
          fontVariant:['tabular-nums'],
          fontSize:12,
          fontWeight:'700',
          color:row.nrr===null?palette.sub:row.nrr>=0?palette.green:palette.pink,
         }}
        >
         {nrrText(row.nrr)}
        </Text>
       </View>
      );
     })}
    </View>
   </ScrollView>
   {compact&&(
    <View style={{paddingHorizontal:14,paddingBottom:8,paddingTop:2,borderTopWidth:1,borderColor:palette.divider}}>
     <Text style={{fontSize:10.5,fontWeight:'600',color:palette.sub,textAlign:'center'}}>
      Swipe horizontally to view full stats
     </Text>
    </View>
   )}
  </Card>
 );
}
export function LeaderCard({p,rank,mode}:{p:Leader;rank:number;mode:'Runs'|'Wickets'}){
 const {palette}=useTheme();
 const meta={color:palette.sub,fontSize:11.5,fontWeight:'600' as const};
 const metrics=mode==='Runs'
  ?[['Highest',p.highScore],['SR',p.balls?(p.runs*100/p.balls).toFixed(1):'—'],['4s / 6s',p.fours+' / '+p.sixes]]
  :[['Overs',oversText(p.bowledBalls)],['Runs',p.conceded],['Econ',p.bowledBalls?runRate(p.conceded,p.bowledBalls):'—']];
 return (
  <Card style={{padding:13,gap:10}}>
   <View style={[s.row,{gap:10}]}>
    <View style={{width:26,height:26,borderRadius:13,backgroundColor:rank===1?palette.accentSoft:palette.chipBg,alignItems:'center',justifyContent:'center'}}>
     <Text style={{fontSize:12,color:rank===1?palette.accent:palette.sub,fontWeight:'800'}}>{rank}</Text>
    </View>
    <PlayerAvatar name={p.name} size={44} borderColor={rank===1?palette.accent:palette.cardBorder} borderWidth={rank===1?2:1}/>
    <View style={{flex:1,gap:2,minWidth:0}}>
     <Text style={[s.label,{color:palette.ink}]} numberOfLines={1}>{p.name}</Text>
     <Text style={meta} numberOfLines={1}>{p.team.name} · {p.matches} {p.matches===1?'match':'matches'}</Text>
    </View>
    <View style={{alignItems:'flex-end'}}>
     <Text style={{fontSize:26,letterSpacing:-1,fontWeight:'800',color:palette.accent,fontVariant:['tabular-nums']}}>{mode==='Runs'?p.runs:p.wickets}</Text>
     <Text style={meta}>{mode.toLowerCase()}</Text>
    </View>
   </View>
   <View style={{flexDirection:'row',borderTopWidth:1,borderTopColor:palette.divider,paddingTop:8}}>
    {metrics.map(([label,v],idx)=>(
     <View key={label} style={{flex:1,alignItems:'center',gap:2,borderLeftWidth:idx===0?0:1,borderLeftColor:palette.divider}}>
      <Text style={meta}>{label}</Text>
      <Text style={{fontSize:13,fontWeight:'800',color:palette.ink,fontVariant:['tabular-nums']}}>{v}</Text>
     </View>
    ))}
   </View>
  </Card>
 );
}
