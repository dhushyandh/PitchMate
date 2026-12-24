import { cricketEvent } from './cricket-events';
import { Platform, Vibration } from 'react-native';
import type { Preferences } from './preferences';
import type { Command, ScoreState, MatchConfig } from '../../../shared/scoring-engine/index';
import type { ToastMessage } from '../components/Feedback';
export function scoringMessage(
  command: Command,
  state: ScoreState,
  config: MatchConfig,
): ToastMessage | undefined {
  const i = state.innings.at(-1);
  if (!i || state.phase === 'completed') return;
  const team = config.teams[i.batting].name;
  if (state.phase === 'innings-break')
    return {
      title: 'Innings complete',
      detail: config.battingOnly
        ? 'Enter the opposition total after their innings.'
        : config.teams[state.batting].name + ' need ' + state.target + ' to win.',
      tone: 'info',
      icon: 'swap-horizontal-outline',
      duration: 3200,
    };
  if (command.type === 'start')
    return {
      title: 'Innings started',
      detail: team + ' are batting.',
      tone: 'success',
      icon: 'play-circle-outline',
    };
  if (command.type === 'new-batter')
    return {
      title: 'Batter confirmed',
      detail: command.name.trim() + ' is ready.',
      tone: 'success',
      icon: 'person-add-outline',
    };
  if (command.type === 'new-bowler')
    return {
      title: 'Bowler confirmed',
      detail: command.name.trim() + ' will bowl this over.',
      tone: 'success',
      icon: 'checkmark-circle-outline',
    };
  if (command.type === 'swap')
    return {
      title: 'Strike swapped',
      detail: i.striker + ' on strike.',
      tone: 'info',
      icon: 'swap-horizontal-outline',
    };
  const d = i.history.at(-1);
  if (!d || command.type !== 'delivery') return;
  const highlight = cricketEvent(command, i);
  const score = team + ' · ' + i.runs + '/' + i.wickets;
  if (highlight === 'fifty' || highlight === 'century')
    return {
      highlight,
      title: highlight === 'century' ? 'Century!' : 'Half-century!',
      detail: d.batter + ' · ' + score + (d.legal && i.balls % 6 === 0 ? ' · Over complete' : ''),
      tone: 'success',
    };
  if (highlight === 'three-wickets' || highlight === 'five-wickets')
    return {
      highlight,
      title: highlight === 'five-wickets' ? 'Five-wicket haul!' : 'Three wickets!',
      detail: d.bowler + ' · ' + score,
      tone: 'success',
    };
  if (d.dismissal)
    return {
      highlight,
      title: 'Wicket!',
      detail: (d.outBatterName ?? d.batter) + ' · ' + d.dismissal + ' · ' + score,
      tone: 'warning',
      icon: 'flag-outline',
    };
  if (d.batRuns === 6 || d.batRuns === 4)
    return {
      highlight,
      title: d.batRuns === 6 ? 'SIX!' : 'FOUR!',
      detail: d.batter + ' · ' + score + (d.legal && i.balls % 6 === 0 ? ' · Over complete' : ''),
      tone: 'success',
      icon: d.batRuns === 6 ? 'flash' : 'trending-up',
    };
  if (d.legal && i.balls % 6 === 0)
    return {
      highlight,
      title: 'Over ' + d.over + ' complete',
      detail: score + ' · Choose the next bowler.',
      tone: 'info',
      icon: 'time-outline',
    };
  if (d.extra)
    return {
      title:
        d.extra === 'wide'
          ? 'Wide recorded'
          : d.extra === 'no-ball'
            ? 'No-ball recorded'
            : d.extra === 'bye'
              ? 'Bye recorded'
              : 'Leg-bye recorded',
      detail: '+' + d.runs + ' ' + (d.runs === 1 ? 'run' : 'runs') + ' · ' + score,
      tone: 'info',
      icon: 'add-circle-outline',
    };
}

// Only acknowledged deliveries vibrate, never failed requests, undo, or viewer refreshes.
export function vibrateScoring(command: Command, preferences: Preferences) {
  if (command.type === 'delivery' && preferences.scoringVibration && Platform.OS === 'android') {
    try {
      Vibration.vibrate(35);
    } catch {
      /* Device feedback must never affect score persistence. */
    }
  }
}
