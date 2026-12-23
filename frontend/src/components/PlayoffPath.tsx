import {Text,View} from 'react-native';
import {slotLabel,type FixtureView} from '../../../shared/tournament/index';
import {Body,Card,Heading} from './ui';
import {useTheme} from '../lib/theme';

export function PlayoffPath({fixtures}:{fixtures:FixtureView[]}){
 const {palette}=useTheme();
 const league=fixtures.filter(f=>f.stage==='league');
 const played=league.filter(f=>f.status==='completed'||f.status==='no-result').length;
 return <Card style={{gap:10}}>
  <Heading>Road to the final</Heading>
  <Body muted>{played===league.length?'League complete':played+' of '+league.length+' league games decided · Top four provisional'}</Body>
  <View style={{backgroundColor:palette.chipBg,height:5,borderRadius:4}}>
   <View style={{width:`${100*played/Math.max(1,league.length)}%`,backgroundColor:palette.accent,height:5,borderRadius:4}}/>
  </View>
  <Body>{fixtures.some(f=>f.key==='S1')?'First plays fourth and second plays third. Both winners reach the final.':'The top two play for a place in the final. The loser plays the Eliminator winner for the other spot.'}</Body>
  {fixtures.filter(f=>f.stage!=='league').map(f=>
   <View key={f.key} style={{gap:4,borderTopWidth:1,borderColor:palette.cardBorder,paddingTop:10}}>
    <Text style={{fontWeight:'800',color:palette.accent}}>{f.key} · {f.roundLabel}</Text>
    <Body>{f.teams[0]?.name??slotLabel(f.a)} vs {f.teams[1]?.name??slotLabel(f.b)}</Body>
    <Body muted>{f.winnerId?'Won by '+f.teams.find(team=>team?.id===f.winnerId)?.name:f.status==='tie-break'?'Tie-break required':f.status==='waiting'?'Awaiting results':f.status==='ready'?'Ready to score':f.status==='live'?'Live':'Review required'}</Body>
   </View>)}
 </Card>
}
