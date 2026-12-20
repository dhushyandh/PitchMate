import {oversText,type Batter,type Bowler,type MatchConfig,type ScoreState,type Side} from '../../../shared/scoring-engine/index.ts';

export type PosterKind='result'|'scorecard'|'player';
export type PosterTheme='midnight'|'lavender';
export type PosterSource={config:MatchConfig;state:ScoreState;origin:'local'|'shared';verified?:boolean};
export type PlayerPerformance={key:string;side:Side;name:string;bat?:Batter;bowl?:Bowler};
export type ScoreRow={kind:'batting';player:Batter}|{kind:'bowling';player:Bowler};
export type ScorePage={innings:number;rows:ScoreRow[]};
export const STORY={width:1080,height:1920} as const;
export const statusOf=(source:PosterSource)=>source.state.phase==='completed'?(source.origin==='local'?'Final · Local match':source.verified?'Verified final result':'Final · Awaiting verification'):source.state.phase==='innings-break'?'Innings break':'Live score snapshot';
export function resultOf(source:PosterSource){
 return (source.state.result??(source.state.phase==='innings-break'?'Innings break':'Match in progress')).replace(/(\d+) wicket\(s\)/g,(_,n)=>n+(n==='1'?' wicket':' wickets')).replace(/(\d+) run\(s\)/g,(_,n)=>n+(n==='1'?' run':' runs'));
}
export function winnerOf({config,state}:PosterSource){
 if(state.phase!=='completed'||state.innings.length!==2)return null;
 const [a,b]=state.innings;
 return a.runs===b.runs?null:config.teams[a.runs>b.runs?a.batting:b.batting];
}
export function playerPerformances(state:ScoreState){
 const players=new Map<string,PlayerPerformance>();
 function record(side:Side,name:string){
  const key=JSON.stringify([side,name.toLowerCase().trim()]);
  let p=players.get(key);
  if(!p){p={key,side,name};players.set(key,p)}
  return p;
 }
 for(const i of state.innings){
  for(const b of i.batters) record(i.batting,b.name).bat=b;
  for(const b of i.bowlers) record((1-i.batting) as Side,b.name).bowl=b;
 }
 return [...players.values()].sort((a,b)=>a.side-b.side||a.name.localeCompare(b.name));
}
export function performanceSummary(p:PlayerPerformance){
 return [p.bat? p.bat.runs+' runs · '+p.bat.balls+' balls':null,p.bowl? p.bowl.wickets+' wkts · '+oversText(p.bowl.balls)+' ov':null].filter(Boolean).join('  |  ');
}
// Never discard rows. Each story page is independent and repeats innings totals.
export function scorePages(state:ScoreState):ScorePage[]{
 return state.innings.flatMap((i,innings)=>{
  const rows:ScoreRow[]=[...i.batters.map(player=>({kind:'batting' as const,player})),...i.bowlers.map(player=>({kind:'bowling' as const,player}))];
  const pages:ScorePage[]=[];
  for(let n=0;n<Math.max(1,rows.length);n+=9)pages.push({innings,rows:rows.slice(n,n+9)});
  return pages;
 });
}
export const initials=(name:string)=>name.trim().split(/\s+/).filter(Boolean).slice(0,2).map(p=>Array.from(p)[0]).join('').toUpperCase()||'XI';
