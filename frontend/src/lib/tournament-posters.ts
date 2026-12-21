import type {TournamentPosterSource} from '../../../shared/live-tournament/types.ts';
import type {Leader,Standing} from '../../../shared/tournament/index.ts';
export type TournamentPosterKind='table'|'champion'|'runs'|'wickets';
export function tablePages(rows:Standing[]){const pages:Standing[][]=[];for(let n=0;n<rows.length;n+=8)pages.push(rows.slice(n,n+8));return pages}
export function leadersFor(source:TournamentPosterSource,kind:'runs'|'wickets'):Leader[]{
 return source.leaders.filter(p=>kind==='runs'?p.batted&&p.runs>0:p.bowled&&p.wickets>0).sort((a,b)=>kind==='runs'?b.runs-a.runs||b.highScore-a.highScore||a.balls-b.balls||a.name.localeCompare(b.name):b.wickets-a.wickets||(a.bowledBalls?a.conceded/a.bowledBalls:Infinity)-(b.bowledBalls?b.conceded/b.bowledBalls:Infinity)||a.name.localeCompare(b.name))
}
export function posterKinds(source:TournamentPosterSource):TournamentPosterKind[]{
 return [...(source.table.length?['table' as const]:[]),...(source.finished&&source.champion?['champion' as const]:[]),...(leadersFor(source,'runs').length?['runs' as const]:[]),...(leadersFor(source,'wickets').length?['wickets' as const]:[])]
}
