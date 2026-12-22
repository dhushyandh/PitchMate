import {Info} from '../components/Info';
export default function Privacy(){
 return <Info title="Privacy policy" summary="You can score locally without signing in." sections={[
 ['On your device','Pitchmate stores local names, squads, matches, tournaments and preferences in app storage or in this browser. Anyone with access to the unlocked device may see these records. Signing out leaves local scores in place.'],
 ['Accounts and backups','Google sign-in and Supabase authenticate your account. Pitchmate uses your account ID, email, name and available profile photo. A cricket profile connects you to teams and statistics. Enabling backup sends your local cricket records to your account for recovery.'],
 ['Who can see a score','Registered teammates can see roster names. Representatives and invited viewers can access shared match information. Public tournament links and exported posters may expose scores and player names beyond your team. Ask players before sharing.'],
 ['Permissions and diagnostics','The camera scans codes. Saving or sharing a poster may use your photo library or another app. The scoring service records request details such as the route, response status and timing to investigate failures.'],
 ['Managing records','Edit your profile in Profile. Manage backups in Settings. Clearing device storage can permanently remove unsynced scores. It does not erase cloud copies. Removing a team preserves historical scorecards. Request online account deletion from Settings → Delete account. Shared sporting records are reviewed before removal; offline records remain until you clear them.']
 ]}/>
}
