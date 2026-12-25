import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildInviteQrPayload,
  formatInvitePin,
  formatInviteShareMessage,
  parseInviteQrPayload,
  parseInviteShareText,
} from './invite-qr.ts';

test('buildInviteQrPayload and parseInviteQrPayload round-trip v1 payload', () => {
  const future = new Date(Date.now() + 3600_000).toISOString();
  const uri = buildInviteQrPayload({
    matchId: 'ABC123',
    kind: 'representative',
    credential: '1234 5678',
    expiresAt: future,
  });
  assert.ok(uri.startsWith('pitchmate://join?'));
  const parsed = parseInviteQrPayload(uri);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.payload.version, 1);
    assert.equal(parsed.payload.matchId, 'ABC123');
    assert.equal(parsed.payload.kind, 'representative');
    assert.equal(parsed.payload.credential, '12345678');
  }
});

test('parseInviteQrPayload supports legacy URIs and rejects invalid or expired ones', () => {
  const legacy = parseInviteQrPayload('pitchmate://join?matchId=M99&kind=viewer&credential=87654321');
  assert.equal(legacy.ok, true);

  assert.equal(parseInviteQrPayload('https://evil.example/join?matchId=M99&kind=viewer&credential=1').ok, false);
  assert.equal(parseInviteQrPayload('pitchmate://join?matchId=M99&kind=admin&credential=1').ok, false);
  assert.equal(parseInviteQrPayload('not-a-uri').ok, false);

  const expired = buildInviteQrPayload({
    matchId: 'OLD1',
    kind: 'viewer',
    credential: '11112222',
    expiresAt: '2020-01-01T00:00:00.000Z',
  });
  const result = parseInviteQrPayload(expired, Date.parse('2026-12-25T00:00:00.000Z'));
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /expired/i);
});

test('formatInviteShareMessage omits browser URLs and round-trips through parseInviteShareText', () => {
  const msg = formatInviteShareMessage({
    matchTitle: 'Kings vs Royals',
    matchId: 'KX42AB',
    kind: 'representative',
    pin: '27914008',
    expiresAt: '2026-12-30T10:00:00.000Z',
  });
  assert.equal(/https?:\/\//i.test(msg), false);
  assert.equal(formatInvitePin('27914008'), '2791 4008');

  const parsed = parseInviteShareText(msg);
  assert.equal(parsed?.matchId, 'KX42AB');
  assert.equal(parsed?.credential, '27914008');
  assert.equal(parsed?.kind, 'representative');
});
