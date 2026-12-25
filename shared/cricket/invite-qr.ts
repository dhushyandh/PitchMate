export type InviteKind = 'representative' | 'viewer';

export interface InviteQrPayload {
  version: 1;
  matchId: string;
  kind: InviteKind;
  credential: string;
  expiresAt?: string;
}

export function formatInvitePin(pin: string): string {
  const clean = pin.replace(/\s+/g, '');
  return clean.length === 8 ? `${clean.slice(0, 4)} ${clean.slice(4)}` : clean;
}

/**
 * Builds a versioned structured Pitchmate QR URI understood directly by the app
 * without requiring browser navigation.
 */
export function buildInviteQrPayload(input: {
  matchId: string;
  kind: InviteKind;
  credential: string;
  expiresAt?: string;
}): string {
  const matchId = input.matchId.trim();
  const credential = input.credential.replace(/\s+/g, '').trim();
  if (!matchId || !credential) {
    throw new Error('Match ID and invitation credential are required.');
  }
  const params = new URLSearchParams({
    v: '1',
    matchId,
    kind: input.kind,
    credential,
  });
  if (input.expiresAt) params.set('expiresAt', input.expiresAt);
  return `pitchmate://join?${params.toString()}`;
}

/**
 * Parses either a v1 structured Pitchmate QR URI or a backward-compatible legacy
 * `pitchmate://join` URI. Rejects malformed, non-Pitchmate, or expired payloads.
 */
export function parseInviteQrPayload(
  raw: string,
  nowMs: number = Date.now()
): { ok: true; payload: InviteQrPayload } | { ok: false; error: string } {
  const text = raw.trim();
  if (!text) return { ok: false, error: 'Invitation code is empty.' };

  try {
    const u = new URL(text);
    if (u.protocol !== 'pitchmate:' || u.hostname !== 'join') {
      return { ok: false, error: 'That is not a valid Pitchmate invitation QR code.' };
    }
    const matchId = (u.searchParams.get('matchId') ?? '').trim();
    const kind = u.searchParams.get('kind');
    const credential = (u.searchParams.get('credential') ?? '').replace(/\s+/g, '').trim();
    const expiresAt = u.searchParams.get('expiresAt') ?? undefined;

    if (!matchId || !credential || (kind !== 'viewer' && kind !== 'representative')) {
      return { ok: false, error: 'Invitation QR is missing required details.' };
    }
    if (expiresAt) {
      const expMs = Date.parse(expiresAt);
      if (Number.isFinite(expMs) && expMs < nowMs) {
        return { ok: false, error: 'This invitation has expired. Request a new code.' };
      }
    }
    return {
      ok: true,
      payload: { version: 1, matchId, kind, credential, ...(expiresAt ? { expiresAt } : {}) },
    };
  } catch {
    return { ok: false, error: 'That is not a valid Pitchmate invitation QR code.' };
  }
}

/**
 * Formats browser-free share text containing only match details, role,
 * Match ID, formatted PIN, and expiry timestamp.
 */
export function formatInviteShareMessage(input: {
  matchTitle: string;
  matchId: string;
  kind: InviteKind;
  pin: string;
  expiresAt: string;
}): string {
  const roleLabel = input.kind === 'representative' ? 'Team Representative' : 'Viewer (read-only)';
  return [
    `Pitchmate Match Invitation`,
    input.matchTitle,
    `Role: ${roleLabel}`,
    `Match ID: ${input.matchId}`,
    `PIN: ${formatInvitePin(input.pin)}`,
    `Expires: ${new Date(input.expiresAt).toLocaleString()}`,
    `Open Pitchmate > Join match to enter.`,
  ].join('\n');
}

/**
 * Parses pasted Pitchmate share text or QR URI into fields for the Join Match form.
 */
export function parseInviteShareText(
  raw: string
): { matchId?: string; kind?: InviteKind; credential?: string } | null {
  const text = raw.trim();
  if (!text) return null;
  if (text.startsWith('pitchmate://')) {
    const parsed = parseInviteQrPayload(text);
    return parsed.ok
      ? { matchId: parsed.payload.matchId, kind: parsed.payload.kind, credential: parsed.payload.credential }
      : null;
  }
  const idMatch = /Match\s*ID\s*:\s*([A-Za-z0-9_-]+)/i.exec(text);
  const pinMatch = /PIN\s*:\s*([0-9\s]{4,16})/i.exec(text);
  const roleMatch = /Role\s*:\s*(Team Representative|Representative|Viewer)/i.exec(text);
  if (!idMatch && !pinMatch) return null;
  return {
    ...(idMatch ? { matchId: idMatch[1].trim() } : {}),
    ...(pinMatch ? { credential: pinMatch[1].replace(/\s+/g, '') } : {}),
    ...(roleMatch ? { kind: /viewer/i.test(roleMatch[1]) ? 'viewer' : 'representative' } : {}),
  };
}
