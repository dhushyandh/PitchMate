import {Text} from 'react-native';
import {Back,Body,Card,Heading,Screen,Action} from './ui';
import {Kicker,Panel} from './Highlights';
import {router} from 'expo-router';
export function Info({title,summary,sections}:{title:string;summary:string;sections:[string,string][]}){
 return <Screen compact><Back title={title}/><Panel><Kicker>PITCHMATE</Kicker><Text style={{color:'white',fontSize:21,fontWeight:'700',lineHeight:29}}>{summary}</Text></Panel>
 {sections.map(([key,body])=><Card key={key} style={{gap:7}}><Heading>{key}</Heading><Body>{body}</Body></Card>)}
 <Action label="Get support" secondary icon="help-circle-outline" onPress={()=>router.push('/support')}/></Screen>
}
