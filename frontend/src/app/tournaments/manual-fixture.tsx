import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { tournamentView, updateFixture, validSchedule } from '../../../../shared/tournament/index';
import { hhmmToMinutes, intervalsOverlap } from '../../../../shared/tournament/scheduler';
import { DateField, TimeField } from '../../components/ScheduleFields';
import { Action, Back, Badge, Body, Card, Chip, Empty, Field, Heading, Loading, Screen, s } from '../../components/ui';
import { useFeedback } from '../../components/Feedback';
import { useData } from '../../lib/data';
import { useTheme } from '../../lib/theme';

const DEFAULT_MATCH_MINUTES = 120;
const MIN_REST_MINUTES = 60;
const DURATION_OPTIONS = [60, 90, 120, 150, 180] as const;

export default function ManualFixtureScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, ready, commit } = useData();
  const { notify } = useFeedback();
  const { palette, isDark } = useTheme();

  const tournament = data.tournaments.find((t) => t.id === id);
  const view = useMemo(
    () => (tournament ? tournamentView(tournament, data.matches, false) : null),
    [tournament, data.matches]
  );

  const [teamAId, setTeamAId] = useState('');
  const [teamBId, setTeamBId] = useState('');
  const [searchA, setSearchA] = useState('');
  const [searchB, setSearchB] = useState('');
  const [openPicker, setOpenPicker] = useState<'a' | 'b' | null>(null);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [durationMinutes, setDurationMinutes] = useState<number>(DEFAULT_MATCH_MINUTES);
  const [ground, setGround] = useState(tournament?.ground ?? '');
  const [locked, setLocked] = useState(true);
  const [saving, setSaving] = useState(false);

  const [selectedLeg, setSelectedLeg] = useState('');
  const legs = useMemo(() => {
    if (!view || !teamAId || !teamBId || teamAId === teamBId) return [];
    return (
      view.fixtures.filter(
        (f) =>
          f.teams[0] &&
          f.teams[1] &&
          ((f.teams[0].id === teamAId && f.teams[1].id === teamBId) ||
            (f.teams[0].id === teamBId && f.teams[1].id === teamAId))
      )
    );
  }, [view, teamAId, teamBId]);

  const matchedFixture = legs.find(f => f.key === selectedLeg) ?? legs[0];
  const conflictMessage = useMemo(() => {
    if (!tournament || !view || !matchedFixture) return null;
    if (matchedFixture.status === 'completed' || matchedFixture.status === 'no-result') {
      return 'This fixture already has a finalized result.';
    }
    if (matchedFixture.edit.locked) return 'Unlock the schedule in fixture details first.';
    if (!date.trim() || !time.trim()) return 'Choose a date and start time.';
    if (!validSchedule({ date: date.trim(), time: time.trim() })) return 'Enter a valid date and time.';
    const start = hhmmToMinutes(time.trim());
    if (start === null) return 'Enter a valid start time.';
    const end = start + durationMinutes;
    const g = (ground.trim() || tournament.ground).toLowerCase();

    for (const other of view.fixtures) {
      if (other.key === matchedFixture.key || other.status === 'bye') continue;
      if (!other.edit.date || !other.edit.time) continue;
      const os = hhmmToMinutes(other.edit.time);
      if (os === null) continue;
      const oe = os + DEFAULT_MATCH_MINUTES;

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
  }, [tournament, view, matchedFixture, date, time, durationMinutes, ground, teamAId, teamBId]);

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

  const excluded = new Set(tournament.excluded ?? []);
  const eligibleTeams = tournament.teams.filter((t) => !excluded.has(t.id));

  const teamA = tournament.teams.find((t) => t.id === teamAId);
  const teamB = tournament.teams.find((t) => t.id === teamBId);
  const filterTeams = (q: string, otherId: string) =>
    eligibleTeams.filter(
      (t) => t.id !== otherId && t.name.toLowerCase().includes(q.trim().toLowerCase())
    );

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
        setTeamAId('');
        setTeamBId('');
        setTime('');
        setOpenPicker(null);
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
      <Back title="Manual fixture schedule" />

      <Card style={{ gap: 10 }}>
        <Heading>Pick matchup</Heading>
        <Body muted>Select two eligible approved teams to schedule or reschedule their fixture.</Body>

        {/* Team A dropdown */}
        <View style={{ gap: 6 }}>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: palette.sub }}>Team A</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setOpenPicker(openPicker === 'a' ? null : 'a')}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 14,
              minHeight: 48,
              borderRadius: 15,
              borderWidth: 1,
              borderColor: openPicker === 'a' ? palette.accent : palette.fieldBorder,
              backgroundColor: palette.fieldBg,
            }}
          >
            <View style={s.row}>
              {teamA && <Badge team={teamA} size={28} />}
              <Text style={{ fontSize: 14.5, fontWeight: '700', color: teamA ? palette.ink : palette.placeholder }}>
                {teamA ? teamA.name : 'Select Team A'}
              </Text>
            </View>
            <Ionicons name={openPicker === 'a' ? 'chevron-up' : 'chevron-down'} size={18} color={palette.sub} />
          </Pressable>
          {openPicker === 'a' && (
            <Card style={{ gap: 6, padding: 10 }}>
              <TextInput
                value={searchA}
                onChangeText={setSearchA}
                placeholder="Search Team A…"
                placeholderTextColor={palette.placeholder}
                style={{
                  borderWidth: 1,
                  borderColor: palette.fieldBorder,
                  borderRadius: 12,
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                  color: palette.ink,
                }}
              />
              {filterTeams(searchA, teamBId).map((t) => (
                <Pressable
                  key={t.id}
                  onPress={() => {
                    setTeamAId(t.id);
                    setOpenPicker(null);
                    setSearchA('');
                  }}
                  style={{ ...s.row, paddingVertical: 6 }}
                >
                  <Badge team={t} size={26} />
                  <Text style={{ fontSize: 14, fontWeight: '700', color: palette.ink }}>{t.name}</Text>
                </Pressable>
              ))}
            </Card>
          )}
        </View>

        {/* Team B dropdown */}
        <View style={{ gap: 6 }}>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: palette.sub }}>Team B</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setOpenPicker(openPicker === 'b' ? null : 'b')}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 14,
              minHeight: 48,
              borderRadius: 15,
              borderWidth: 1,
              borderColor: openPicker === 'b' ? palette.accent : palette.fieldBorder,
              backgroundColor: palette.fieldBg,
            }}
          >
            <View style={s.row}>
              {teamB && <Badge team={teamB} size={28} />}
              <Text style={{ fontSize: 14.5, fontWeight: '700', color: teamB ? palette.ink : palette.placeholder }}>
                {teamB ? teamB.name : 'Select Team B'}
              </Text>
            </View>
            <Ionicons name={openPicker === 'b' ? 'chevron-up' : 'chevron-down'} size={18} color={palette.sub} />
          </Pressable>
          {openPicker === 'b' && (
            <Card style={{ gap: 6, padding: 10 }}>
              <TextInput
                value={searchB}
                onChangeText={setSearchB}
                placeholder="Search Team B…"
                placeholderTextColor={palette.placeholder}
                style={{
                  borderWidth: 1,
                  borderColor: palette.fieldBorder,
                  borderRadius: 12,
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                  color: palette.ink,
                }}
              />
              {filterTeams(searchB, teamAId).map((t) => (
                <Pressable
                  key={t.id}
                  onPress={() => {
                    setTeamBId(t.id);
                    setOpenPicker(null);
                    setSearchB('');
                  }}
                  style={{ ...s.row, paddingVertical: 6 }}
                >
                  <Badge team={t} size={26} />
                  <Text style={{ fontSize: 14, fontWeight: '700', color: palette.ink }}>{t.name}</Text>
                </Pressable>
              ))}
            </Card>
          )}
        </View>

        {excluded.size > 0 && (
          <View style={{ gap: 4 }}>
            <Body muted>Unavailable teams (cannot be scheduled):</Body>
            {tournament.teams
              .filter((t) => excluded.has(t.id))
              .map((t) => (
                <Text key={t.id} style={{ fontSize: 12, color: palette.sub }}>
                  • {t.name} — disqualified or withdrawn
                </Text>
              ))}
          </View>
        )}

        {!!teamAId && !!teamBId && !matchedFixture && (
          <Body muted>No pending fixture exists between these two teams in the current format.</Body>
        )}

        {legs.length > 1 && legs.map(leg => (
          <Action key={leg.key} secondary={matchedFixture.key !== leg.key} label={leg.roundLabel + ' · ' + leg.key} onPress={() => setSelectedLeg(leg.key)} />
        ))}
        {matchedFixture && (
          <Text style={{ fontSize: 12.5, fontWeight: '800', color: palette.accent }}>
            Stage: {matchedFixture.stage.toUpperCase()} · {matchedFixture.roundLabel} · {matchedFixture.key}
          </Text>
        )}
      </Card>

      {matchedFixture && (
        <Card style={{ gap: 10 }}>
          <Heading>Date, time & ground</Heading>
          <DateField label="Match date" value={date} onChangeText={setDate} />
          <TimeField label="Start time" value={time} onChangeText={setTime} />
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: palette.sub }}>Duration ({durationMinutes} min · min {MIN_REST_MINUTES} min rest)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {DURATION_OPTIONS.map((m) => (
                <Chip key={m} label={`${m} min`} selected={durationMinutes === m} onPress={() => setDurationMinutes(m)} />
              ))}
            </ScrollView>
          </View>
          {groundChoices.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {groundChoices.map((g) => (
                <Chip key={g} label={g} selected={ground === g} onPress={() => setGround(g)} />
              ))}
            </ScrollView>
          )}
          <Field label="Ground" value={ground} onChangeText={setGround} maxLength={150} placeholder="Ground name" />
          <Body muted>Scorer: Assign later from the fixture match-day screen.</Body>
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
              Protect slot from auto-scheduler regeneration
            </Text>
          </Pressable>
          {!!conflictMessage && (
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
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <Action
                label={saving ? 'Saving…' : 'Save fixture'}
                icon="checkmark-circle-outline"
                disabled={saving || !!conflictMessage || !date.trim() || !time.trim()}
                onPress={() => void saveFixture(false)}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Action
                secondary
                label="Save & add another"
                icon="add-outline"
                disabled={saving || !!conflictMessage || !date.trim() || !time.trim()}
                onPress={() => void saveFixture(true)}
              />
            </View>
          </View>
        </Card>
      )}
    </Screen>
  );
}
