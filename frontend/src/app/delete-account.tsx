import { useEffect, useRef, useState } from 'react';
import { Platform, Text } from 'react-native';
import { Action, Back, Body, Card, Heading, Loading, Screen } from '../components/ui';
import { DangerButton } from '../components/AccountControls';
import { EmailSupport, Sections } from '../components/Info';
import { Panel, Kicker } from '../components/Highlights';
import { deletion } from '../../../shared/policies';
import { useCloud, api } from '../lib/cloud';
type RequestStatus = { requestId: string; requestedAt: string };
export default function DeleteAccount() {
  const { session } = useCloud();
  return <AccountDeletion key={session?.user.id ?? 'signed-out'} />;
}
function AccountDeletion() {
  const { session, configured, loading, signIn, signingIn } = useCloud();
  const token = session?.access_token;
  const [status, setStatus] = useState<RequestStatus | null>(null),
    [busy, setBusy] = useState(false),
    [checked, setChecked] = useState(false),
    [error, setError] = useState(''),
    [confirm, setConfirm] = useState(false),
    [attempt, retry] = useState(0);
  const lock = useRef(false);
  useEffect(() => {
    if (!token) return;
    let alive = true;
    void api<{ request: RequestStatus | null }>('/account/deletion', { token })
      .then((v) => {
        if (alive) {
          setStatus(v.request);
          setError('');
          setChecked(true);
        }
      })
      .catch(() => {
        if (alive) {
          setChecked(false);
          setConfirm(false);
          setError('We couldn’t check your request. Reconnect and try again.');
        }
      });
    return () => {
      alive = false;
    };
  }, [token, attempt]);
  async function submit() {
    if (!token || lock.current || !confirm || !checked) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const r = await api<{ request: RequestStatus }>('/account/deletion', {
        method: 'POST',
        token,
        body: { confirm: 'DELETE' },
      });
      setStatus(r.request);
      setConfirm(false);
    } catch {
      setChecked(false);
      setConfirm(false);
      setError('We couldn’t confirm submission. Check the status before trying again.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function login() {
    try {
      if (Platform.OS === 'web') sessionStorage.setItem('pitchmate:delete-return', '1');
      await signIn();
    } catch {
      if (Platform.OS === 'web') sessionStorage.removeItem('pitchmate:delete-return');
      setError('Sign-in failed. Try again or use email below.');
    }
  }
  if (loading) return <Loading />;
  return (
    <Screen compact>
      <Back title="Delete account" />
      <Panel>
        <Kicker>{status ? 'REQUEST RECEIVED' : 'ACCOUNT & PRIVACY'}</Kicker>
        <Text style={{ color: 'white', fontSize: 23, fontWeight: '800' }}>
          {status ? 'Pending review' : 'Before you leave'}
        </Text>
        <Text style={{ color: '#F2E7FF', lineHeight: 22 }}>
          {status
            ? 'Your account stays active until the request is completed. Save the reference below for follow-up.'
            : 'Save your important records first. Deleting your PitchMate account is permanent. Your Google account is unaffected.'}
        </Text>
      </Panel>
      <Card>
        {session && (
          <>
            <Heading>Signed in as</Heading>
            <Body>{session.user.email ?? 'PitchMate member'}</Body>
          </>
        )}
        {status ? (
          <>
            <Heading>Reference</Heading>
            <Text selectable style={{ color: '#9772CD', fontWeight: '700' }}>
              {status.requestId}
            </Text>
            <Body muted>Submitted {new Date(status.requestedAt).toLocaleDateString()}</Body>
          </>
        ) : !session ? (
          <>
            <Body>Sign in to request deletion or check an existing request.</Body>
            {configured && (
              <Action label="Continue with Google" disabled={signingIn} onPress={() => void login()} />
            )}
          </>
        ) : checked ? (
          <>
            <Body>{deletion.sections[2][1]}</Body>
            <Body muted>{deletion.sections[3][1]}</Body>
            {confirm ? (
              <>
                <Heading>Send this request?</Heading>
                <Body>
                  You cannot cancel a submitted request in the app. Contact support immediately if you change
                  your mind.
                </Body>
                <Action label="Keep my account" secondary disabled={busy} onPress={() => setConfirm(false)} />
                <DangerButton confirm
                  label={busy ? 'Submitting…' : 'Confirm deletion request'}
                  disabled={busy}
                  onPress={() => void submit()}
                />
              </>
            ) : (
              <DangerButton label="Review deletion request" onPress={() => setConfirm(true)} />
            )}
          </>
        ) : (
          !error && <Body muted>Checking request status…</Body>
        )}
        {!!error && <Body>{error}</Body>}
        {session && !!error && (
          <Action
            secondary
            label="Check status again"
            onPress={() => {
              setError('');
              setChecked(false);
              setConfirm(false);
              retry((n) => n + 1);
            }}
          />
        )}
      </Card>
      <Sections sections={deletion.sections.slice(0, 2)} />
      <EmailSupport
        subject={status ? 'PitchMate deletion follow-up ' + status.requestId : 'Delete my PitchMate account'}
        label={status ? 'Follow up by email' : 'Request by email'}
      />
    </Screen>
  );
}
