import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { SharedSnapshot } from '../lib/cloud';
import { useTheme } from '../lib/theme';
import { Action, Body, Card, Heading, s } from './ui';

type Props = {
  snap: SharedSnapshot;
  userId: string;
  busy: boolean;
  hasPendingOutbox: boolean;
  conflictLabel: string | null;
  onDismissConflict: () => void;
  onRevokeInvite: (kind: 'representative' | 'viewer') => void;
  onRequestAccess: (reason: string) => void;
  onRequestTransfer: (reason: string) => void;
  onRespondTransfer: (accept: boolean) => void;
  onEmergencyTakeover: (reason: string) => void;
  onReplaceRep: (side: 0 | 1, reason: string) => void;
  onLeave: () => void;
};

export function AuthoritySection({
  snap,
  userId,
  busy,
  hasPendingOutbox,
  conflictLabel,
  onDismissConflict,
  onRevokeInvite,
  onRequestAccess,
  onRequestTransfer,
  onRespondTransfer,
  onEmergencyTakeover,
  onReplaceRep,
  onLeave,
}: Props) {
  const { palette, isDark } = useTheme();
  const [reason, setReason] = useState('');
  const [showEmergency, setShowEmergency] = useState(false);
  const [ackRisk, setAckRisk] = useState(false);

  const a = snap.access;
  const active = a.role === 'active-scorer';
  const pending = a.pendingTransfer ?? null;
  const isRecipient = !!pending && pending.toUserId === userId;
  const otherSide: 0 | 1 | null = a.side === 0 ? 1 : a.side === 1 ? 0 : null;
  const otherConnected =
    otherSide === 0 ? a.representativeAConnected : otherSide === 1 ? a.representativeBConnected : false;

  const canTransfer = active && otherConnected && snap.scorecard.phase !== 'completed' && !pending;
  const canReplace = !!a.isOwner && otherSide !== null && otherConnected && snap.scorecard.phase !== 'completed';

  return (
    <View style={{ gap: 12 }}>
      {/* Preserved unsynced events review card */}
      {conflictLabel && (
        <Card style={{ borderColor: isDark ? '#8E3E52' : '#E28AA0', gap: 8 }}>
          <View style={s.row}>
            <Ionicons name="warning-outline" size={20} color={isDark ? '#F6A4B7' : '#A52343'} />
            <Heading>Unsynced event preserved</Heading>
          </View>
          <Body muted>
            Scoring authority changed before your last update reached the server ({conflictLabel}). It was not
            auto-merged. Review the live scorecard before scoring again.
          </Body>
          <Action label="Mark reviewed" secondary onPress={onDismissConflict} />
        </Card>
      )}

      {/* Pending transfer / request banner */}
      {pending && (
        <Card style={{ borderColor: palette.accent, gap: 8 }}>
          <Heading>{pending.kind === 'transfer' ? 'Scoring handover offer' : 'Scoring access request'}</Heading>
          <Body muted>
            {isRecipient
              ? `Reason: ${pending.reason}. Accepting transfers scoring authority and increments the match epoch.`
              : `Waiting for the other representative to respond (${pending.reason}).`}
          </Body>
          {isRecipient && (
            <View style={s.row}>
              <View style={{ flex: 1 }}>
                <Action label="Accept" disabled={busy} onPress={() => onRespondTransfer(true)} />
              </View>
              <View style={{ flex: 1 }}>
                <Action label="Decline" secondary disabled={busy} onPress={() => onRespondTransfer(false)} />
              </View>
            </View>
          )}
        </Card>
      )}

      {/* Authority summary */}
      <Card style={{ gap: 8 }}>
        <View style={s.between}>
          <Heading>Scoring authority</Heading>
          <Text style={{ fontSize: 11.5, fontWeight: '800', color: palette.accent }}>
            Epoch {snap.scoringEpoch}
          </Text>
        </View>
        <Body muted>
          {active
            ? 'You hold exclusive scoring authority. Other devices are read-only.'
            : 'Read-only representative. Only one device can score at a time.'}
        </Body>

        {(canTransfer || a.canRequestAccess) && (
          <TextInput
            value={reason}
            onChangeText={setReason}
            placeholder="Reason (optional, e.g. low battery)"
            placeholderTextColor={palette.placeholder}
            style={{
              backgroundColor: palette.fieldBg,
              borderColor: palette.fieldBorder,
              borderWidth: 1,
              borderRadius: 14,
              paddingHorizontal: 12,
              paddingVertical: 10,
              color: palette.ink,
              fontSize: 13.5,
            }}
          />
        )}

        {canTransfer && (
          <Action
            label={hasPendingOutbox ? 'Sync pending balls first' : 'Transfer scoring access'}
            icon="swap-horizontal-outline"
            secondary
            disabled={busy || hasPendingOutbox}
            onPress={() => {
              onRequestTransfer(reason.trim() || 'Handing over scoring');
              setReason('');
            }}
          />
        )}

        {a.canRequestAccess && (
          <Action
            label="Request scoring access"
            icon="hand-left-outline"
            secondary
            disabled={busy}
            onPress={() => {
              onRequestAccess(reason.trim() || 'Requesting scoring control');
              setReason('');
            }}
          />
        )}
      </Card>

      {/* Revoke invitations */}
      {(a.hasPendingRepInvite || a.hasPendingViewerInvite) && (
        <Card style={{ gap: 8 }}>
          <Heading>Active invitations</Heading>
          {a.hasPendingRepInvite && (
            <Action
              label="Revoke representative invite"
              secondary
              disabled={busy}
              onPress={() => onRevokeInvite('representative')}
            />
          )}
          {a.hasPendingViewerInvite && (
            <Action
              label="Revoke viewer invite"
              secondary
              disabled={busy}
              onPress={() => onRevokeInvite('viewer')}
            />
          )}
        </Card>
      )}

      {/* Emergency takeover */}
      {a.canEmergencyTakeover && (
        <Card style={{ borderColor: isDark ? '#7A541C' : '#E0B467', gap: 9 }}>
          <View style={s.between}>
            <Heading>Emergency recovery</Heading>
            <Pressable onPress={() => setShowEmergency((v) => !v)}>
              <Text style={{ fontSize: 12.5, fontWeight: '800', color: palette.accent }}>
                {showEmergency ? 'Hide' : 'Open'}
              </Text>
            </Pressable>
          </View>
          {showEmergency && (
            <View style={{ gap: 9 }}>
              <Body muted>
                Use only if the active scorer&apos;s device is lost, dead, or unreachable. Any unsynchronized balls on
                that device will NOT be auto-merged and its future submissions will be rejected.
              </Body>
              <TextInput
                value={reason}
                onChangeText={setReason}
                placeholder="Reason required (e.g. battery dead)"
                placeholderTextColor={palette.placeholder}
                style={{
                  backgroundColor: palette.fieldBg,
                  borderColor: palette.fieldBorder,
                  borderWidth: 1,
                  borderRadius: 14,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  color: palette.ink,
                  fontSize: 13.5,
                }}
              />
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: ackRisk }}
                onPress={() => setAckRisk((v) => !v)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
              >
                <Ionicons
                  name={ackRisk ? 'checkbox' : 'square-outline'}
                  size={20}
                  color={ackRisk ? palette.accent : palette.sub}
                />
                <Text style={{ flex: 1, fontSize: 12.5, color: palette.ink }}>
                  I understand unsynchronized deliveries may exist on the unavailable device.
                </Text>
              </Pressable>
              <Action
                label="Take over from last confirmed score"
                disabled={busy || !ackRisk || !reason.trim()}
                onPress={() => {
                  onEmergencyTakeover(reason.trim());
                  setReason('');
                  setAckRisk(false);
                  setShowEmergency(false);
                }}
              />
            </View>
          )}
        </Card>
      )}

      {/* Owner replace representative & leave */}
      {(canReplace || a.canLeave) && (
        <Card style={{ gap: 8 }}>
          <Heading>Representatives</Heading>
          {canReplace && otherSide !== null && (
            <Action
              label="Replace opposing representative"
              secondary
              disabled={busy}
              onPress={() => onReplaceRep(otherSide, 'Organizer replaced representative')}
            />
          )}
          {a.canLeave && (
            <Action label="Leave match" secondary disabled={busy} onPress={onLeave} />
          )}
        </Card>
      )}

      {/* Handover activity log */}
      {a.handoverLog && a.handoverLog.length > 0 && (
        <Card style={{ gap: 6 }}>
          <Heading>Handover history</Heading>
          {[...a.handoverLog].reverse().slice(0, 6).map((entry) => (
            <View
              key={entry.id}
              style={{ borderBottomWidth: 1, borderBottomColor: palette.divider, paddingBottom: 6 }}
            >
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: palette.ink }}>
                {entry.action.replaceAll('-', ' ')} · Epoch {entry.epoch}
              </Text>
              <Text style={{ fontSize: 11.5, color: palette.sub }}>
                {entry.reason} · {new Date(entry.at).toLocaleTimeString()}
              </Text>
            </View>
          ))}
        </Card>
      )}
    </View>
  );
}
