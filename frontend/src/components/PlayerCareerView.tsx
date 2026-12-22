import {useMemo,useState} from 'react';
import {Pressable,ScrollView,Text,View} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {router} from 'expo-router';
import {localPlayerCareer,type LocalCareer,type LocalPlayerLink} from '../../../shared/scoring-engine/analytics';
import {oversText,runRate,type Match,type Team} from '../../../shared/scoring-engine/index';
import {useTheme} from '../lib/theme';
import {Action,Body,Card,Heading,IconButton,s} from './ui';

type ProfileTab = 'Overview' | 'Statistics' | 'Teams' | 'Achievements';
type SourceFilter = 'all' | 'tournaments' | 'quick';

function StatBox({label,value,accent=false}:{label:string;value:string|number;accent?:boolean}){
  const {palette}=useTheme();
  return (
    <View
      style={{
        flex:1,
        minWidth:0,
        backgroundColor:palette.chipBg,
        borderColor:palette.cardBorder,
        borderWidth:1,
        borderRadius:14,
        paddingVertical:10,
        paddingHorizontal:6,
        alignItems:'center',
        gap:3,
      }}
    >
      <Text
        style={{
          fontSize:19,
          fontWeight:'800',
          color:accent?palette.accent:palette.ink,
          fontVariant:['tabular-nums'],
        }}
        numberOfLines={1}
      >
        {value}
      </Text>
      <Text style={{fontSize:10.5,fontWeight:'600',color:palette.sub,textAlign:'center'}} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function buildAchievements(stats:LocalCareer){
  const items:{icon:React.ComponentProps<typeof Ionicons>['name'];title:string;detail:string;earned:boolean}[]=[
    {icon:'ribbon-outline',title:'Match debut',detail:'Complete your first recorded match',earned:stats.matches>=1},
    {icon:'flame-outline',title:'Half-century club',detail:`${stats.fifties} fifty${stats.fifties===1?'':'s'} scored`,earned:stats.fifties>=1},
    {icon:'trophy-outline',title:'Century maker',detail:`${stats.centuries} hundred${stats.centuries===1?'':'s'} scored`,earned:stats.centuries>=1},
    {icon:'flash-outline',title:'3-wicket haul',detail:`${stats.threeWickets+stats.fiveWickets} time${stats.threeWickets+stats.fiveWickets===1?'':'s'} achieved`,earned:stats.threeWickets+stats.fiveWickets>=1},
    {icon:'star-outline',title:'5-wicket haul',detail:`${stats.fiveWickets} five-wicket haul${stats.fiveWickets===1?'':'s'}`,earned:stats.fiveWickets>=1},
    {icon:'trending-up-outline',title:'500 career runs',detail:`${stats.runs} / 500 runs`,earned:stats.runs>=500},
    {icon:'medal-outline',title:'10 career wickets',detail:`${stats.wickets} / 10 wickets`,earned:stats.wickets>=10},
    {icon:'shield-checkmark-outline',title:'Maiden over',detail:`${stats.maidens} maiden${stats.maidens===1?'':'s'} bowled`,earned:stats.maidens>=1},
  ];
  return items;
}

export function PlayerCareerView({
  matches,
  teams,
  playerName,
  playerLinks,
  sourceLabel='On-device records',
}:{
  matches:Match[];
  teams:Team[];
  playerName:string;
  playerLinks:LocalPlayerLink[];
  sourceLabel?:string;
}){
  const {palette}=useTheme();
  const [tab,setTab]=useState<ProfileTab>('Overview');
  const [source,setSource]=useState<SourceFilter>('all');
  const [selectedTeamId,setSelectedTeamId]=useState<string|undefined>(undefined);

  const filteredMatches=useMemo(()=>{
    if(source==='tournaments')return matches.filter(m=>m.config.id.startsWith('tour-'));
    if(source==='quick')return matches.filter(m=>!m.config.id.startsWith('tour-'));
    return matches;
  },[matches,source]);

  const stats=useMemo(
    ()=>localPlayerCareer(filteredMatches,playerName,playerLinks,selectedTeamId?{teamId:selectedTeamId}:undefined),
    [filteredMatches,playerName,playerLinks,selectedTeamId]
  );

  const achievements=useMemo(()=>buildAchievements(stats),[stats]);
  const tabs:ProfileTab[]=['Overview','Statistics','Teams','Achievements'];
  const bestBowlText=stats.bestBowling?`${stats.bestBowling.wickets}/${stats.bestBowling.runs}`:'—';
  const trimmed=playerName.trim();

  if(!trimmed&&!playerLinks.length){
    return (
      <Card>
        <Heading>Career profile</Heading>
        <Body muted>Save your name in your cricket profile to automatically track batting, bowling, team records, and milestones from completed matches.</Body>
        <Action label="Set up player profile" icon="person-add-outline" secondary onPress={()=>router.push('/player-editor')}/>
      </Card>
    );
  }

  return (
    <View style={{gap:11}}>
      {/* Section Header */}
      <View style={s.between}>
        <Heading>Career profile</Heading>
        <Text style={{fontSize:11,fontWeight:'700',color:palette.accent}}>{sourceLabel}</Text>
      </View>

      {/* 4-Tab Bar */}
      <View
        style={{
          flexDirection:'row',
          backgroundColor:palette.card,
          borderColor:palette.cardBorder,
          borderWidth:1,
          borderRadius:18,
          padding:3,
          gap:2,
        }}
      >
        {tabs.map(t=>{
          const active=tab===t;
          return (
            <Pressable
              key={t}
              accessibilityRole="tab"
              accessibilityState={{selected:active}}
              onPress={()=>setTab(t)}
              style={{
                flex:1,
                minHeight:36,
                borderRadius:14,
                alignItems:'center',
                justifyContent:'center',
                backgroundColor:active?palette.accent:'transparent',
                paddingHorizontal:2,
              }}
            >
              <Text style={{fontSize:11.5,fontWeight:'700',color:active?'#FFFFFF':palette.ink}} numberOfLines={1}>
                {t==='Statistics'?'Stats':t==='Achievements'?'Awards':t}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Filter Row */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:6}}>
        {([
          {key:'all',label:'All matches'},
          {key:'quick',label:'Local matches'},
          {key:'tournaments',label:'Tournaments'},
        ] as const).map(f=>{
          const active=source===f.key&&!selectedTeamId;
          return (
            <Pressable
              key={f.key}
              accessibilityRole="button"
              onPress={()=>{setSource(f.key);setSelectedTeamId(undefined)}}
              style={{
                paddingHorizontal:11,
                paddingVertical:6,
                borderRadius:12,
                backgroundColor:active?palette.accentSoft:palette.card,
                borderWidth:1,
                borderColor:active?palette.accent:palette.cardBorder,
              }}
            >
              <Text style={{fontSize:11.5,fontWeight:'700',color:active?palette.accent:palette.sub}}>
                {f.label}
              </Text>
            </Pressable>
          );
        })}
        {stats.teamStats.map(ts=>{
          const active=selectedTeamId===ts.teamId;
          return (
            <Pressable
              key={ts.teamId}
              accessibilityRole="button"
              onPress={()=>setSelectedTeamId(active?undefined:ts.teamId)}
              style={{
                paddingHorizontal:11,
                paddingVertical:6,
                borderRadius:12,
                backgroundColor:active?palette.accentSoft:palette.card,
                borderWidth:1,
                borderColor:active?palette.accent:palette.cardBorder,
              }}
            >
              <Text style={{fontSize:11.5,fontWeight:'700',color:active?palette.accent:palette.sub}}>
                {ts.teamName}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Tab Content */}
      {stats.matches===0&&tab!=='Teams'?(
        <Card>
          <Body muted>
            {playerLinks.length
              ?'No completed performances match this filter yet.'
              :`No completed matches found yet for “${trimmed}”. Use the same player name inside your local squad or link it with “This is me”.`}
          </Body>
        </Card>
      ):tab==='Overview'?(
        <>
          <View style={s.row}>
            <StatBox label="Matches" value={stats.matches} accent/>
            <StatBox label="Runs" value={stats.runs}/>
            <StatBox label="Wickets" value={stats.wickets}/>
            <StatBox label="Wins" value={stats.wins}/>
          </View>
          <Card style={{gap:10}}>
            <Heading>Key averages</Heading>
            <View style={s.row}>
              <StatBox label="Bat avg" value={stats.average!==null?stats.average.toFixed(1):'—'}/>
              <StatBox label="Strike rate" value={stats.strikeRate!==null?stats.strikeRate.toFixed(1):'—'}/>
              <StatBox label="Economy" value={stats.economy!==null?stats.economy.toFixed(2):'—'}/>
              <StatBox label="Best bowl" value={bestBowlText}/>
            </View>
          </Card>
          {stats.recent.some(r=>r.batted)&&(
            <Card style={{gap:10}}>
              <View style={s.between}>
                <Heading>Recent form</Heading>
                <Text style={{fontSize:11,fontWeight:'600',color:palette.sub}}>Last 5 innings</Text>
              </View>
              <View style={{flexDirection:'row',alignItems:'flex-end',gap:8}}>
                {stats.recent.filter(r=>r.batted).slice(0,5).reverse().map(r=>(
                  <View key={r.matchId} style={{flex:1,alignItems:'center',gap:4}}>
                    <Text style={{fontSize:12,fontWeight:'800',color:palette.ink}}>{r.runs}</Text>
                    <View
                      style={{
                        height:Math.max(5,68*r.runs/Math.max(1,stats.highScore)),
                        width:'68%',
                        borderRadius:8,
                        backgroundColor:r.runs===stats.highScore?palette.accent:'#BFA0E8',
                      }}
                    />
                    <Text numberOfLines={1} style={{fontSize:10.5,color:palette.sub}}>
                      {r.opponent}
                    </Text>
                  </View>
                ))}
              </View>
            </Card>
          )}
          {stats.recent.slice(0,3).map(r=>(
            <Card key={r.matchId} style={{gap:8,padding:13}}>
              <View style={s.between}>
                <Text style={{fontSize:13.5,fontWeight:'800',color:palette.ink,flex:1}} numberOfLines={1}>
                  {r.team} vs {r.opponent}
                </Text>
                <Text style={{fontSize:11,color:palette.sub}}>{new Date(r.date).toLocaleDateString()}</Text>
              </View>
              <Text style={{fontSize:12,color:r.won?palette.green:palette.sub,fontWeight:'600'}}>{r.result}</Text>
              <View style={s.row}>
                <StatBox label="Bat" value={r.batted?`${r.runs} (${r.balls})`:'—'}/>
                <StatBox label="Bowl" value={r.bowled?`${r.wickets}/${r.conceded}`:'—'}/>
                <StatBox label="Overs" value={r.bowled?oversText(r.bowledBalls):'—'}/>
              </View>
            </Card>
          ))}
        </>
      ):tab==='Statistics'?(
        <>
          <Card style={{gap:10}}>
            <Heading>Batting</Heading>
            <View style={s.row}>
              <StatBox label="Innings" value={stats.innings}/>
              <StatBox label="Runs" value={stats.runs} accent/>
              <StatBox label="High score" value={stats.highScore}/>
              <StatBox label="Not outs" value={stats.notOuts}/>
            </View>
            <View style={s.row}>
              <StatBox label="Average" value={stats.average!==null?stats.average.toFixed(1):'—'}/>
              <StatBox label="Strike rate" value={stats.strikeRate!==null?stats.strikeRate.toFixed(1):'—'}/>
              <StatBox label="50s / 100s" value={`${stats.fifties} / ${stats.centuries}`}/>
              <StatBox label="4s / 6s" value={`${stats.fours} / ${stats.sixes}`}/>
            </View>
            <View style={s.row}>
              <StatBox label="Balls" value={stats.balls}/>
              <StatBox label="Ducks" value={stats.ducks}/>
            </View>
          </Card>

          <Card style={{gap:10}}>
            <Heading>Bowling</Heading>
            <View style={s.row}>
              <StatBox label="Overs" value={oversText(stats.bowledBalls)}/>
              <StatBox label="Wickets" value={stats.wickets} accent/>
              <StatBox label="Runs" value={stats.conceded}/>
              <StatBox label="Best" value={bestBowlText}/>
            </View>
            <View style={s.row}>
              <StatBox label="Economy" value={stats.bowledBalls?runRate(stats.conceded,stats.bowledBalls):'—'}/>
              <StatBox label="Average" value={stats.bowlingAverage!==null?stats.bowlingAverage.toFixed(1):'—'}/>
              <StatBox label="SR" value={stats.bowlingStrikeRate!==null?stats.bowlingStrikeRate.toFixed(1):'—'}/>
              <StatBox label="Maidens" value={stats.maidens}/>
            </View>
            <View style={s.row}>
              <StatBox label="3W hauls" value={stats.threeWickets}/>
              <StatBox label="5W hauls" value={stats.fiveWickets}/>
            </View>
          </Card>

          <Card style={{gap:6}}>
            <Heading>Fielding</Heading>
            <Body muted>Detailed fielder credits (catches, run-outs, stumpings) are only counted when explicitly recorded — no missing history is estimated.</Body>
          </Card>
        </>
      ):tab==='Teams'?(
        <Card style={{gap:10}}>
          <Heading>My local squads</Heading>
          {stats.teamStats.length>0?stats.teamStats.map(ts=>{
            const squad=teams.find(t=>t.id===ts.teamId);
            const isCap=squad?.captain?.trim().toLocaleLowerCase()===trimmed.toLocaleLowerCase();
            const isWk=squad?.keeper?.trim().toLocaleLowerCase()===trimmed.toLocaleLowerCase();
            return (
              <View
                key={ts.teamId}
                style={{
                  padding:11,
                  borderRadius:14,
                  backgroundColor:palette.chipBg,
                  borderWidth:1,
                  borderColor:palette.cardBorder,
                  gap:6,
                }}
              >
                <View style={s.between}>
                  <View style={{flexDirection:'row',alignItems:'center',gap:6,flex:1}}>
                    <Text style={{fontSize:14,fontWeight:'800',color:palette.ink}} numberOfLines={1}>
                      {ts.teamName}
                    </Text>
                    {isCap&&<Text style={{fontSize:9.5,fontWeight:'800',color:'#FFF',backgroundColor:'#6634AA',paddingHorizontal:5,paddingVertical:1,borderRadius:6,overflow:'hidden'}}>C</Text>}
                    {isWk&&<Text style={{fontSize:9.5,fontWeight:'800',color:'#FFF',backgroundColor:'#036E70',paddingHorizontal:5,paddingVertical:1,borderRadius:6,overflow:'hidden'}}>WK</Text>}
                  </View>
                  {squad&&<IconButton label="Edit squad" icon="create-outline" onPress={()=>router.push({pathname:'/team-editor',params:{id:squad.id}})}/>}
                </View>
                <Text style={{fontSize:12,fontWeight:'600',color:palette.sub}}>
                  {ts.matches} matches · {ts.wins} wins · {ts.runs} runs · {ts.wickets} wickets
                </Text>
              </View>
            );
          }):playerLinks.length>0?playerLinks.map(link=>(
            <View key={link.teamId} style={s.between}>
              <View style={{flex:1,gap:2}}>
                <Text style={{fontSize:14,fontWeight:'700',color:palette.ink}}>
                  {teams.find(t=>t.id===link.teamId)?.name??'Previous squad'}
                </Text>
                <Body muted>{link.names.join(', ')}</Body>
              </View>
              {teams.some(t=>t.id===link.teamId)&&(
                <IconButton label="Edit squad identity" icon="create-outline" onPress={()=>router.push({pathname:'/team-editor',params:{id:link.teamId}})}/>
              )}
            </View>
          )):(
            <Body muted>Use “This is me” in a saved squad to tie your career cleanly to that team instead of matching names across every squad.</Body>
          )}
          <Action label="Manage local squads" secondary onPress={()=>router.push('/(tabs)/teams')}/>
          <Action label="Cloud backup" icon="cloud-outline" secondary onPress={()=>router.push('/backup')}/>
        </Card>
      ):(
        <Card style={{gap:10}}>
          <Heading>Milestones & records</Heading>
          {achievements.map(a=>(
            <View
              key={a.title}
              style={{
                flexDirection:'row',
                alignItems:'center',
                gap:11,
                padding:10,
                borderRadius:14,
                backgroundColor:a.earned?palette.accentSoft:palette.chipBg,
                borderWidth:1,
                borderColor:a.earned?palette.accent:palette.cardBorder,
                opacity:a.earned?1:0.65,
              }}
            >
              <View
                style={{
                  width:36,
                  height:36,
                  borderRadius:12,
                  backgroundColor:a.earned?palette.accent:palette.card,
                  alignItems:'center',
                  justifyContent:'center',
                }}
              >
                <Ionicons name={a.icon} size={18} color={a.earned?'#FFFFFF':palette.sub}/>
              </View>
              <View style={{flex:1}}>
                <Text style={{fontSize:13.5,fontWeight:'800',color:palette.ink}}>{a.title}</Text>
                <Text style={{fontSize:11.5,fontWeight:'600',color:palette.sub}}>{a.detail}</Text>
              </View>
              {a.earned&&<Ionicons name="checkmark-circle" size={19} color={palette.accent}/>}
            </View>
          ))}
        </Card>
      )}
    </View>
  );
}
