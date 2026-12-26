import {useState} from 'react';
import {View} from 'react-native';
import type {FixtureView} from '../../../shared/tournament/index';
import {Body,Card,Chip,Field,Heading} from './ui';
import {ToolRow} from './OrganizerDashboard';

export type Game=Pick<FixtureView,'teams'|'roundLabel'|'key'|'edit'|'status'>;
export function GamePicker<T extends Game>({games,pick}:{games:readonly T[];pick:(f:T)=>void}){
 const [query,setQuery]=useState(''),[all,setAll]=useState(false),[count,setCount]=useState(8);
 const pending=games.filter(f=>!f.edit.date||!f.edit.time);
 const options=(all||!pending.length?games:pending).filter(f=>[f.key,f.roundLabel,...f.teams.map(x=>x?.name)].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 return <Card style={{gap:8}}>
  <Heading>Choose a game</Heading>
  <Body muted>{games.length?pending.length+' of '+games.length+' games need a time.':'No games are ready to schedule.'}</Body>
  {!!pending.length&&pending.length<games.length&&<View style={{flexDirection:'row',gap:8}}>
   <Chip label="Unscheduled" selected={!all} onPress={()=>setAll(false)}/>
   <Chip label="All games" selected={all} onPress={()=>setAll(true)}/>
  </View>}
  {games.length>4&&<Field label="Find a game" placeholder="Team, round or match ID" value={query} onChangeText={setQuery}/>}
  {options.slice(0,count).map(f=><ToolRow key={f.key} icon={f.edit.locked?'lock-closed-outline':'calendar-outline'}
    title={f.teams.map(team=>team?.name??'TBD').join(' vs ')}
    detail={[f.roundLabel,f.key,f.edit.date||'No date',f.edit.time,f.edit.locked?'Locked':''].filter(Boolean).join(' · ')}
    onPress={()=>pick(f)}/>)}
  {!!games.length&&!options.length&&<Body muted>No games match your search.</Body>}
  {options.length>count&&<Chip label="Show more games" selected={false} onPress={()=>setCount(count+8)}/>}
 </Card>;
}
