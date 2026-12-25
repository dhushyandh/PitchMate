import {useState} from 'react';
import {router} from 'expo-router';
import type {LiveTournamentDetail} from '../../../shared/live-tournament/types';
import {Card,Action,Body,Field,Heading} from './ui';

// Resolve an existing draw slot so a manual appointment never creates a duplicate game.
export function ManualPairing({detail}:{detail:LiveTournamentDetail}){
 const [side,setSide]=useState<'a'|'b'|null>(null);
 const [query,setQuery]=useState('');
 const [a,setA]=useState('');
 const [b,setB]=useState('');
 const available=detail.fixtures.filter(f=>!f.started&&f.status==='ready'&&f.teams.every(Boolean));
 const teams=detail.tournament.teams;
 const choices=teams.filter(team=>team.name.toLowerCase().includes(query.trim().toLowerCase())&&
  (side==='a'||team.id!==a)&&available.some(f=>f.teams.some(t=>t?.id===team.id)&&(side==='a'||f.teams.some(t=>t?.id===a))));
 const pair=available.filter(f=>f.teams.some(t=>t?.id===a)&&f.teams.some(t=>t?.id===b));
 function toggle(next:'a'|'b'){setQuery('');setSide(side===next?null:next)}
 if(!available.length)return null;
 return <Card style={{gap:8}}>
  <Heading>Schedule a match</Heading>
  <Body muted>Choose a pairing from the draw, then set its time and ground.</Body>
  <Action secondary label={teams.find(t=>t.id===a)?.name??'Select Team A'} onPress={()=>toggle('a')}/>
  <Action secondary disabled={!a} label={teams.find(t=>t.id===b)?.name??'Select Team B'} onPress={()=>toggle('b')}/>
  {side&&<>
   <Field label="Search teams" value={query} onChangeText={setQuery}/>
   {!choices.length&&<Body>No eligible teams found.</Body>}
   {choices.map(team=><Action key={team.id} secondary label={team.name} onPress={()=>{
    if(side==='a'){setA(team.id);setB('')}else setB(team.id);
    setSide(null);setQuery('');
   }}/>)}
  </>}
  {!side&&pair.map(f=><Action key={f.key} label={[f.roundLabel,f.key,f.edit.date,f.edit.time,f.edit.locked?'Locked':'Schedule'].filter(Boolean).join(' · ')}
    onPress={()=>router.push({pathname:'/tournaments/online-fixture',params:{id:detail.id,fixture:f.key}})}/>)}
 </Card>
}
