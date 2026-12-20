import {SharedList} from '../../components/SharedList';
import {useState} from 'react';
import type {MatchFilter} from '../../../../shared/cricket/shared-match';
import {View} from 'react-native';
import {router} from 'expo-router';
import {derive} from '../../../../shared/scoring-engine/index';
import {useData} from '../../lib/data';
import {Chip,Empty,Loading,MatchCard,Screen,Title,s,Body,IconButton,Heading} from '../../components/ui';
export default function Matches(){
 const {data,ready,error}=useData();const [filter,setFilter]=useState<MatchFilter>('All');
 if(error)return <Screen><Body>{error}</Body></Screen>;if(!ready)return <Loading/>;
 const visible=data.matches.filter(m=>filter==='All'||(filter==='Completed'?derive(m).phase==='completed':derive(m).phase!=='completed'));
 return <Screen><View style={s.between}><Title>Matches</Title><IconButton label="Create match" icon="add" onPress={()=>router.push('/create-match')}/></View><View style={s.row}>{(['All','Live','Completed'] as const).map(f=><Chip key={f} label={f} selected={filter===f} onPress={()=>setFilter(f)}/>)}</View><SharedList filter={filter}/><Heading>{filter==='Completed'?'Completed matches':filter==='Live'?'Live matches':'Local matches'} ({visible.length})</Heading>{visible.length?visible.map(m=><MatchCard key={m.config.id} match={m}/>):<Empty title="No matches yet" detail="Your matches will appear here."/>}</Screen>;
}
