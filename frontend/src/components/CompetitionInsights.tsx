import { useState } from 'react';
import { Text, View, ScrollView } from 'react-native';
import { slotLabel, type FixtureView } from '../../../shared/tournament/index';
import { Body, Card, Chip, Heading } from './ui';
import { useTheme } from '../lib/theme';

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
