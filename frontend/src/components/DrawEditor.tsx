import {useMemo,useState} from 'react';
import {Text,View} from 'react-native';
import {generateFixtures,type Tournament} from '../../../shared/tournament/index';
import {useTheme} from '../lib/theme';
import {Action,Body,Chip,Field,Heading} from './ui';

export function DrawEditor({cup,review,initiallyOpen=false}:{initiallyOpen?:boolean;cup:Tournament;review:(order:string[])=>void}){
  const {palette}=useTheme();
  const [draft,setDraft]=useState(cup.teams);
  const [open,setOpen]=useState(initiallyOpen);
  const [slot,setSlot]=useState('');
  const [search,setSearch]=useState('');
  const [page,setPage]=useState(0);
  const games=useMemo(()=>generateFixtures({...cup,teams:draft}).filter(f=>f.round===1),[cup,draft]);
  const changed=draft.some((team,i)=>team.id!==cup.teams[i].id);
  if(!open)return <Action secondary label="Customize draw" onPress={()=>setOpen(true)}/>;
  const side=(id?:string)=>id?<Chip label={draft.find(x=>x.id===id)?.name??'Team'} selected={slot===id}
    onPress={()=>{setSearch('');setSlot(slot===id?'':id)}}/>:<Body muted>Bye</Body>;
  return <View style={{gap:12}}>
    <Heading>Opening round</Heading>
    <Body muted>Tap a team to exchange its place with another. Later rounds follow the new draw.</Body>
    {games.slice(page*4,page*4+4).map(f=><View key={f.key} style={{gap:6}}>
      <Text style={{fontWeight:'700',color:palette.sub}}>{f.roundLabel} · {f.key}</Text>
      <View style={{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:6}}>
        {side(f.a&&'teamId' in f.a?f.a.teamId:undefined)}<Body muted>vs</Body>{side(f.b&&'teamId' in f.b?f.b.teamId:undefined)}
      </View>
    </View>)}
    {games.length>4&&<View style={{flexDirection:'row',gap:8}}>
      {page>0&&<Chip label="Previous" selected={false} onPress={()=>setPage(page-1)}/>}
      {(page+1)*4<games.length&&<Chip label="Next" selected={false} onPress={()=>setPage(page+1)}/>}
    </View>}
    {!!slot&&<>
      <Field label={'Replace '+draft.find(x=>x.id===slot)?.name} placeholder="Search approved teams" value={search} onChangeText={setSearch}/>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
        {draft.filter(x=>x.id!==slot&&x.name.toLowerCase().includes(search.trim().toLowerCase())).map(team=>
          <Chip key={team.id} selected={false} label={team.name} onPress={()=>{
            const old=draft.find(x=>x.id===slot)!;
            setDraft(draft.map(x=>x===old?team:x===team?old:x));
            setSlot('');
          }}/>)}
      </View>
    </>}
    <Action label="Review draw" disabled={!changed} onPress={()=>review(draft.map(x=>x.id))}/>
    <Action secondary label="Discard changes" onPress={()=>{setDraft(cup.teams);setOpen(false);setSlot('')}}/>
  </View>;
}
