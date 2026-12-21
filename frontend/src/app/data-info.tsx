import {Back,Body,Card,Heading,Screen} from '../components/ui';
export default function DataInfo(){
 return <Screen compact><Back title="Data & account"/>
  <Card><Heading>Local matches</Heading><Body>Local scorecards, tournaments, team lists, your local name and preferences are stored on this device. Signing out does not erase them. Clearing the app’s storage or uninstalling it can remove records not successfully backed up. Enable Cloud backup to recover personal records on another phone.</Body></Card>
  <Card><Heading>Google account</Heading><Body>When you sign in, Pitchmate uses your Google identity to authenticate with its cloud service. Your cricket profile is used for registered teams and verified cricket records. You can sign out from Settings.</Body></Card>
  <Card><Heading>Shared scorecards</Heading><Body>Shared matches are stored online. Team representatives have scoring permissions, and viewers with an invitation can follow the scorecard. Send invitations only to the people you intend to give access.</Body></Card>
  <Card><Heading>Career statistics</Heading><Body>Verified shared matches with linked registered players contribute to career statistics. Backed-up local matches and linked squad aliases contribute to your personal career after recovery. They do not automatically become verified records.</Body></Card>
 </Screen>;
}
