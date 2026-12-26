import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { oversText, type MatchConfig, type ScoreState } from '../../../shared/scoring-engine/index';
import { readPending, writePending } from '../lib/scoring-outbox';
import { useTheme } from '../lib/theme';
import { Action, Heading, s } from './ui';

type Candidate = {
  key: string;
  name: string;
  team: string;
  statLine: string;
  impact: number;
};

function storageKey(matchId: string) {
  return `pitchmate:potm:${matchId}`;
}

export function PlayerOfTheMatchCard({
  config,
  state,
  canEdit,
}: {
  config: MatchConfig;
  state: ScoreState;
  canEdit: boolean;
}) {
  const { palette, isDark } = useTheme();
  const [selected, setSelected] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);

  const candidates = useMemo<Candidate[]>(() => {
    const map = new Map<string, { name: string; team: string; runs: number; balls: number; batted: boolean; wickets: number; conceded: number; bowledBalls: number }>();
    for (const inn of state.innings) {
      const batTeam = config.teams[inn.batting].name;
      const bowlTeam = config.teams[1 - inn.batting].name;
      for (const b of inn.batters) {
        const key = `${batTeam}::${b.name}`;
        const cur = map.get(key) ?? { name: b.name, team: batTeam, runs: 0, balls: 0, batted: false, wickets: 0, conceded: 0, bowledBalls: 0 };
        cur.runs += b.runs;
        cur.balls += b.balls;
        cur.batted = true;
        map.set(key, cur);
      }
      for (const bw of inn.bowlers) {
        const key = `${bowlTeam}::${bw.name}`;
        const cur = map.get(key) ?? { name: bw.name, team: bowlTeam, runs: 0, balls: 0, batted: false, wickets: 0, conceded: 0, bowledBalls: 0 };
        cur.wickets += bw.wickets;
        cur.conceded += bw.runs;
        cur.bowledBalls += bw.balls;
        map.set(key, cur);
      }
    }
    return [...map.entries()]
      .map(([key, p]) => {
        const parts: string[] = [];
        if (p.batted && (p.runs > 0 || p.balls > 0)) parts.push(`${p.runs} (${p.balls})`);
        if (p.bowledBalls > 0) parts.push(`${p.wickets}/${p.conceded} (${oversText(p.bowledBalls)})`);
        return {
          key,
          name: p.name,
          team: p.team,
          statLine: parts.join(' · ') || 'Played',
          impact: p.runs + p.wickets * 20,
        };
      })
      .sort((a, b) => b.impact - a.impact || a.name.localeCompare(b.name));
  }, [config.teams, state.innings]);

  useEffect(() => {
    let alive = true;
    void readPending<string[]>(storageKey(config.id))
      .then((saved) => {
        if (alive && Array.isArray(saved)) setSelected(saved.slice(0, 2));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [config.id]);

  const winners = useMemo(
    () => selected.map((k) => candidates.find((c) => c.key === k)).filter((x): x is Candidate => !!x),
    [selected, candidates]
  );

  function openPicker() {
    setDraft(selected);
    setOpen(true);
  }

  function toggleCandidate(key: string) {
    setDraft((prev) => {
      if (prev.includes(key)) return prev.filter((x) => x !== key);
      if (prev.length >= 2) return prev;
      return [...prev, key];
    });
  }

  async function saveWinners() {
    const next = draft.slice(0, 2);
    setSelected(next);
    setOpen(false);
    await writePending(storageKey(config.id), next.length ? next : null).catch(() => undefined);
  }

  if (winners.length === 0 && !canEdit) return null;

  return (
    <>
      {winners.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Player of the Match"
          disabled={!canEdit}
          onPress={openPicker}
          style={({ pressed }) => ({ borderRadius: 22, overflow: 'hidden', opacity: pressed && canEdit ? 0.9 : 1 })}
        >
          <LinearGradient
            colors={isDark ? ['#352052', '#4D2B7A'] : ['#4E2A84', '#7C4DFF']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ paddingHorizontal: 15, paddingVertical: 13, gap: 10 }}
          >
            <View style={s.between}>
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#E9D5FF', letterSpacing: 0.6 }}>
                {winners.length > 1 ? 'PLAYERS OF THE MATCH' : 'PLAYER OF THE MATCH'}
              </Text>
              {canEdit && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                  <Ionicons name="pencil" size={12} color="#E9D5FF" />
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#E9D5FF' }}>Edit</Text>
                </View>
              )}
            </View>
            <View style={{ gap: 9 }}>
              {winners.map((w) => (
                <View key={w.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: 15.5, fontWeight: '800', color: '#FFFFFF' }} numberOfLines={1}>
                      {w.name}
                    </Text>
                    <Text style={{ fontSize: 12, fontWeight: '600', color: '#EFE3FF' }} numberOfLines={1}>
                      {w.team} · {w.statLine}
                    </Text>
                  </View>
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 22,
                      backgroundColor: '#FFFFFF24',
                      borderWidth: 1.5,
                      borderColor: '#FFFFFF66',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ fontSize: 16, fontWeight: '800', color: '#FFFFFF' }}>
                      {w.name.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </LinearGradient>
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={openPicker}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: palette.card,
            borderColor: palette.cardBorder,
            borderWidth: 1,
            borderRadius: 18,
            paddingHorizontal: 14,
            paddingVertical: 12,
            opacity: pressed ? 0.82 : 1,
          })}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View
              style={{
                width: 34,
                height: 34,
                borderRadius: 12,
                backgroundColor: palette.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="trophy-outline" size={18} color={palette.accent} />
            </View>
            <View style={{ gap: 1 }}>
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: palette.ink }}>Player of the Match</Text>
              <Text style={{ fontSize: 11.5, color: palette.sub }}>Tap to pick up to 2 performers</Text>
            </View>
          </View>
          <Ionicons name="add-circle-outline" size={22} color={palette.accent} />
        </Pressable>
      )}

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#12091E88' }}>
          <Pressable style={{ flex: 1 }} onPress={() => setOpen(false)} />
          <View
            style={{
              maxHeight: '78%',
              backgroundColor: isDark ? '#1E142C' : '#FBF6FF',
              borderColor: palette.cardBorder,
              borderTopWidth: 1,
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              padding: 18,
              gap: 12,
            }}
          >
            <View style={{ alignSelf: 'center', width: 42, height: 5, borderRadius: 3, backgroundColor: palette.divider }} />
            <View style={s.between}>
              <Heading>Player of the Match</Heading>
              <Text style={{ fontSize: 12, fontWeight: '800', color: palette.accent }}>{draft.length} / 2 selected</Text>
            </View>
            <ScrollView contentContainerStyle={{ gap: 7 }} showsVerticalScrollIndicator={false}>
              {candidates.map((c) => {
                const isPicked = draft.includes(c.key);
                const disabled = !isPicked && draft.length >= 2;
                return (
                  <Pressable
                    key={c.key}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isPicked, disabled }}
                    disabled={disabled}
                    onPress={() => toggleCandidate(c.key)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: isPicked ? palette.accent : palette.cardBorder,
                      backgroundColor: isPicked ? palette.accentSoft : palette.card,
                      opacity: disabled ? 0.45 : 1,
                    }}
                  >
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 17,
                        backgroundColor: isPicked ? palette.accent : palette.chipBg,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text style={{ fontSize: 13, fontWeight: '800', color: isPicked ? '#FFFFFF' : palette.ink }}>
                        {c.name.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1, gap: 1 }}>
                      <Text style={{ fontSize: 13.5, fontWeight: '800', color: palette.ink }} numberOfLines={1}>
                        {c.name}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: palette.sub }} numberOfLines={1}>
                        {c.team} · {c.statLine}
                      </Text>
                    </View>
                    <Ionicons
                      name={isPicked ? 'checkmark-circle' : 'ellipse-outline'}
                      size={21}
                      color={isPicked ? palette.accent : palette.divider}
                    />
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Action label="Cancel" secondary onPress={() => setOpen(false)} />
              </View>
              <View style={{ flex: 1 }}>
                <Action label="Save" onPress={() => void saveWinners()} />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}
