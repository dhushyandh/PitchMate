import {useState} from 'react';
import {Text,View,Pressable} from 'react-native';
import {useLocalSearchParams} from 'expo-router';
import {teamHistory} from '../../../shared/scoring-engine/analytics';
import {oversText,runRate} from '../../../shared/scoring-engine/index';
import {useData} from '../lib/data';
import {Back,Badge,Body,Card,Heading,Loading,Screen,s} from '../components/ui';
import {useTheme} from '../lib/theme';
export default function TeamStats(){
 const {id}=useLocalSearchParams<{id:string}>();const {data,ready,error}=useData();
 const {palette}=useTheme();
 const [mode,setMode]=useState<'Batting'|'Bowling'>('Batting');
 if(error)return <Screen><Body>{error}</Body></Screen>;
 if(!ready)return <Loading/>;
 const team=data.teams.find(t=>t.id===id);if(!team)return <Screen><Back title="Team statistics"/><Body>Team not found.</Body></Screen>;
 const h=teamHistory(data.matches,team.id);
 const order=[...h.players].sort((a,b)=>mode==='Batting'?b.runs-a.runs||b.highScore-a.highScore:b.wickets-a.wickets||b.bowledBalls-a.bowledBalls);
 const visible=order.filter(p=>mode==='Batting'?p.balls>0||p.runs>0:p.bowledBalls>0||p.conceded>0||p.wickets>0);
 const label={fontSize:12,fontWeight:'600' as const,color:palette.sub};
 return <Screen><Back title="Team statistics"/><Card style={{gap:13}}><View style={s.row}><Badge team={team} size={58}/><View style={{flex:1}}><Heading>{team.name}</Heading><Body muted>Completed local matches</Body></View></View><View style={{flexDirection:'row',gap:8}}>{[[h.completed,'Played'],[h.wins,'Wins'],[h.losses,'Losses'],[h.ties,'Ties']].map(([value,name])=><View key={name} style={{flex:1,alignItems:'center',paddingVertical:10,backgroundColor:palette.chipBg,borderColor:palette.cardBorder,borderWidth:1,borderRadius:16}}><Text style={{fontSize:23,fontWeight:'700',color:palette.ink}}>{value}</Text><Text style={label}>{name}</Text></View>)}</View></Card>
 <View style={{flexDirection:'row',backgroundColor:palette.card,borderColor:palette.cardBorder,borderWidth:1,padding:4,borderRadius:24,gap:4}}>{(['Batting','Bowling'] as const).map(t=><Pressable key={t} onPress={()=>setMode(t)} accessibilityRole="button" accessibilityState={{selected:mode===t}} style={{flex:1,backgroundColor:mode===t?palette.accent:'transparent',borderRadius:20,padding:10,alignItems:'center'}}><Text style={{fontSize:14,fontWeight:'700',color:mode===t?'white':palette.ink}}>{t}</Text></Pressable>)}</View>
 <Card style={{gap:14}}><Heading>{mode==='Batting'?'Batting leaders':'Bowling leaders'}</Heading><View style={[s.row,{gap:5}]}><Text style={{...label,flex:1}}>Player</Text>{(mode==='Batting'?['M','Runs','HS','SR']:['M','W','O','Econ']).map(t=><Text key={t} style={{...label,width:40,textAlign:'right'}}>{t}</Text>)}</View>{visible.length?visible.map(p=><View key={p.name} style={[s.row,{gap:5}]}><Text style={{flex:1,fontWeight:'700',color:palette.ink,fontSize:13}} numberOfLines={1}>{p.name}</Text>{(mode==='Batting'?[p.matches,p.runs,p.highScore,p.balls?(p.runs*100/p.balls).toFixed(1):'—']:[p.matches,p.wickets,oversText(p.bowledBalls),p.bowledBalls?runRate(p.conceded,p.bowledBalls):'—']).map((v,n)=><Text key={n} style={{width:40,textAlign:'right',fontSize:12,color:palette.ink}}>{v}</Text>)}</View>):<Body muted>{h.completed?'No recorded performances.':'Complete a match with this saved team to see player statistics.'}</Body>}</Card>
 <Body muted>Only completed matches saved on this device with this team are included. Player names are matched within the team; use consistent names for accurate totals.</Body>
 </Screen>
}
