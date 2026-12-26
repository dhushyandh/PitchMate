import {LocalOrganizer} from '../../components/LocalOrganizer';
import {Matchup} from '../../components/OrganizerDashboard';
import {GamePicker} from '../../components/GamePicker';
import type {FixtureView} from '../../../../shared/tournament/index';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { tournamentView, updateFixture, validSchedule } from '../../../../shared/tournament/index';
import { minutesToHHMM, hhmmToMinutes, intervalsOverlap } from '../../../../shared/tournament/scheduler';
import { DateField, TimeField } from '../../components/ScheduleFields';
import { Action, Back, Body, Card, Chip, Empty, Field, Heading, Loading, Screen, s } from '../../components/ui';
import { useFeedback } from '../../components/Feedback';
import { useData } from '../../lib/data';
import { useTheme } from '../../lib/theme';

const DEFAULT_MATCH_MINUTES = 120;
const MIN_REST_MINUTES = 60;
const DURATION_OPTIONS = [60, 90, 120, 150, 180] as const;

export default function ManualFixtureScreen() {
  const {id} = useLocalSearchParams<{id:string}>();
  return <LocalOrganizer id={id}><ManualForm key={id} /></LocalOrganizer>;
}
function ManualForm() {
  const {id,fixture}=useLocalSearchParams<{id?:string;fixture?:string}>();
  const { data, ready, commit } = useData();
  const { notify } = useFeedback();
  const { palette, isDark } = useTheme();

  const tournament = data.tournaments.find((t) => t.id === id);
  const view = useMemo(
    () => (tournament ? tournamentView(tournament, data.matches, false) : null),
    [tournament, data.matches]
  );

  const games=useMemo(()=>view?.fixtures.filter(f=>f.status==='ready'&&!f.match&&f.teams.every(x=>x&&!tournament?.excluded?.includes(x.id)))??[],[view,tournament]);
  const initial=games.find(f=>f.key===fixture)??(games.length===1?games[0]:undefined);
  const [selection,setSelection]=useState<FixtureView|undefined>(initial);
  const matchedFixture=games.find(f=>f.key===selection?.key)??(!selection&&games.length===1?games[0]:undefined);
  const [date,setDate]=useState(initial?.edit.date??'');
  const [time,setTime]=useState(initial?.edit.time??'');
  const [durationMinutes,setDurationMinutes]=useState(initial?.edit.durationMinutes??DEFAULT_MATCH_MINUTES);
  const [ground,setGround]=useState(initial?.edit.ground??tournament?.ground??'');
  const [locked,setLocked]=useState(true);
  const [saving,setSaving]=useState(false);
  const teamAId=matchedFixture?.teams[0]?.id,teamBId=matchedFixture?.teams[1]?.id;
  function selectGame(game:FixtureView){
    setSelection(game);
    setDate(game.edit.date??date);
    setTime(game.edit.time??'');
    setGround(game.edit.ground??ground??'');
    setDurationMinutes(game.edit.durationMinutes??durationMinutes);
  }
  const others=games.filter(f=>f.key!==matchedFixture?.key&&!f.edit.locked&&(!f.edit.date||!f.edit.time));
  const day=(offset:number)=>{
    const d=new Date();d.setDate(d.getDate()+offset);
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  };
  const conflictMessage = useMemo(() => {
    if (!tournament || !view || !matchedFixture) return null;
    if (tournament.archived || tournament.phase==='cancelled'||tournament.phase==='registration')return 'Scheduling is unavailable in this phase.';
    if(selection&&(JSON.stringify(selection.edit)!==JSON.stringify(matchedFixture.edit)||selection.teams.some((t,i)=>t?.id!==matchedFixture.teams[i]?.id)))return 'Fixture changed. Reopen this game to refresh.';
    if (matchedFixture.status === 'completed' || matchedFixture.status === 'no-result') {
      return 'This fixture already has a finalized result.';
    }
    if (matchedFixture.edit.locked) return 'Unlock the schedule in fixture details first.';
    if (!date.trim() || !time.trim()) return 'Choose a date and start time.';
    if (!validSchedule({ date: date.trim(), time: time.trim() })) return 'Enter a valid date and time.';
    const start = hhmmToMinutes(time.trim());
    if (start === null) return 'Enter a valid start time.';
    const end = start + durationMinutes;
    if(end>1440)return 'Choose an earlier time so play ends by midnight.';
    if(!ground.trim())return 'Enter a ground.';
    const g = (ground.trim() || tournament.ground).toLowerCase();

    for (const other of view.fixtures) {
      if (other.key === matchedFixture.key || other.status === 'bye') continue;
      if (!other.edit.date || !other.edit.time) continue;
      const os = hhmmToMinutes(other.edit.time);
      if (os === null) continue;
      const oe = os + (other.edit.durationMinutes??DEFAULT_MATCH_MINUTES);

      // Block scheduling Final before a Semifinal finishes + rest window.
      if (
        matchedFixture.stage === 'final' &&
        other.stage === 'knockout' &&
        other.roundLabel.toLowerCase().includes('semi')
      ) {
        if (date.trim() < other.edit.date) {
          return `Knockout rule: Final cannot be scheduled before semifinal ${other.key} (${other.edit.date}).`;
        }
        if (date.trim() === other.edit.date && start < oe + MIN_REST_MINUTES) {
          return `Knockout rule: Final must start at least ${MIN_REST_MINUTES} min after semifinal ${other.key} finishes.`;
        }
      }

      if (other.edit.date !== date.trim()) continue;
      const og = (other.edit.ground || tournament.ground).toLowerCase();
      if (g && og === g && intervalsOverlap(start, end, os, oe)) {
        return `Ground conflict: ${other.key} is already booked on ${other.edit.ground || tournament.ground} at ${other.edit.time}.`;
      }
      if (other.teams.some((t) => t && (t.id === teamAId || t.id === teamBId))) {
        if (intervalsOverlap(start, end, os, oe)) {
          return `Team conflict: One of these teams already plays ${other.key} at ${other.edit.time}.`;
        }
        if (intervalsOverlap(start, end, os - MIN_REST_MINUTES, oe + MIN_REST_MINUTES)) {
          return `Rest violation: Teams need at least ${MIN_REST_MINUTES} min rest around ${other.key} (${other.edit.time}).`;
        }
      }
    }
    return null;
  }, [tournament, view, matchedFixture, selection, date, time, durationMinutes, ground, teamAId, teamBId]);

  const groundChoices = useMemo(() => {
    if (!tournament || !view) return [];
    const set = new Set<string>();
    if (tournament.ground.trim()) set.add(tournament.ground.trim());
    for (const f of view.fixtures) if (f.edit.ground?.trim()) set.add(f.edit.ground.trim());
    return [...set];
  }, [tournament, view]);

  if (!ready) return <Loading />;
  if (!tournament || !view) {
    return (
      <Screen>
        <Back title="Manual fixture" />
        <Empty title="Tournament not found" detail="Open a saved tournament to schedule fixtures manually." />
      </Screen>
    );
  }

  async function saveFixture(addAnother = false) {
    if (!matchedFixture || conflictMessage || saving) return;
    setSaving(true);
    try {
      await commit((state) => {
        const cur = state.tournaments.find((x) => x.id === tournament!.id);
        if (!cur) throw new Error('Tournament not found.');
        if (JSON.stringify(cur) !== JSON.stringify(tournament) || JSON.stringify(state.matches.filter(m => m.config.id === matchedFixture.matchId)) !== JSON.stringify(matchedFixture.match ? [matchedFixture.match] : []))
          throw new Error('Fixture changed. Refresh and select the teams again.');
        const next = updateFixture(cur, state.matches, matchedFixture.key, {
          durationMinutes,
          locked: locked ? true : undefined,
          date: date.trim() || undefined,
          time: time.trim() || undefined,
          ground: ground.trim() || undefined,
        });
        return {
          ...state,
          tournaments: state.tournaments.map((x) => (x.id === cur.id ? next : x)),
        };
      });
      notify({
        title: locked ? `Fixture ${matchedFixture.key} scheduled & protected` : `Fixture ${matchedFixture.key} saved`,
        tone: 'success',
      });
      if (addAnother) {
        if(others[0])selectGame(others[0]);
      } else {
        router.back();
      }
    } catch (e) {
      notify({ title: 'Could not save fixture', detail: e instanceof Error ? e.message : String(e), tone: 'error' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen compact>
      <Back title="Schedule a game" />
      {!matchedFixture?<GamePicker games={games} pick={selectGame}/>:<>
        <Card style={{gap:10}}>
          <Text style={{fontSize:12,color:palette.accent,fontWeight:'800'}}>{matchedFixture.roundLabel} · {matchedFixture.key}</Text>
          <Matchup game={matchedFixture}/>
          {games.length>1&&<Chip label="Change game" selected={false} onPress={()=>setSelection(undefined)}/>}
        </Card>
        {matchedFixture.edit.locked?<Card style={{gap:10}}><Heading>Schedule locked</Heading>
          <Body>{matchedFixture.edit.date} · {matchedFixture.edit.time} · {matchedFixture.edit.ground||tournament.ground}</Body>
          <Action label="Open fixture to unlock" onPress={()=>router.push({pathname:'/tournaments/fixture',params:{id:tournament.id,fixture:matchedFixture.key}})}/>
        </Card>:<Card style={{gap:10}}>
          <Heading>Date & time</Heading>
          <View style={s.row}>{['Today','Tomorrow'].map((label,i)=><Chip key={label} label={label} selected={date===day(i)} onPress={()=>setDate(day(i))}/>)}</View>
          <DateField label="Match date" value={date} onChangeText={setDate} />
          <TimeField label="Start time" value={time} onChangeText={setTime} />
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: palette.sub }}>Duration ({durationMinutes} min · min {MIN_REST_MINUTES} min rest)</Text>
            <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
              {DURATION_OPTIONS.map(m=><Pressable accessibilityRole="button" accessibilityState={{selected:durationMinutes===m}} key={m} onPress={()=>setDurationMinutes(m)}
                style={{flexGrow:1,minWidth:46,alignItems:'center',paddingVertical:12,paddingHorizontal:4,borderRadius:13,backgroundColor:durationMinutes===m?palette.accent:palette.chipBg}}>
                <Text style={{fontSize:13,fontWeight:'700',color:durationMinutes===m?'white':palette.ink}}>{m}m</Text>
              </Pressable>)}
            </View>
          </View>
          {groundChoices.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {groundChoices.map((g) => (
                <Chip key={g} label={g} selected={ground === g} onPress={() => setGround(g)} />
              ))}
            </ScrollView>
          )}
          <Field label="Ground" value={ground} onChangeText={setGround} maxLength={150} placeholder="Ground name" />
          {!!time&&!!date&&!conflictMessage&&<Body muted>Ends at {minutesToHHMM((hhmmToMinutes(time)??0)+durationMinutes)} · {durationMinutes} min</Body>}
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: locked }}
            onPress={() => setLocked((v) => !v)}
            style={s.row}
          >
            <Ionicons
              name={locked ? 'checkbox' : 'square-outline'}
              size={22}
              color={locked ? palette.accent : palette.sub}
            />
            <Text style={{ flex: 1, fontSize: 13, color: palette.ink }}>
              Lock this time and ground after saving
            </Text>
          </Pressable>
          {!!date&&!!time&&!!conflictMessage && (
            <View
              style={{
                padding: 10,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: isDark ? '#8E3E52' : '#E28AA0',
                backgroundColor: isDark ? '#3F1F2E' : '#FBE7EC',
              }}
            >
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: isDark ? '#F6A4B7' : '#A52343' }}>
                {conflictMessage}
              </Text>
            </View>
          )}
          <Action label={saving?'Saving…':locked?'Save & lock game':'Save game'} icon="checkmark-circle-outline" disabled={saving||!!conflictMessage} onPress={()=>void saveFixture(false)}/>
          {!!others.length&&<Action secondary label={'Save & schedule next ('+others.length+')'} disabled={saving||!!conflictMessage} onPress={()=>void saveFixture(true)}/>}
        </Card>}
      </>}
    </Screen>
  );
}
