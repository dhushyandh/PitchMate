import {SquadRoles,RoleLegend,DeleteSquad} from '../components/SquadRoles';
import {useState} from 'react';
import {View,Text,Pressable} from 'react-native';
import {router,useLocalSearchParams} from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {useData,id as makeId} from '../lib/data';
import {Action,Back,Badge,Body,Card,Chip,Field,Heading,IconButton,Loading,Screen,s} from '../components/ui';
import {useTheme} from '../lib/theme';
import {useFeedback} from '../components/Feedback';
import {linkLocalPlayer} from '../lib/local-data';
import {PlayerAvatar} from '../components/PlayerAvatar';
import {pickPlayerAvatar,renamePlayerAvatar,setPlayerAvatar,usePlayerAvatar} from '../lib/player-avatars';
const norm=(value:string)=>value.trim().toLowerCase();
function EditPlayerPhotoRow({name,onNotify}:{name:string;onNotify:(m:{title:string;detail?:string;tone:'success'|'warning'|'info'})=>void}){
 const {palette,isDark}=useTheme();
 const photo=usePlayerAvatar(name);
 async function pick(){
  const res=await pickPlayerAvatar();
  if(res.status==='denied'){onNotify({title:'Photo access needed',detail:'Allow gallery permission to upload a player photo.',tone:'warning'});return}
  if(res.status==='picked'){await setPlayerAvatar(name,res.uri);onNotify({title:'Player photo updated',tone:'success'})}
 }
 return (
  <View style={{alignItems:'center',gap:8,paddingVertical:6}}>
   <Pressable
    accessibilityRole="button"
    accessibilityLabel={`Change photo for ${name}`}
    onPress={()=>void pick()}
    style={({pressed})=>({position:'relative',opacity:pressed?0.8:1})}
   >
    <PlayerAvatar name={name} size={72} borderColor={palette.accent} borderWidth={2}/>
    <View
     style={{
      position:'absolute',
      right:0,
      bottom:0,
      width:26,
      height:26,
      borderRadius:13,
      backgroundColor:palette.accent,
      borderWidth:2,
      borderColor:isDark?'#1F1530':'#FFFFFF',
      alignItems:'center',
      justifyContent:'center',
     }}
    >
     <Ionicons name="camera" size={13} color="#FFFFFF"/>
    </View>
   </Pressable>
   <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
    <Pressable
     accessibilityRole="button"
     onPress={()=>void pick()}
     style={({pressed})=>({
      flexDirection:'row',
      alignItems:'center',
      gap:5,
      paddingHorizontal:12,
      minHeight:32,
      borderRadius:16,
      backgroundColor:palette.accentSoft,
      borderWidth:1,
      borderColor:isDark?'#5B3B85':'#DFC6FA',
      opacity:pressed?0.75:1,
     })}
    >
     <Ionicons name="image-outline" size={13} color={palette.accent}/>
     <Text style={{fontSize:12,fontWeight:'700',color:palette.accent}}>{photo?'Change photo':'Upload photo'}</Text>
    </Pressable>
    {!!photo&&(
     <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Remove photo for ${name}`}
      onPress={()=>{void setPlayerAvatar(name,null);onNotify({title:'Photo removed',tone:'info'})}}
      style={({pressed})=>({
       flexDirection:'row',
       alignItems:'center',
       gap:4,
       paddingHorizontal:11,
       minHeight:32,
       borderRadius:16,
       backgroundColor:isDark?'#2F1722':'#FDF2F5',
       borderWidth:1,
       borderColor:isDark?'#6B2D41':'#E8B5C4',
       opacity:pressed?0.75:1,
      })}
     >
      <Ionicons name="trash-outline" size={13} color={isDark?'#F6A4B7':'#A52343'}/>
      <Text style={{fontSize:12,fontWeight:'700',color:isDark?'#F6A4B7':'#A52343'}}>Remove</Text>
     </Pressable>
    )}
   </View>
  </View>
 );
}
export default function TeamEditor(){
 const {ready,error}=useData();
 if(error)return <Screen><Body>{error}</Body></Screen>;
 return ready?<Editor/>:<Loading/>;
}
function Editor(){
 const {notify}=useFeedback(),{palette,isDark}=useTheme(),{id}=useLocalSearchParams<{id?:string}>(),{data,commit}=useData();
 const old=data.teams.find(t=>t.id===id),linked=data.playerLinks.find(l=>l.teamId===old?.id);
 const [roles,setRoles]=useState<import('../../../shared/cricket/order').Roles>(old?.roles??{});
 const [name,setName]=useState(old?.name||''),[players,setPlayers]=useState(old?.players||[]),[player,setPlayer]=useState(''),[saving,setSaving]=useState(false),[me,setMe]=useState(linked?.names.at(-1)??''),[search,setSearch]=useState(''),[bulk,setBulk]=useState(false),[editing,setEditing]=useState<string|null>(null),[rename,setRename]=useState(''),[roleOpen,setRoleOpen]=useState(false),[removing,setRemoving]=useState<string|null>(null);
 const [captain,setCaptain]=useState(old?.captain),[keeper,setKeeper]=useState(old?.keeper);
 async function removeTeam(){
  if(!old||saving)return;
  setSaving(true);
  try{await commit(d=>({...d,teams:d.teams.filter(t=>t.id!==old.id),removedSquads:[...(d.removedSquads??[]),{id:old.id,name:"Deleted squad",players:[],deleted:true}]}));notify({title:'Team deleted',tone:'success'});router.replace('/(tabs)/teams')}
  catch{notify({title:'Could not delete team',tone:'error'})}finally{setSaving(false)}
 }
 if(id&&!old)return <Screen><Back title="Team"/><Body>This squad is unavailable.</Body></Screen>;
 const related=data.tournaments.filter(t=>t.teams.some(x=>x.id===old?.id));
 function add(){
  const candidates=player.split(/[,\n]/).map(p=>p.trim()).filter(Boolean);
  if(!candidates.length)return;
  if(candidates.some(p=>p.length>100))return notify({title:'Player name is too long',tone:'warning'});
  const known=new Set(players.map(norm)),next=[...players];let skipped=0;
  for(const p of candidates){if(known.has(norm(p))){skipped++;continue}known.add(norm(p));next.push(p)}
  if(next.length>100)return notify({title:'Maximum 100 players per local squad',tone:'warning'});
  if(skipped)notify({title:next.length===players.length?'Players already added':'Players added',detail:skipped+' duplicate name(s) skipped.',tone:'info'});
  setPlayers(next);setPlayer('');
 }
 function saveName(){
  const next=rename.trim();
  if(!editing||!next||next.length>100)return notify({title:'Enter a valid player name',tone:'warning'});
  if(players.some(p=>p!==editing&&norm(p)===norm(next)))return notify({title:'Player already added',tone:'warning'});
  if(roles[editing])setRoles(prev=>({...prev,[next]:prev[editing]}));
  void renamePlayerAvatar(editing,next);
  setPlayers(list=>list.map(p=>p===editing?next:p));if(captain===editing)setCaptain(next);if(keeper===editing)setKeeper(next);if(me===editing)setMe(next);setEditing(null);
 }
 async function save(){
  if(!name.trim()||name.trim().length>70)return notify({title:'Enter a team name (up to 70 characters)',tone:'warning'});
  setSaving(true);
  try{const team={id:old?.id||makeId(),name:name.trim(),players,captain,keeper,roles:Object.fromEntries(Object.entries(roles).filter(([p])=>players.includes(p)))};
   await commit(d=>({...d,teams:old?d.teams.map(t=>t.id===old.id?team:t):[team,...d.teams],playerLinks:players.includes(me)?linkLocalPlayer(d.playerLinks,team.id,me):d.playerLinks}));
   notify({title:old?'Team updated':'Team saved',detail:team.name+' · '+team.players.length+' players',tone:'success'});router.back();
  }catch(e){notify({title:'Could not save team',detail:String(e),tone:'error'})}finally{setSaving(false)}
 }
 return <Screen footer={<Action label="Save team" disabled={saving||editing!==null||removing!==null} onPress={()=>void save()}/>}><Back title={old?'Manage squad':'Create team'}/><Card><View style={s.row}><Badge team={{id:old?.id??'new',name:name||'Squad',players}} size={56}/><View style={{flex:1}}><Heading>{name.trim()||'Your local squad'}</Heading><Body muted>{players.length} players · Offline ready</Body></View></View><Field label="Team name" value={name} onChangeText={setName} maxLength={70} placeholder="Enter team name"/></Card>
 <Card><View style={s.between}><Heading>Squad ({players.length})</Heading><Ionicons name="people-outline" size={22} color={palette.accent}/></View><RoleLegend/>{players.length>0&&<Field label="Find player" value={search} onChangeText={setSearch} placeholder="Search your squad"/>}{players.filter(p=>norm(p).includes(norm(search))).map(p=><View key={p} style={{gap:8,borderTopWidth:1,borderColor:palette.divider,paddingVertical:8}}>
 {editing===p?(
  <View style={{gap:10,padding:12,borderRadius:16,backgroundColor:palette.chipBg,borderWidth:1,borderColor:palette.cardBorder}}>
   <View style={s.between}>
    <Text style={{fontSize:13,fontWeight:'800',color:palette.ink}}>Edit player</Text>
    <Pressable hitSlop={8} accessibilityRole="button" accessibilityLabel="Cancel editing" onPress={()=>{setEditing(null);setRoleOpen(false)}}>
     <Ionicons name="close" size={20} color={palette.sub}/>
    </Pressable>
   </View>
   <EditPlayerPhotoRow name={p} onNotify={notify}/>
   <Field label="Player name" value={rename} onChangeText={setRename} onClear={()=>setRename('')} maxLength={100} placeholder="Enter player name"/>
   <View style={{gap:6}}>
    <Text style={{fontSize:12.5,fontWeight:'700',color:palette.ink}}>Role</Text>
    <Pressable
     accessibilityRole="button"
     onPress={()=>setRoleOpen(v=>!v)}
     style={{
      flexDirection:'row',
      alignItems:'center',
      justifyContent:'space-between',
      minHeight:46,
      paddingHorizontal:14,
      borderRadius:15,
      borderWidth:1,
      borderColor:roleOpen?palette.accent:palette.fieldBorder,
      backgroundColor:palette.fieldBg,
     }}
    >
     <Text style={{fontSize:14,fontWeight:'700',color:roles[p]?palette.ink:palette.placeholder}}>
      {roles[p]||'Select role'}
     </Text>
     <Ionicons name={roleOpen?'chevron-up':'chevron-down'} size={18} color={palette.sub}/>
    </Pressable>
    {roleOpen&&(
     <View style={{borderRadius:14,borderWidth:1,borderColor:palette.cardBorder,backgroundColor:palette.card,overflow:'hidden'}}>
      {(['Batter','All-rounder','Bowler','Wicket-keeper'] as const).map((r,idx)=>(
       <Pressable
        key={r}
        accessibilityRole="button"
        onPress={()=>{setRoles(prev=>({...prev,[p]:r}));setRoleOpen(false)}}
        style={{
         flexDirection:'row',
         alignItems:'center',
         justifyContent:'space-between',
         paddingHorizontal:14,
         paddingVertical:11,
         borderTopWidth:idx===0?0:1,
         borderTopColor:palette.divider,
         backgroundColor:roles[p]===r?palette.accentSoft:'transparent',
        }}
       >
        <Text style={{fontSize:13.5,fontWeight:roles[p]===r?'800':'600',color:roles[p]===r?palette.accent:palette.ink}}>{r}</Text>
        {roles[p]===r&&<Ionicons name="checkmark" size={17} color={palette.accent}/>}
       </Pressable>
      ))}
     </View>
    )}
   </View>
   <View style={{flexDirection:'row',gap:8}}>
    <Pressable
     accessibilityRole="button"
     onPress={()=>{setRemoving(p);setEditing(null);setRoleOpen(false)}}
     style={({pressed})=>({
      flex:1,
      minHeight:46,
      borderRadius:16,
      borderWidth:1,
      borderColor:isDark?'#6B2D41':'#E8B5C4',
      backgroundColor:isDark?'#2F1722':'#FDF2F5',
      alignItems:'center',
      justifyContent:'center',
      flexDirection:'row',
      gap:5,
      opacity:pressed?0.75:1,
     })}
    >
     <Ionicons name="trash-outline" size={16} color={isDark?'#F6A4B7':'#A52343'}/>
     <Text style={{fontSize:14,fontWeight:'700',color:isDark?'#F6A4B7':'#A52343'}}>Remove</Text>
    </Pressable>
    <View style={{flex:1}}>
     <Action label="Save" onPress={()=>{saveName();setRoleOpen(false)}}/>
    </View>
   </View>
  </View>
 ):<View style={[s.row,{gap:7}]}><PlayerAvatar name={p} size={36}/><View style={{flex:1,gap:4}}><Text style={[s.label,{color:palette.ink}]}>{p}</Text>{me===p?<Body muted>✓ Linked to me</Body>:<Pressable onPress={()=>setMe(p)}><Text style={{fontSize:12,fontWeight:'700',color:palette.accent}}>This is me</Text></Pressable>}</View><SquadRoles name={p} captain={captain} keeper={keeper} onChange={(role,remove)=>(role==='captain'?setCaptain:setKeeper)(remove?undefined:p)}/><IconButton label={'Edit '+p} icon="create-outline" onPress={()=>{setEditing(p);setRename(p);setRoleOpen(false);setRemoving(null)}}/></View>}
 {removing===p&&<><Body>Remove {p} from future squad selections? Past scorecards stay unchanged.</Body><View style={s.row}><View style={{flex:1}}><Action label="Remove player" onPress={()=>{setPlayers(list=>list.filter(x=>x!==p));setRemoving(null);if(captain===p)setCaptain(undefined);if(keeper===p)setKeeper(undefined);if(me===p)setMe('')}}/></View><View style={{flex:1}}><Action label="Cancel" secondary onPress={()=>setRemoving(null)}/></View></View></>}</View>)}
 {!players.length&&<Body muted>Add your teammates now or enter their names while scoring.</Body>}{players.length>0&&!players.some(p=>norm(p).includes(norm(search)))&&<Body muted>No matching players.</Body>}
 {!!me&&<Body muted>{me} is linked to your profile on save. Previous linked names remain in your local career history.</Body>}</Card>
 <Card><View style={s.between}><Heading>Add players</Heading><Chip label={bulk?'One at a time':'Bulk add'} onPress={()=>{setBulk(v=>!v);setPlayer('')}} selected={bulk}/></View><Field label={bulk?'Player names (one per line or comma)':'Player name'} value={player} onChangeText={setPlayer} multiline={bulk} style={bulk?{minHeight:100,textAlignVertical:'top'}:undefined} maxLength={bulk?10100:100} onSubmitEditing={bulk?undefined:add} placeholder={bulk?'Arun, Kavin, Surya':'Enter a teammate name'}/><Action label={bulk?'Add players':'Add player'} icon="add" secondary onPress={add}/></Card>
 {old&&<Action label="View player statistics" icon="stats-chart-outline" secondary onPress={()=>router.push({pathname:'/team-stats',params:{id:old.id}})}/>}
 {!!related.length&&<Card><Heading>Tournaments</Heading>{related.map(t=><Pressable key={t.id} accessibilityRole="button" onPress={()=>router.push({pathname:'/tournaments/[id]',params:{id:t.id}})} style={s.between}><Body>{t.name}</Body><Ionicons name="chevron-forward" color={palette.sub} size={18}/></Pressable>)}<Body muted>Refresh the squad inside a tournament to apply roster edits to future fixtures.</Body></Card>}{old&&<DeleteSquad name={old.name} busy={saving} onDelete={()=>void removeTeam()}/>}</Screen>
}
