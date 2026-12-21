import {useState} from 'react';
import {Pressable,Text,Share,Platform,View} from 'react-native';
import {router} from 'expo-router';
import Constants from 'expo-constants';
import Ionicons from '@expo/vector-icons/Ionicons';
import {Action,Back,Body,Card,Field,Heading,Screen,s} from '../components/ui';
import {useFeedback} from '../components/Feedback';
import {useTheme} from '../lib/theme';
const topics=[
 ['Can I score offline?','Yes. Create a local match before play. For shared matches, reconnect and retry the pending update before scoring the next ball.'],
 ['How do I correct a delivery?','Select Undo on the scoring screen and confirm. Shared matches restrict undo after handover or result confirmation.'],
 ['Where are my scores?','Open Matches on the original device. For cloud records, sign in with the same account and check Cloud backup. Avoid clearing storage while troubleshooting.'],
 ['How do I change team roles?','Open Teams and select a squad. Tap C for captain or WK for wicketkeeper. Save local changes. Only the creator can edit a registered squad.'],
 ['How do I request a data change?','Contact the operator who supplied your build privately. Describe the change without sending passwords, access codes or match invitations.']
];
export default function Support(){
 const {palette}=useTheme();
 const [open,setOpen]=useState(0),[issue,setIssue]=useState('');
 const {notify}=useFeedback();
 const report='Pitchmate '+(Constants.expoConfig?.version??'')+' · '+Platform.OS+'\n'+issue.trim();
 async function share(){
  try{await Share.share({message:report})}catch{notify({title:'Select and copy the report below',tone:'info'})}
 }
 return <Screen compact><Back title="Support"/><Heading>Match day help</Heading>
 <Card>{topics.map(([question,answer],i)=><View key={question} style={{gap:6}}><Pressable accessibilityRole="button" accessibilityState={{expanded:open===i}} onPress={()=>setOpen(open===i?-1:i)} style={[s.between,{minHeight:44}]}><Text style={[s.label,{color:palette.ink,flex:1}]}>{question}</Text><Ionicons name={open===i?'remove':'add'} size={20} color={palette.accent}/></Pressable>{open===i&&<Body muted>{answer}</Body>}</View>)}</Card>
 <Action label="Open scoring guide" secondary onPress={()=>router.push('/help')}/>
 <Card><Heading>Report a problem</Heading><Body muted>Describe the steps and what went wrong. Leave out personal details and invite codes.</Body>
 <Field label="What happened?" value={issue} onChangeText={setIssue} multiline maxLength={1500} style={{minHeight:96,textAlignVertical:'top'}}/>
 {!!issue.trim()&&<Text selectable style={[s.body,{color:palette.ink}]}>{report}</Text>}
 <Body muted>Share or copy this report for the person who gave you the app. Nothing is sent automatically.</Body>
 <Action label="Share report" disabled={!issue.trim()} icon="share-outline" onPress={()=>void share()}/></Card></Screen>
}
