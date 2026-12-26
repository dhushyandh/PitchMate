import {LocalOrganizer} from '../../components/LocalOrganizer';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { tournamentView } from '../../../../shared/tournament/index';
import {
  applyPlan,
  planSchedule,
  minutesToHHMM,
  type VenueConfig,
} from '../../../../shared/tournament/scheduler';
import { useData } from '../../lib/data';
import {
  Action,
  Back,
  Body,
  Card,
  Chip,
  Empty,
  Field,
  Heading,
  Loading,
  Screen,
  s,
} from '../../components/ui';
import { DateField } from '../../components/ScheduleFields';
import { useFeedback } from '../../components/Feedback';
import { useTheme } from '../../lib/theme';

function todayYMD(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export default function TournamentSchedule() {
  const {id} = useLocalSearchParams<{id:string}>();
  return <LocalOrganizer id={id}><Editor key={id} /></LocalOrganizer>;
}
function Editor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, ready, commit } = useData();
  const { notify } = useFeedback();
  const { palette } = useTheme();

  const tournament = data.tournaments.find((t) => t.id === id);
  const view = useMemo(
    () => (tournament ? tournamentView(tournament, data.matches, false) : null),
    [tournament, data.matches],
  );

  const [venues, setVenues] = useState<VenueConfig[]>(() => [
    {
      id: 'v-1',
      name: tournament?.ground?.trim() || 'Main Ground',
      openMinutes: 9 * 60,
      closeMinutes: 20 * 60,
    },
  ]);
  const [newVenue, setNewVenue] = useState('');
  const [startDate, setStartDate] = useState(todayYMD());
  const [duration, setDuration] = useState('120');
  const [rest, setRest] = useState('60');
  const [perDay, setPerDay] = useState('1');
  const [preview, setPreview] = useState<ReturnType<typeof planSchedule> | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'calendar' | 'round'>('list');
  const [saving, setSaving] = useState(false);

  if (!ready) return <Loading />;
  if (!tournament || !view) {
    return (
      <Screen>
        <Back title="Schedule" />
        <Empty title="Tournament not found" detail="Open a valid tournament to schedule its fixtures." />
      </Screen>
    );
  }

  const schedulable = view.fixtures.filter(
    (f) =>
      f.status !== 'bye' &&
      f.status !== 'completed' &&
      f.status !== 'no-result' &&
      !f.match &&
      !(f.edit.date && f.edit.time),
  );

  function addVenue() {
    const clean = newVenue.trim();
    if (!clean) return;
    if (venues.some((v) => v.name.toLowerCase() === clean.toLowerCase())) {
      notify({ title: 'Venue already added', tone: 'warning' });
      return;
    }
    setVenues((prev) => [
      ...prev,
      { id: `v-${Date.now()}`, name: clean, openMinutes: 9 * 60, closeMinutes: 20 * 60 },
    ]);
    setNewVenue('');
    setPreview(null);
  }

  const options = {
    venues,
    startDate,
    matchDurationMinutes: Number(duration),
    bufferMinutes: 30,
    minTeamRestMinutes: rest.trim() ? Number(rest) : NaN,
    maxMatchesPerTeamPerDay: Number(perDay),
  };
  function runPreview() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      notify({ title: 'Enter a valid start date', detail: 'Use YYYY-MM-DD format.', tone: 'warning' });
      return;
    }
    let result;
    try {
      result = planSchedule(tournament!, data.matches, options);
    } catch (e) {
      notify({ title: 'Unable to plan', detail: String(e), tone: 'warning' });
      return;
    }
    setPreview(result);
    notify({
      title: `${result.assignments.length} matches planned`,
      detail: result.conflicts.length
        ? `${result.conflicts.length} conflict(s) need attention.`
        : 'Zero conflicts detected.',
      tone: result.conflicts.length ? 'warning' : 'success',
    });
  }

  async function applySchedule() {
    if (!preview || !preview.assignments.length || saving) return;
    setSaving(true);
    try {
      await commit((d) => {
        const current = d.tournaments.find((t) => t.id === id);
        if (!current) throw new Error('Tournament no longer available.');
        const updated = applyPlan(current, d.matches, options, preview, new Date().toISOString());
        return { ...d, tournaments: d.tournaments.map((t) => (t === current ? updated : t)) };
      });
      notify({
        title: 'Schedule saved',
        detail: `${preview.assignments.length} fixtures updated.`,
        tone: 'success',
      });
      router.back();
    } catch (e) {
      notify({
        title: 'Could not save schedule',
        detail: e instanceof Error ? e.message : 'Try again.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <Back title="Venue & auto-schedule" />

      <Card style={{ gap: 6 }}>
        <Heading>{tournament.name}</Heading>
        <Body muted>
          {schedulable.length} unstarted fixture{schedulable.length === 1 ? '' : 's'} ready to schedule.
          Existing timed fixtures keep their slots.
        </Body>
      </Card>

      <Card style={{ gap: 10 }}>
        <Heading>Grounds ({venues.length})</Heading>
        {venues.map((v) => (
          <View
            key={v.id}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              padding: 10,
              borderRadius: 14,
              backgroundColor: palette.chipBg,
              borderWidth: 1,
              borderColor: palette.cardBorder,
            }}
          >
            <Ionicons name="location-outline" size={18} color={palette.accent} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: palette.ink }}>{v.name}</Text>
              <Text style={{ fontSize: 11.5, color: palette.sub }}>
                {minutesToHHMM(v.openMinutes)} – {minutesToHHMM(v.closeMinutes)}
              </Text>
            </View>
            {venues.length > 1 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${v.name}`}
                onPress={() => {
                  setVenues((prev) => prev.filter((x) => x.id !== v.id));
                  setPreview(null);
                }}
              >
                <Ionicons name="close-circle-outline" size={22} color={palette.pink} />
              </Pressable>
            )}
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}>
            <Field
              label="Add ground"
              value={newVenue}
              onChangeText={setNewVenue}
              placeholder="e.g. Ground B"
            />
          </View>
          <Action label="Add" secondary onPress={addVenue} />
        </View>
      </Card>

      <Card style={{ gap: 12 }}>
        <Heading>Scheduling rules</Heading>
        <DateField
          label="Start date"
          value={startDate}
          onChangeText={(v) => {
            setPreview(null);
            setStartDate(v);
          }}
        />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Field
              label="Duration (min)"
              value={duration}
              onChangeText={(v) => {
                setPreview(null);
                setDuration(v);
              }}
              keyboardType="number-pad"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="Rest (min)"
              value={rest}
              onChangeText={(v) => {
                setPreview(null);
                setRest(v);
              }}
              keyboardType="number-pad"
            />
          </View>
        </View>
        <View style={{ gap: 6 }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: palette.ink }}>
            Max matches / team / day
          </Text>
          <View style={{ flexDirection: 'row', gap: 7 }}>
            {['1', '2', '3'].map((n) => (
              <Chip
                key={n}
                label={`${n} / day`}
                selected={perDay === n}
                onPress={() => {
                  setPreview(null);
                  setPerDay(n);
                }}
              />
            ))}
          </View>
        </View>
        <Action
          label="Select a game manually"
          icon="swap-horizontal-outline"
          secondary
          onPress={() => router.push({ pathname: '/tournaments/manual-fixture', params: { id: tournament.id } })}
        />
        <Action
          label="Preview auto-schedule"
          icon="calendar-outline"
          disabled={!schedulable.length || !venues.length}
          onPress={runPreview}
        />
      </Card>

      {preview && (
        <Card style={{ gap: 10 }}>
          <View style={s.between}>
            <Heading>Preview ({preview.assignments.length})</Heading>
            {preview.conflicts.length > 0 && (
              <Text style={{ fontSize: 12, fontWeight: '800', color: palette.pink }}>
                {preview.conflicts.length} conflicts
              </Text>
            )}
          </View>
          {preview.conflicts.map((c) => (
            <View
              key={c.fixtureKey}
              style={{
                padding: 10,
                borderRadius: 12,
                backgroundColor: palette.chipBg,
                borderWidth: 1,
                borderColor: palette.pink,
              }}
            >
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: palette.pink }}>{c.fixtureKey}</Text>
              <Text style={{ fontSize: 12, color: palette.sub }}>{c.message}</Text>
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {(['list', 'calendar', 'round'] as const).map((m) => (
              <Chip
                key={m}
                label={m === 'list' ? 'List' : m === 'calendar' ? 'Calendar' : 'Round'}
                selected={viewMode === m}
                onPress={() => setViewMode(m)}
              />
            ))}
          </View>
          {viewMode === 'calendar'
            ? [...new Set(preview.assignments.map((a) => a.date))].map((day) => (
                <View key={day} style={{ gap: 4, borderTopWidth: 1, borderTopColor: palette.divider, paddingTop: 6 }}>
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: palette.accent }}>{day}</Text>
                  {preview.assignments
                    .filter((a) => a.date === day)
                    .map((slot) => (
                      <Text key={slot.fixtureKey} style={{ fontSize: 12, color: palette.ink }}>
                        {slot.time} · {slot.fixtureKey} · {slot.venueName}
                      </Text>
                    ))}
                </View>
              ))
            : viewMode === 'round'
              ? [...new Set(preview.assignments.map((a) => a.fixtureKey.split('-')[0]))].map((grp) => (
                  <View key={grp} style={{ gap: 4, borderTopWidth: 1, borderTopColor: palette.divider, paddingTop: 6 }}>
                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: palette.accent }}>Round {grp}</Text>
                    {preview.assignments
                      .filter((a) => a.fixtureKey.split('-')[0] === grp)
                      .map((slot) => (
                        <Text key={slot.fixtureKey} style={{ fontSize: 12, color: palette.ink }}>
                          {slot.fixtureKey}: {slot.date} {slot.time} · {slot.venueName}
                        </Text>
                      ))}
                  </View>
                ))
              : preview.assignments.slice(0, 20).map((slot) => (
            <View
              key={slot.fixtureKey}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingVertical: 7,
                borderTopWidth: 1,
                borderTopColor: palette.divider,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: palette.ink }}>
                  {slot.fixtureKey}
                </Text>
                <Text style={{ fontSize: 11.5, color: palette.sub }}>{slot.venueName}</Text>
              </View>
              <Text style={{ fontSize: 12, fontWeight: '700', color: palette.accent }}>
                {slot.date} · {slot.time}
              </Text>
            </View>
          ))}
          {preview.assignments.length > 20 && (
            <Body muted>+{preview.assignments.length - 20} more scheduled fixtures</Body>
          )}
          <Action
            label={saving ? 'Saving…' : `Apply & save ${preview.assignments.length} fixtures`}
            icon="checkmark-circle-outline"
            disabled={saving || !!preview.conflicts.length || !preview.assignments.length}
            onPress={() => void applySchedule()}
          />
        </Card>
      )}
    </Screen>
  );
}
