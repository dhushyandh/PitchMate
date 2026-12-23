import {View} from 'react-native';
import {Body,Card,Chip,Heading} from './ui';
import type {Team} from '../../../shared/scoring-engine/index';

export type Lineups=Record<string,string[]>;
export function PlayingXI({teams,value,onChange}:{teams:[Team|undefined,Team|undefined];value:Lineups;onChange:(v:Lineups)=>void}){
 return <>{teams.map(team=>{
  if(!team)return null;
  const chosen=value[team.id]??team.players.slice(0,11);
  return <Card key={team.id}>
   <Heading>{team.name} · {chosen.length}/11</Heading>
   {team.players.length>11&&<Body muted>Tap a starter to leave them out, then choose a reserve.</Body>}
   <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{team.players.map(name=>{
    const active=chosen.includes(name);
    return <Chip key={name} label={name+(name===team.captain?' C':'')+(name===team.keeper?' WK':'')} selected={active} onPress={()=>{
     if(team.players.length===11||(!active&&chosen.length>=11))return;
     onChange({...value,[team.id]:active?chosen.filter(x=>x!==name):[...chosen,name]});
    }}/>;
   })}</View>
  </Card>;
 })}</>;
}
