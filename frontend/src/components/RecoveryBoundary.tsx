import {captureFailure} from '../lib/monitoring';
import { Component, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useData } from '../lib/data';

// This screen must work even when the themed navigation stack cannot render.
class Guard extends Component<{ children: ReactNode; pause: () => Promise<void> }> {
  state = { failed: false, message: '', busy: false };
  componentDidCatch(error:Error){captureFailure(error,"render")}
  static getDerivedStateFromError() {
    return { failed: true, busy: false };
  }
  retry = async () => {
    if (this.state.busy) return;
    this.setState({ busy: true });
    try {
      await this.props.pause();
      this.setState({ failed: false, busy: false, message: '' });
    } catch {
      this.setState({
        busy: false,
        message: 'Unable to pause backup. Keep app data intact and restart PitchMate.',
      });
    }
  };
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={{ flex: 1, padding: 30, justifyContent: 'center', gap: 16, backgroundColor: '#201332' }}>
        <Text style={{ color: '#E0BEFF', fontSize: 13, fontWeight: '700' }}>PITCHMATE · RECOVERY</Text>
        <Text accessibilityRole="header" style={{ color: 'white', fontWeight: '800', fontSize: 25 }}>
          This screen couldn’t open
        </Text>
        <Text style={{ color: '#F6ECFF', fontSize: 16, lineHeight: 24 }}>
          Retry with automatic backup paused. This keeps your saved matches on this device.
        </Text>
        <Pressable
          accessibilityRole="button"
          disabled={this.state.busy}
          onPress={this.retry}
          style={{ backgroundColor: '#DCC1FF', padding: 16, borderRadius: 24 }}
        >
          <Text style={{ textAlign: 'center', color: '#251338', fontWeight: '700' }}>
            Pause backup and retry
          </Text>
        </Pressable>
        {!!this.state.message && <Text style={{ color: 'white' }}>{this.state.message}</Text>}
      </View>
    );
  }
}
export function RecoveryBoundary({ children }: { children: ReactNode }) {
  const { commitBackup } = useData();
  return (
    <Guard
      pause={() =>
        commitBackup((d) => (d.backup.enabled ? { ...d, backup: { ...d.backup, enabled: false } } : d))
      }
    >
      {children}
    </Guard>
  );
}
