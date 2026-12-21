import {useState} from 'react';
import {Pressable,Text} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {Back,Body,Card,Heading,Screen,s} from '../components/ui';
import {useTheme} from '../lib/theme';
const questions=[
 {title:'Can I score without internet?',answer:'Yes. Create a local match, enter both team names, select overs and start scoring. The scorecard is saved on this device. Shared matches, registered teams and verified career records need internet.'},
 {title:'Do I need to create a team?',answer:'No. Enter team and player names directly during scoring, or select an existing team to reuse its roster.'},
 {title:'How do tournaments work?',answer:'Open Tournaments from Home or Matches, select squads and a format, then start a fixture. Completed local scorecards update the standings and player leaders automatically. Tournaments work offline; optional private backup recovers them on another phone.'},
 {title:'How does scoring handover work?',answer:'Create a shared match while signed in. Invite the other team representative through the match access screen. Only the active scorer can edit the scorecard. At the innings break, confirm the completed innings to transfer control to the other representative. If they are unavailable, the permitted fallback option can be used.'},
 {title:'Can friends watch the score?',answer:'Open a shared match and generate a viewer invitation. Friends can scan the QR or use the match ID and PIN. Viewers can follow the live scorecard without editing it.'},
 {title:'What if I enter the wrong score?',answer:'Tap Undo and confirm the last action. The scorecard and its statistics are recalculated. During a shared match, wait until the correction is confirmed before adding another delivery.'},
 {title:'How do player records update?',answer:'Sign in, create your cricket profile and join a registered team. Your verified batting and bowling records are calculated from completed shared matches with linked players. Local scores are not automatically added to a registered player career.'},
 {title:'How can I share my result?',answer:'Open the finished scorecard and tap Share. Choose a match result, scorecard or player-award poster, then save or share the image.'},
];
export default function Help(){
 const {palette}=useTheme();
 const [selected,setSelected]=useState<number|null>(0);
 return <Screen compact><Back title="Scoring guide"/><Heading>How Pitchmate works</Heading>{questions.map((item,i)=><Card key={item.title} style={{gap:10}}><Pressable accessibilityRole="button" accessibilityState={{expanded:selected===i}} onPress={()=>setSelected(n=>n===i?null:i)} style={s.row}><Text style={[s.label,{color:palette.ink,flex:1}]}>{item.title}</Text><Ionicons name={selected===i?'chevron-up':'chevron-down'} size={19} color={palette.accent}/></Pressable>{selected===i&&<Body>{item.answer}</Body>}</Card>)}</Screen>;
}
