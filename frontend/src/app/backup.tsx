import {useOnPull} from '../components/Refresh';
import {useState} from 'react';
import {Text,View} from 'react-native';
import {router} from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {LinearGradient} from 'expo-linear-gradient';
import {Action,Back,Body,Card,Heading,Loading,Screen,s} from '../components/ui';
import {useTheme} from '../lib/theme';
import {useData} from '../lib/data';
import {useCloud} from '../lib/cloud';
import {useBackup} from '../lib/backup';
import {backupTitle,pendingCount} from '../lib/backup-state';
import {useFeedback} from '../components/Feedback';
import {derive,oversText} from '../../../shared/scoring-engine/index';
import type {BackupRecord} from '../../../shared/backup/types';
import type {BackupConflict} from '../lib/backup-sync';

function describe(r:BackupRecord){
 if(r.kind==='match'){const state=derive(r.match);return state.innings.length?state.innings.map(i=>r.match.config.teams[i.batting].name+' '+i.runs+'/'+i.wickets+' ('+oversText(i.balls)+' ov)').join(' · '):'Not started'}
 if(r.kind==='team')return r.team.deleted?'Squad deleted. Match history kept.':r.team.players.join(', ')||'No saved players';
 if(r.kind==='tournament')return r.tournament.teams.length+' squads · '+r.tournament.format+' · '+Object.keys(r.tournament.edits).length+' fixture edits';
 if(r.kind==='identity')return r.link.names.join(', ');
 return r.name||'No local name';
}
export default function BackupScreen(){
 const {recoveryCount,data,ready}=useData();const {session}=useCloud();const {palette,isDark}=useTheme();const {status,message,conflicts,syncNow,enable,pause,resolve}=useBackup();const {notify}=useFeedback();
 const [confirm,setConfirm]=useState<{conflict:BackupConflict;choice:'local'|'cloud'}|null>(null),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false);
 useOnPull(syncNow);
 if(!ready)return <Loading/>;
 const connected=!!session&&data.backup.ownerId===session.user.id;
 const locked=!!data.backup.ownerId&&!connected;
 const enabled=connected&&data.backup.enabled;
 const working=busy||status==='syncing';
 const waiting=pendingCount(data);
 const action=async(fn:()=>Promise<void>)=>{setBusy(true);try{await fn()}catch(e){notify({title:'Could not complete backup action',detail:e instanceof Error?e.message:'Try again.',tone:'error'})}finally{setBusy(false)}};
 const stateName=!session?'Sign in to back up':locked?'Another account connected':!enabled?(connected?'Backup paused':'Backup off'):status==='syncing'?'Syncing records…':status==='unavailable'?'Waiting for connection':conflicts.length?'Review conflicts':waiting?'Backup pending':status==='synced'?'Backup up to date':'Ready to sync';
 return <Screen compact><Back title="Cloud backup"/>
 {recoveryCount>0&&<Card><Heading>Backup paused for recovery</Heading><Body>{recoveryCount} saved {recoveryCount===1?'match is':'matches are'} unreadable. The original data is still on this device. You can keep scoring other matches. Do not clear storage.</Body></Card>}
  <LinearGradient colors={['#2E2044','#7146A9','#9C69CA']} style={{borderRadius:27,padding:20,gap:14}}>
   <View style={{flexDirection:'row',alignItems:'center',gap:12}}><View style={{backgroundColor:'#FFFFFF26',borderRadius:19,padding:13}}><Ionicons name={enabled&&status==='synced'?'cloud-done-outline':'cloud-outline'} size={32} color="white"/></View><View style={{flex:1,gap:3}}><Text style={{fontSize:22,color:'white',fontWeight:'800'}}>{stateName}</Text><Text style={{fontSize:12,color:'#F5EDFF'}}>{connected&&data.backup.lastSyncedAt?'Last successful sync '+new Date(data.backup.lastSyncedAt).toLocaleString():'Your cricket records, without losing your local scorecards.'}</Text></View></View>
   <View style={{flexDirection:'row',gap:8}}>{[{label:'Matches',count:data.matches.length},{label:'Squads',count:data.teams.length},{label:'Events',count:data.tournaments.length},{label:'Pending',count:waiting}].map(x=><View key={x.label} style={{flex:1,backgroundColor:'#FFFFFF1F',borderRadius:14,padding:10,gap:2}}><Text style={{color:'white',fontSize:22,fontWeight:'800'}}>{x.count}</Text><Text style={{color:'#F5EDFF',fontSize:12}}>{x.label}</Text></View>)}</View>
  </LinearGradient>
  {!session?<Card><Heading>Connect your Google account</Heading><Body muted>Sign in to back up local records privately and recover them on another phone.</Body><Action label="Go to profile" onPress={()=>router.navigate('/(tabs)/profile')}/></Card>:locked?<Card><Heading>Backup belongs to another account</Heading><Body>To protect the records on this phone, they will not be uploaded to the currently signed-in account. Sign in with the original Google account to resume.</Body></Card>:!enabled?<Card><Heading>{connected?'Resume backup':'Protect your scorecards'}</Heading><Body muted>With your permission, local matches, tournaments, squad names, linked player aliases and your local name will be uploaded privately to this Google account. Scoring remains available offline.</Body>{!connected&&!consent?<Action label="Enable cloud backup" icon="cloud-upload-outline" onPress={()=>setConsent(true)}/>:<><Body>{connected?'Resume backup and recovery for this account?':'Connect all local records on this phone to your signed-in account? Existing cloud records will be merged, and different versions will require your choice.'}</Body><Action label={connected?'Resume backup':'Connect and sync'} disabled={working} onPress={()=>void action(async()=>{await enable();setConsent(false)})}/>{!connected&&<Action label="Cancel" secondary onPress={()=>setConsent(false)}/>}</>}</Card>:<Card><View style={s.between}><Heading>Automatic sync</Heading><Text style={{color:palette.green,fontWeight:'800'}}>On</Text></View><Body muted>{message||'Backups run while the app is open and connected. Changes are saved locally first.'}</Body><Action label={working?'Syncing…':'Sync now'} icon="refresh-outline" disabled={working} onPress={()=>void action(syncNow)}/><Action label="Pause backup" secondary disabled={working} onPress={()=>void action(pause)}/></Card>}
  {enabled&&conflicts.length>0&&<><Heading>Review different versions</Heading>{conflicts.map(c=><Card key={c.key} style={{gap:9}}><Heading>{backupTitle(c.local)}</Heading><View style={{backgroundColor:palette.accentSoft,padding:10,borderRadius:12,gap:3}}><Text style={[s.label,{color:palette.ink}]}>On this phone</Text><Body>{describe(c.local)}</Body></View><View style={{backgroundColor:isDark?'#3F1F2E':'#F7E3F2',padding:10,borderRadius:12,gap:3}}><Text style={[s.label,{color:palette.ink}]}>Cloud copy</Text><Body>{describe(c.cloud.record)}</Body><Body muted>{new Date(c.cloud.updatedAt).toLocaleString()}</Body></View>{confirm?.conflict.key===c.key?<><Body>{confirm.choice==='local'?'Replace the cloud copy with this phone’s record?':'Replace this phone’s record with the cloud copy?'} This affects the same record on your other connected devices.</Body><Action label="Confirm version" disabled={working} onPress={()=>void action(async()=>{await resolve(c,confirm.choice);setConfirm(null)})}/><Action label="Cancel" secondary onPress={()=>setConfirm(null)}/></>:<><Action label="Keep this phone" secondary disabled={working} onPress={()=>setConfirm({conflict:c,choice:'local'})}/><Action label="Use cloud copy" secondary disabled={working} onPress={()=>setConfirm({conflict:c,choice:'cloud'})}/></>}</Card>)}</>}
  <Card><Heading>Recover on another phone</Heading><Body>Install Pitchmate, sign in with the same Google account, open Cloud backup and connect. Missing records are restored; conflicts require your choice.</Body><Body muted>Personal backups are not verified match results. Viewer invitations and account tokens are never uploaded.</Body></Card>
 </Screen>
}
