import { useState } from 'react';
import { Text, View, ScrollView } from 'react-native';
import { slotLabel, type FixtureView, type Leader } from '../../../shared/tournament/index';
import { Body, Card, Chip, Field, Heading } from './ui';
import { useTheme } from '../lib/theme';

const rate = (v: number, n: number, factor: number) => (n ? ((factor * v) / n).toFixed(2) : '—');
const metrics: [string, (p: Leader) => number | string][] = [
  ['Matches', (p) => p.matches],
  ['Runs', (p) => p.runs],
  ['High score', (p) => (p.batted ? p.highScore : '—')],
  ['Strike rate', (p) => rate(p.runs, p.balls, 100)],
  ['Fours / sixes', (p) => p.fours + ' / ' + p.sixes],
  ['Wickets', (p) => p.wickets],
  ['Economy', (p) => rate(p.conceded, p.bowledBalls, 6)],
];
export function CompetitionInsights({ players }: { players: Leader[] }) {
  const { palette } = useTheme();
  const [side, setSide] = useState<0 | 1 | null>(null);
  const [keys, setKeys] = useState(['', '']);
  const [query, setQuery] = useState('');
  if (players.length < 2) return null;
  const a = players.find((p) => p.key === keys[0]) ?? players[0];
  const b = players.find((p) => p.key === keys[1] && p !== a) ?? players.find((p) => p !== a)!;
  const pair = [a, b];
  return (
    <Card style={{ gap: 12 }}>
      <Heading>Compare players</Heading>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {pair.map((p, i) => (
          <View key={p.key} style={{ flex: 1, gap: 4 }}>
            <Chip
              label={p.name}
              selected={side === i}
              onPress={() => {
                setSide(side === i ? null : i === 0 ? 0 : 1);
                setQuery('');
              }}
            />
            <Text style={{ textAlign: 'center', color: palette.sub, fontSize: 12 }}>{p.team.name}</Text>
          </View>
        ))}
      </View>
      {side !== null && (
        <>
          <Field
            label="Change player"
            value={query}
            onChangeText={setQuery}
            placeholder="Player or squad"
          />
          {players
            .filter(
              (p) =>
                p !== pair[1 - side] &&
                (p.name + ' ' + p.team.name).toLowerCase().includes(query.trim().toLowerCase()),
            )
            .slice(0, 6)
            .map((p) => (
              <Chip
                key={p.key}
                label={p.name + ' · ' + p.team.name}
                selected={pair[side] === p}
                onPress={() => {
                  setKeys(side === 0 ? [p.key, b.key] : [a.key, p.key]);
                  setSide(null);
                }}
              />
            ))}
        </>
      )}
      {metrics.map(([name, value]) => (
        <View
          key={name}
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Body>{value(a)}</Body>
          <Text style={{ color: palette.sub, fontSize: 13 }}>{name}</Text>
          <Body>{value(b)}</Body>
        </View>
      ))}
      <Body muted>Tap a name to switch players. Rates require at least one ball.</Body>
    </Card>
  );
}
export function Bracket({ fixtures }: { fixtures: FixtureView[] }) {
  const [open, setOpen] = useState(false);
  const { palette } = useTheme();
  const draw = fixtures.filter((f) => f.stage !== 'league');
  if (!draw.length) return null;
  const rounds = [...new Set(draw.map((f) => f.round))];
  return (
    <>
      <Chip
        selected={open}
        label={open ? 'Hide bracket' : 'View knockout bracket'}
        onPress={() => setOpen(!open)}
      />
      {open && (
        <ScrollView horizontal>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {rounds.map((r) => {
              const games = draw.filter((f) => f.round === r);
              return (
                <View key={r} style={{ width: 207, gap: 8 }}>
                  <Heading>{games[0].roundLabel}</Heading>
                  {games.map((f) => (
                    <Card key={f.key} style={{ gap: 6, padding: 12 }}>
                      <Body muted>
                        {f.key} · {f.status}
                      </Body>
                      {f.teams.map((t, i) => (
                        <Text
                          key={i}
                          style={{
                            fontWeight: '700',
                            color: t && t.id === f.winnerId ? palette.accent : palette.ink,
                          }}
                        >
                          {t?.name ?? slotLabel(i ? f.b : f.a)}
                          {t && t.id === f.winnerId ? ' ✓' : ''}
                        </Text>
                      ))}
                      {f.edit.date && (
                        <Body muted>
                          {f.edit.date} {f.edit.time}
                        </Body>
                      )}
                    </Card>
                  ))}
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}
    </>
  );
}
