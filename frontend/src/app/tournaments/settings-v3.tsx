import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { formatLabel } from '../../../../shared/tournament/index';
import type { LiveTournamentDetail } from '../../../../shared/live-tournament/types';
import { Action, Back, Body, Card, Empty, ErrorBanner, Field, Heading, Screen, s } from '../../components/ui';
import { useFeedback } from '../../components/Feedback';
import { api, useCloud } from '../../lib/cloud';
import { livePath, useLiveResource } from '../../lib/live-tournament';
import { useTheme } from '../../lib/theme';

type SectionKey =
  | 'general'
  | 'registration'
  | 'rules'
  | 'scheduling'
  | 'roles'
  | 'notifications'
  | 'danger';

const SECTIONS: { key: SectionKey; title: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
  { key: 'general', title: '1. General information', icon: 'information-circle-outline' },
  { key: 'registration', title: '2. Registration', icon: 'people-outline' },
  { key: 'rules', title: '3. Competition rules', icon: 'options-outline' },
  { key: 'scheduling', title: '4. Scheduling', icon: 'calendar-outline' },
  { key: 'roles', title: '5. Roles & permissions', icon: 'shield-checkmark-outline' },
  { key: 'notifications', title: '6. Notifications', icon: 'notifications-outline' },
  { key: 'danger', title: '7. Danger zone', icon: 'warning-outline' },
];

export default function TournamentSettingsV3() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { session, loading } = useCloud();

  if (loading) {
    return (
      <Screen>
        <Back title="Tournament settings" />
        <View style={{ paddingVertical: 48, alignItems: 'center' }}>
          <ActivityIndicator size="large" />
        </View>
      </Screen>
    );
  }

  if (!session || !id) {
    return (
      <Screen>
        <Back title="Tournament settings" />
        <Empty title="Organizer access required" detail="Sign in as the tournament organizer to manage settings." />
      </Screen>
    );
  }

  return <SettingsBody key={`${session.user.id}:${id}`} id={id} token={session.access_token} />;
}

