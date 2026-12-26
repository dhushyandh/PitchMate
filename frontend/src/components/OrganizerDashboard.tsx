import {Pressable,Text,View} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {LinearGradient} from 'expo-linear-gradient';
import {formatLabel,type Tournament,type FixtureView} from '../../../shared/tournament/index';
import {useTheme} from '../lib/theme';
import {Badge,Action,Body,Card,Heading} from './ui';

type Icon=React.ComponentProps<typeof Ionicons>['name'];
type Row={title:string;detail?:string;icon:Icon;onPress:()=>void;danger?:boolean};
export function ToolRow({title,detail,icon,onPress,danger}:Row){
 const {palette:p}=useTheme();
 return <Pressable accessibilityRole="button" onPress={onPress} style={({pressed})=>({flexDirection:'row',gap:12,alignItems:'center',paddingVertical:10,opacity:pressed ? 0.6 : 1})}>
  <View style={{width:40,height:40,borderRadius:14,alignItems:'center',justifyContent:'center',backgroundColor:p.accentSoft}}>
   <Ionicons name={icon} size={20} color={danger?p.pink:p.accent}/>
  </View>
  <View style={{flex:1,gap:3}}>
   <Text style={{fontWeight:'700',color:danger?p.pink:p.ink,fontSize:15}}>{title}</Text>
   {!!detail&&<Text style={{color:p.sub,fontSize:12,lineHeight:17}}>{detail}</Text>}
  </View>
  <Ionicons name="chevron-forward" size={17} color={p.sub}/>
 </Pressable>;
}

