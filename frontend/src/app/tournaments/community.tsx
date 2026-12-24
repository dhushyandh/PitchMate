import { useRef, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { api, useCloud } from '../../lib/cloud';
import { useLiveResource } from '../../lib/live-tournament';
import { Back, Screen, Card, Heading, Body, Action, Chip, Field, Loading } from '../../components/ui';
import type { AwardSuggestion } from '../../../../shared/tournament/awards';

type Feed = {
  role: string;
  announcements: { id: string; title: string; body: string; visibility: string; created_at: string }[];
};
type Row = {
  id: string;
  name: string;
  location: string;
  user_id: string;
  role: string;
  title: string;
  player_name: string;
  team_name: string;
  value_label: string;
  action: string;
  reason: string;
  created_at: string;
};
type Other = {
  members?: Row[];
  activity?: Row[];
  venues?: Row[];
  awards?: Row[];
  suggestions?: AwardSuggestion[];
};
type Tab = 'announcements' | 'members' | 'activity' | 'venues' | 'awards';
export default function Community() {
  const { id, name } = useLocalSearchParams<{ id: string; name: string }>();
  const { session, loading } = useCloud();
  if (loading) return <Loading />;
  if (!session || !id)
    return (
      <Screen>
        <Back title="Tournament" />
        <Body>Sign in to view updates.</Body>
      </Screen>
    );
  return (
    <Hub
      key={session.user.id + id}
      token={session.access_token}
      name={name}
      base={'/tournaments/' + encodeURIComponent(id)}
      id={id}
    />
  );
}
function Hub({ token, base, name, id }: { token: string; base: string; name: string; id: string }) {
  const [tab, setTab] = useState<Tab>('announcements');
  const feed = useLiveResource<Feed>(base + '/announcements', token, 60000);
  const follows = useLiveResource<{ tournamentIds: string[] }>('/tournaments/following', token, 120000);
  const admin = feed.value?.role === 'ADMIN' || feed.value?.role === 'OWNER';
  const following = follows.value?.tournamentIds.includes(id);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const tabs: Tab[] = admin
    ? ['announcements', 'venues', 'members', 'awards', 'activity']
    : ['announcements', 'awards'];
  const active = tabs.includes(tab) ? tab : 'announcements';
  async function change(path: string, body?: unknown, remove = false) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await api(base + '/' + path, { method: remove ? 'DELETE' : 'POST', token, body });
      if (path === 'follow' && follows.value)
        follows.apply({
          tournamentIds: [...follows.value.tournamentIds.filter((v) => v !== id), ...(remove ? [] : [id])],
        });
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.');
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Screen>
      <Back title="Tournament hub" />
      <Heading>{name}</Heading>
      {following !== undefined && (
        <Action
          label={following ? 'Following · Unfollow' : 'Follow tournament'}
          secondary={following}
          disabled={busy}
          onPress={() => void change('follow', undefined, following)}
        />
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {tabs.map((t) => (
          <Chip
            key={t}
            label={t === 'announcements' ? 'Updates' : t[0].toUpperCase() + t.slice(1)}
            selected={active === t}
            onPress={() => {
              setTab(t);
              setError('');
            }}
          />
        ))}
      </View>
      {!!(error || feed.error || follows.error) && <Body>{error || feed.error || follows.error}</Body>}
      {active === 'announcements' ? (
        <>
          {admin && (
            <Editor
              tab={active}
              owner={feed.value?.role === 'OWNER'}
              busy={busy}
              save={async (body) => {
                if (await change(active, body)) {
                  await feed.refresh();
                  return true;
                }
                return false;
              }}
            />
          )}
          {feed.value?.announcements.length === 0 && <Body muted>No announcements yet.</Body>}
          {feed.value?.announcements.map((a) => (
            <Card key={a.id}>
              <Body muted>
                {a.visibility} · {new Date(a.created_at).toLocaleString()}
              </Body>
              <Heading>{a.title}</Heading>
              <Body>{a.body}</Body>
              {admin && (
                <Remove
                  disabled={busy}
                  remove={async () => {
                    if (await change(active + '/' + a.id, undefined, true)) await feed.refresh();
                  }}
                />
              )}
            </Card>
          ))}
        </>
      ) : (
        <List
          key={active}
          tab={active}
          token={token}
          base={base}
          owner={feed.value?.role === 'OWNER'}
          busy={busy}
          change={change}
        />
      )}
    </Screen>
  );
}
function Remove({ disabled, remove }: { disabled: boolean; remove: () => Promise<void> }) {
  const [confirm, set] = useState(false);
  return confirm ? (
    <>
      <Action label="Confirm removal" disabled={disabled} onPress={() => void remove()} />
      <Action secondary label="Cancel" onPress={() => set(false)} />
    </>
  ) : (
    <Action secondary label="Remove" onPress={() => set(true)} />
  );
}
function List({
  tab,
  base,
  token,
  owner,
  busy,
  change,
}: {
  tab: Exclude<Tab, 'announcements'>;
  base: string;
  token: string;
  owner: boolean;
  busy: boolean;
  change: (path: string, body?: unknown, remove?: boolean) => Promise<boolean>;
}) {
  const [revision, setRevision] = useState(0);
  const resource = useLiveResource<Other>(base + '/' + tab, token, 120000);
  const rows = resource.value?.[tab] ?? [];
  async function save(body?: unknown, suffix = '') {
    if (!(await change(tab + suffix, body, !!suffix))) return false;
    setRevision((v) => v + 1);
    await resource.refresh();
    return true;
  }
  return (
    <>
      {!!resource.error && <Body>{resource.error}</Body>}
      {(tab === 'venues' || tab === 'members') && (
        <Editor key={revision} tab={tab} busy={busy} owner={owner} save={save} />
      )}
      {resource.value && !rows.length && <Body muted>No {tab} recorded yet.</Body>}
      {rows.map((r, i) => (
        <Card key={r.id ?? i}>
          {tab === 'activity' ? (
            <>
              <Heading>{r.action.replaceAll('_', ' ')}</Heading>
              <Body>{r.reason}</Body>
              <Body muted>{new Date(r.created_at).toLocaleString()}</Body>
            </>
          ) : tab === 'awards' ? (
            <>
              <Heading>{r.title}</Heading>
              <Body>
                {r.player_name} · {r.team_name} · {r.value_label}
              </Body>
            </>
          ) : (
            <>
              <Heading>{tab === 'members' ? r.role : r.name}</Heading>
              <Body>{tab === 'members' ? r.user_id : r.location}</Body>
              {(owner || r.role !== 'ADMIN') && (
                <Remove
                  disabled={busy}
                  remove={async () => {
                    await save(undefined, '/' + (tab === 'members' ? r.user_id : r.id));
                  }}
                />
              )}
            </>
          )}
        </Card>
      ))}
      {resource.value?.suggestions?.map((a) => {
        const w = a.winner;
        if (!w) return null;
        return (
          <Card key={a.id}>
            <Body muted>Suggested · {a.title}</Body>
            <Heading>{w.name}</Heading>
            <Body>
              {w.teamName} · {w.valueLabel}
            </Body>
            <Body muted>{a.criteria}</Body>
            <Action
              secondary
              disabled={busy}
              label="Confirm award"
              onPress={() =>
                void save({
                  awardId: a.id,
                  title: a.title,
                  playerKey: w.playerKey,
                  playerName: w.name,
                  teamName: w.teamName,
                  valueLabel: w.valueLabel,
                })
              }
            />
          </Card>
        );
      })}
    </>
  );
}
function Editor({
  tab,
  busy,
  save,
  owner,
}: {
  tab: Tab;
  busy: boolean;
  owner: boolean;
  save: (body: unknown) => Promise<boolean>;
}) {
  const [name, setName] = useState(''),
    [detail, setDetail] = useState('');
  const member = tab === 'members',
    post = tab === 'announcements';
  const [choice, choose] = useState(member ? 'SCORER' : 'public');
  const options = member
    ? ['SCORER', 'UMPIRE', 'TEAM_MANAGER', 'PLAYER', 'VIEWER', ...(owner ? ['ADMIN'] : [])]
    : ['public', 'participants', 'organizers'];
  async function submit() {
    const body = member
      ? { userId: name.trim(), role: choice }
      : post
        ? { title: name, body: detail, visibility: choice }
        : { name, location: detail };
    if (await save(body)) {
      setName('');
      setDetail('');
    }
  }
  return (
    <Card>
      <Field
        label={member ? 'PitchMate account UUID' : post ? 'Headline' : 'Venue name'}
        value={name}
        onChangeText={setName}
      />
      {member ? (
        <Body muted>Assigns access immediately. Match scoring still requires a fixture assignment.</Body>
      ) : (
        <Field
          label={post ? 'Announcement' : 'Location'}
          multiline={post}
          value={detail}
          onChangeText={setDetail}
        />
      )}
      {(member || post) && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
          {options.map((v) => (
            <Chip
              key={v}
              label={v.replaceAll('_', ' ')}
              selected={choice === v}
              onPress={() => choose(v)}
            />
          ))}
        </View>
      )}
      <Action
        label={member ? 'Assign role' : post ? 'Post update' : 'Save venue'}
        disabled={busy || !name.trim() || (post && !detail.trim())}
        onPress={() => void submit()}
      />
    </Card>
  );
}