function SettingsBody({ id, token }: { id: string; token: string }) {
  const { palette, isDark } = useTheme();
  const { notify } = useFeedback();
  const resource = useLiveResource<LiveTournamentDetail>(livePath(id), token, 15000);
  const d = resource.value;
  const [open, setOpen] = useState<SectionKey>('general');
  const [reason, setReason] = useState('');
  const [confirmKind, setConfirmKind] = useState<'pause' | 'cancel' | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  if (!d) {
    return (
      <Screen>
        <Back title="Tournament settings" />
        {resource.error ? (
          <ErrorBanner title="Could not load settings" message={resource.error} onRetry={() => void resource.refresh()} />
        ) : (
          <View style={{ paddingVertical: 48, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={palette.accent} />
          </View>
        )}
      </Screen>
    );
  }

  // Strictly block spectators and non-organizer scorers from direct route navigation
  if (d.role !== 'owner') {
    return (
      <Screen>
        <Back title="Tournament settings" />
        <Card style={{ gap: 8 }}>
          <Heading>Access restricted</Heading>
          <Body muted>Only the tournament organizer can modify tournament settings.</Body>
        </Card>
      </Screen>
    );
  }

  const t = d.tournament;
  const phase = d.finished ? 'completed' : t.phase ?? 'live';
  const started = d.fixtures.some((f) => f.started);
  const closed = phase === 'completed' || phase === 'cancelled';

  async function runManage(body: Record<string, unknown>, okTitle: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const next = await api<LiveTournamentDetail>(livePath(id) + '/manage', {
        method: 'POST',
        token,
        body: { revision: d!.revision, ...body },
      });
      resource.apply(next);
      setConfirmKind(null);
      setReason('');
      notify({ title: okTitle, tone: 'success' });
    } catch (e) {
      notify({ title: 'Action failed', detail: e instanceof Error ? e.message : String(e), tone: 'error' });
      void resource.refresh();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function toggleVisibility() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const next = await api<LiveTournamentDetail>(livePath(id) + '/visibility', {
        method: 'POST',
        token,
        body: { revision: d!.revision, published: !d!.public },
      });
      resource.apply(next);
      notify({ title: next.public ? 'Tournament is public' : 'Tournament hidden', tone: 'success' });
    } catch (e) {
      notify({ title: 'Visibility unchanged', detail: e instanceof Error ? e.message : String(e), tone: 'error' });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <Screen compact>
      <Back title="Tournament settings" />
      <Card style={{ gap: 4 }}>
        <Heading>{t.name}</Heading>
        <Body muted>
          {phase.toUpperCase()} · {formatLabel(t.format)} · {t.overs} overs
          {started ? ' · Structural rules locked' : ''}
        </Body>
      </Card>

      {SECTIONS.map((sec) => {
        const expanded = open === sec.key;
        const isDanger = sec.key === 'danger';
        return (
          <Card
            key={sec.key}
            style={{
              gap: expanded ? 10 : 0,
              borderColor: isDanger && expanded ? (isDark ? '#8E3E52' : '#E28AA0') : palette.cardBorder,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              onPress={() => setOpen(sec.key)}
              style={s.between}
            >
              <View style={s.row}>
                <Ionicons name={sec.icon} size={20} color={isDanger ? palette.pink : palette.accent} />
                <Heading>{sec.title}</Heading>
              </View>
              <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={palette.sub} />
            </Pressable>

            {expanded && sec.key === 'general' && (
              <View style={{ gap: 6 }}>
                <Body>Name: {t.name}</Body>
                <Body muted>Venue: {t.ground || 'To be confirmed'}</Body>
                <Body muted>Status: {d.public ? 'Publicly visible in Discover' : 'Hidden from Discover'}</Body>
                <Action
                  secondary
                  disabled={busy}
                  label={d.public ? 'Hide public listing' : 'Make public again'}
                  onPress={() => void toggleVisibility()}
                />
              </View>
            )}

            {expanded && sec.key === 'registration' && (
              <View style={{ gap: 6 }}>
                <Body muted>
                  Phase: {phase === 'registration' ? 'Open for team applications' : 'Registration closed'}
                </Body>
                {t.registrationDeadline && (
                  <Body muted>Deadline: {new Date(t.registrationDeadline).toLocaleDateString()}</Body>
                )}
                <Action
                  secondary
                  label="Open registrations dashboard"
                  onPress={() => router.push({ pathname: '/tournaments/manage', params: { id } })}
                />
              </View>
            )}

            {expanded && sec.key === 'rules' && (
              <View style={{ gap: 6 }}>
                <Body>Format: {formatLabel(t.format)}</Body>
                <Body>Overs per innings: {t.overs}</Body>
                <Body muted>
                  {started
                    ? 'Locked because competitive matches have already started.'
                    : 'Format and overs apply to all fixtures in this tournament.'}
                </Body>
              </View>
            )}

            {expanded && sec.key === 'scheduling' && (
              <View style={{ gap: 6 }}>
                <Body muted>
                  Manage dates, start times, venues, and scorer assignments across {d.total} fixtures.
                </Body>
                <Action
                  secondary
                  label="Manage venues & schedule"
                  onPress={() => router.push({ pathname: '/tournaments/community', params: { id, name: t.name } })}
                />
              </View>
            )}

            {expanded && sec.key === 'roles' && (
              <View style={{ gap: 6 }}>
                <Body muted>
                  Assign administrators, scorers, and umpires with server-enforced RBAC permissions.
                </Body>
                <Action
                  secondary
                  label="Open roles & members"
                  onPress={() => router.push({ pathname: '/tournaments/community', params: { id, name: t.name } })}
                />
              </View>
            )}

            {expanded && sec.key === 'notifications' && (
              <View style={{ gap: 6 }}>
                <Body muted>Publish announcements and review tournament activity logs.</Body>
                <Action
                  secondary
                  label="Open announcements"
                  onPress={() => router.push({ pathname: '/tournaments/community', params: { id, name: t.name } })}
                />
                <Action secondary label="View my notifications" onPress={() => router.push('/notifications')} />
              </View>
            )}

            {expanded && sec.key === 'danger' && (
              <View style={{ gap: 8 }}>
                {closed ? (
                  <Body muted>This tournament is {phase}. Historical scorecards remain preserved.</Body>
                ) : (
                  <>
                    {phase === 'paused' && (
                      <Action
                        label="Resume scoring"
                        disabled={busy}
                        onPress={() => void runManage({ kind: 'resume' }, 'Tournament resumed')}
                      />
                    )}
                    {phase === 'live' && (
                      <Action
                        secondary
                        label="Pause scoring"
                        disabled={busy}
                        onPress={() => {
                          setConfirmKind('pause');
                          setReason('');
                        }}
                      />
                    )}
                    <Action
                      secondary
                      label="Cancel tournament permanently"
                      disabled={busy}
                      onPress={() => {
                        setConfirmKind('cancel');
                        setReason('');
                      }}
                    />
                    {confirmKind && (
                      <Card style={{ backgroundColor: isDark ? '#3F1F2E' : '#F8E3E9', gap: 8 }}>
                        <Heading>
                          {confirmKind === 'cancel' ? 'Confirm permanent cancellation' : 'Confirm pause'}
                        </Heading>
                        <Body muted>
                          {confirmKind === 'cancel'
                            ? `Impact: Stops all scoring immediately (${d.completed}/${d.total} resolved). Existing scorecards are preserved and no champion will be declared.`
                            : 'Impact: Temporarily suspends scoring across all fixtures until resumed.'}
                        </Body>
                        <Field label="Reason (required)" value={reason} onChangeText={setReason} maxLength={200} />
                        <View style={s.row}>
                          <View style={{ flex: 1 }}>
                            <Action
                              label="Confirm"
                              disabled={busy || reason.trim().length < 3}
                              onPress={() =>
                                void runManage(
                                  { kind: confirmKind, reason: reason.trim() },
                                  confirmKind === 'cancel' ? 'Tournament cancelled' : 'Tournament paused'
                                )
                              }
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Action secondary label="Back" disabled={busy} onPress={() => setConfirmKind(null)} />
                          </View>
                        </View>
                      </Card>
                    )}
                  </>
                )}
              </View>
            )}
          </Card>
        );
      })}
    </Screen>
  );
}