type Props={
 cup:Tournament;phase:string;fixtures:(Pick<FixtureView,'key'|'teams'|'roundLabel'|'edit'|'status'>&{started:boolean})[];
 total:number;completed:number;approved:number;pending:number;online:boolean;
 go:(area:'schedule'|'teams'|'tools'|'draw'|'history')=>void;
 open:(key:string)=>void;lifecycle:(kind:'start'|'pause'|'resume')=>void;
};
export function Matchup({game}:{game:Pick<FixtureView,'teams'>}){
 const {palette}=useTheme();
 return <View style={{gap:8}}>{game.teams.map((team,i)=><View key={i} style={{flexDirection:'row',gap:10,alignItems:'center'}}>
  {team&&<Badge team={team} size={32}/>}
  <Text style={{flex:1,fontSize:16,color:palette.ink,fontWeight:'700'}}>{team?.name??'To be decided'}</Text>
 </View>)}</View>;
}
export function Dashboard({cup,phase,fixtures,total,completed,approved,pending,online,go,open,lifecycle}:Props){
 const {palette:p}=useTheme();
 const registration=phase==='registration',closed=cup.archived||phase==='completed'||phase==='cancelled';
 const sorted=fixtures.filter(f=>f.status==='ready').sort((a,b)=>
   ((a.edit.date||'9999')+(a.edit.time||'')).localeCompare((b.edit.date||'9999')+(b.edit.time||'')));
 const live=fixtures.find(f=>f.status==='live');
 const next=live??fixtures.find(f=>f.status==='tie-break'||f.status==='review')??sorted[0];
 const unscheduled=sorted.filter(f=>!f.edit.date||!f.edit.time).length;
 const canDraw=!closed&&!registration&&cup.teams.length>2&&!cup.excluded?.length&&!fixtures.some(f=>f.started||f.edit.noResult||f.edit.locked);
 const tiles:Row[]=[];
 if(!registration&&!closed)tiles.push({icon:'calendar-outline',title:'Schedule',detail:unscheduled?unscheduled+(unscheduled===1?' needs a time':' need a time'):'Times & grounds',onPress:()=>go('schedule')});
 tiles.push({icon:'people-outline',title:registration?'Registrations':'Teams',detail:registration?pending+' to review':closed?'View teams':'Eligibility & discipline',onPress:()=>go('teams')});
 if(canDraw)tiles.push({icon:'git-branch-outline',title:'Matchups',detail:'Edit opening draw',onPress:()=>go('draw')});
 tiles.push({icon:'options-outline',title:'Tools',detail:online?'Settings & officials':'Edit, awards & posters',onPress:()=>go('tools')},
  {icon:'time-outline',title:'Activity',detail:'Recent changes',onPress:()=>go('history')});
 return <>
  <LinearGradient colors={['#251434','#442064','#6C37A0']} start={{x:0,y:0}} end={{x:1,y:1}} style={{borderRadius:24,padding:19,gap:11,overflow:'hidden'}}>
   <View style={{position:'absolute',right:-20,top:-28,opacity:.12,transform:[{rotate:'15deg'}]}}><Ionicons name="trophy-outline" size={147} color="#FFFFFF"/></View>
   <Text style={{color:'#EAD6FF',fontWeight:'800',letterSpacing:1,fontSize:11}}>{cup.archived?'ARCHIVED':phase.toUpperCase()}  ·  {online?'ONLINE':'ON DEVICE'}</Text>
   <Text style={{color:'white',fontSize:23,fontFamily:'PlusJakartaSans_800ExtraBold',letterSpacing:-.6}}>{cup.name}</Text>
   <Text style={{color:'#F2E7FC',fontSize:13}}>{formatLabel(cup.format)}  ·  {cup.overs} overs</Text>
   <View style={{height:1,backgroundColor:'#FFFFFF38'}}/>
   <View style={{flexDirection:'row'}}>
    {(registration?[[approved,'Approved'],[pending,'Pending'],[cup.maxTeams??'—','Capacity']]:[[cup.teams.length,'Teams'],[total,total===1?'Fixture':'Fixtures'],[completed,'Finished']]).map(([count,name])=>
     <View key={name} style={{flex:1}}><Text style={{color:'white',fontSize:21,fontWeight:'800'}}>{count}</Text><Text style={{color:'#EDDDFD',fontSize:12}}>{name}</Text></View>)}
   </View>
  </LinearGradient>
  {!closed&&<Card style={{gap:10}}>
   <Text style={{color:live?p.green:p.accent,fontSize:11,fontWeight:'800',letterSpacing:1}}>{registration?'TEAM ENTRIES':live?'LIVE NOW':next?.roundLabel.toUpperCase()??'MATCH DAY'}</Text>
   {next&&!registration?<Matchup game={next}/>:<Heading>{registration?pending+' pending applications':'Check fixtures'}</Heading>}
   {next&&<Body muted>{[next.edit.date||'Date pending',next.edit.time,next.edit.ground||cup.ground].filter(Boolean).join('  ·  ')}</Body>}
   {registration?<Action label="Review applications" onPress={()=>go('teams')}/>:
    phase==='paused'?<Action label="Resume tournament" onPress={()=>lifecycle('resume')}/>:
    phase==='scheduled'?<>
     {unscheduled>0&&<Action icon="calendar-outline" label="Schedule games" onPress={()=>go('schedule')}/>}
     <Action secondary={unscheduled>0} label="Start tournament" icon="play-outline" onPress={()=>lifecycle('start')}/>
    </>:next?<Action label={live?'Open live game':'Open fixture'} onPress={()=>open(next.key)}/>:<Action label="View schedule" onPress={()=>go('schedule')}/>}
  </Card>}
  <Heading>Manage tournament</Heading>
  <View style={{flexDirection:'row',flexWrap:'wrap',gap:10}}>
   {tiles.map(tile=><Pressable key={tile.title} accessibilityRole="button" onPress={tile.onPress}
    style={({pressed})=>({flexBasis:'47%',flexGrow:1,padding:15,gap:6,borderRadius:20,backgroundColor:pressed?p.accentSoft:p.card,borderColor:p.cardBorder,borderWidth:1})}>
    <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:4}}>
     <Ionicons name={tile.icon} size={23} color={p.accent}/><Ionicons name="chevron-forward" size={16} color={p.sub}/>
    </View>
    <Text style={{color:p.ink,fontWeight:'800',fontSize:16}}>{tile.title}</Text>
    <Text style={{color:p.sub,fontSize:12,lineHeight:17}}>{tile.detail}</Text>
   </Pressable>)}
  </View>
  {!closed&&phase==='live'&&<Action secondary icon="pause-outline" label="Pause tournament" onPress={()=>lifecycle('pause')}/>}
 </>;
}

export function Activity({cup}:{cup:Tournament}){
 const {palette:p}=useTheme();
 return <Card style={{gap:12}}><Heading>Recent changes</Heading>
  {!cup.history?.length&&<Body muted>No changes recorded yet.</Body>}
  {cup.history?.slice().reverse().map((h,i)=><View key={i} style={{gap:4,borderTopWidth:1,borderColor:p.divider,paddingTop:12}}>
   <Text style={{fontWeight:'700',color:p.ink}}>{h.action==='auto_schedule'?'Fixtures scheduled automatically':h.action.replace(/_/g,' ').replace(/^./,c=>c.toUpperCase())}</Text>
   {!!h.reason&&<Body muted>{h.reason.replace(/\b1 fixtures\b/,'1 fixture').replace(/\b1 ground\(s\)/,'1 ground').replace('ground(s)','grounds')}</Body>}
   <Text style={{fontSize:12,color:p.sub}}>{new Date(h.at).toLocaleString()}</Text>
  </View>)}
 </Card>;
}
