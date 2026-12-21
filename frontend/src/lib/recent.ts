import type {Match} from '../../../shared/scoring-engine/index.ts';
export function lastActivity(m:Match){
 return Date.parse(m.events.at(-1)?.at??'')||Date.parse(m.config.createdAt)||0;
}
export function recentMatches(matches:Match[]){
 return [...matches].sort((a,b)=>lastActivity(b)-lastActivity(a));
}
