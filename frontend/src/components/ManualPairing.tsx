import {router} from 'expo-router';
import type {LiveTournamentDetail} from '../../../shared/live-tournament/types';
import {GamePicker} from './GamePicker';

export function ManualPairing({detail}:{detail:LiveTournamentDetail}){
 const games=detail.fixtures.filter(f=>!f.started&&f.status==='ready'&&f.teams.every(Boolean));
 return <GamePicker games={games} pick={f=>router.push({pathname:'/tournaments/online-fixture',params:{id:detail.id,fixture:f.key}})}/>;
}
