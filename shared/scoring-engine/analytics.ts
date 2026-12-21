import {derive,oversText,winnerSide,recordedTotal,type DeliveryRecord,type Innings,type Match,type Side} from './index.ts';
export type OverSummary={over:number;bowler:string;runs:number;wickets:number;legalBalls:number;total:number;totalWickets:number;deliveries:DeliveryRecord[];complete:boolean};
export type Partnership={players:[string,string];runs:number;balls:number;ended:boolean};
export type Fall={wicket:number;score:number;overs:string;batter:string;dismissal:string};
export function analyzeInnings(i:Innings) {
 const overs:OverSummary[]=[], partnerships:Partnership[]=[], falls:Fall[]=[];
 let dots=0, fours=0, sixes=0;
 for(const d of i.history??[]){
   let o=overs.at(-1);
   if(!o||o.over!==d.over){o={over:d.over,bowler:d.bowler,runs:0,wickets:0,legalBalls:0,total:d.totalAfter,totalWickets:d.wicketsAfter,deliveries:[],complete:false};overs.push(o)}
   o.runs+=d.runs;o.wickets+=d.dismissal?1:0;o.legalBalls+=d.legal?1:0;o.total=d.totalAfter;o.totalWickets=d.wicketsAfter;o.deliveries.push(d);o.complete=o.legalBalls===6;
   let p=partnerships.at(-1);
   const samePair=!!p&&p.players.includes(d.batter)&&p.players.includes(d.nonStriker);
   if(!p||p.ended||!samePair){p={players:[d.batter,d.nonStriker],runs:0,balls:0,ended:false};partnerships.push(p)}
   p.runs+=d.runs;p.balls+=d.legal?1:0;
   if(d.legal&&d.runs===0)dots++;
   if(d.batRuns===4)fours++;if(d.batRuns===6)sixes++;
   if(d.dismissal){
     p.ended=true;
     falls.push({wicket:d.wicketsAfter,score:d.totalAfter,overs:oversText(d.ballsAfter),batter:d.outBatterName??d.batter,dismissal:d.dismissal});
   }
 }
 if(i.ended&&partnerships.length)partnerships[partnerships.length-1].ended=true;
 const bestOver=overs.reduce<OverSummary|undefined>((best,o)=>!best||o.runs>best.runs?o:best,undefined);
 const topBatter=[...i.batters].sort((a,b)=>b.runs-a.runs||a.balls-b.balls)[0];
 const bestBowler=i.bowlers.filter(b=>b.balls>0||b.wickets>0||b.runs>0).sort((a,b)=>b.wickets-a.wickets||a.runs-b.runs||b.balls-a.balls)[0];
 return {overs,partnerships,falls,dots,fours,sixes,bestOver,topBatter,bestBowler};
}

export type WormPoint = { overFloat: number; runs: number; wickets: number; isWicket?: boolean; batter?: string };
export function wormSeries(i: Innings): { points: WormPoint[]; wickets: WormPoint[]; endOver: number } {
  const points: WormPoint[] = [{ overFloat: 0, runs: 0, wickets: 0 }];
  const wickets: WormPoint[] = [];
  for (const d of i.history ?? []) {
    const overFloat = d.ballsAfter / 6;
    if (d.dismissal) {
      const wp: WormPoint = { overFloat, runs: d.totalAfter, wickets: d.wicketsAfter, isWicket: true, batter: d.outBatterName ?? d.batter };
      wickets.push(wp);
      points.push(wp);
    } else if (d.legal && d.ballsAfter % 6 === 0) {
      points.push({ overFloat, runs: d.totalAfter, wickets: d.wicketsAfter });
    }
  }
  const last = i.history?.at(-1);
  if (last) {
    const endFloat = last.ballsAfter / 6;
    const tail = points.at(-1)!;
    if (tail.overFloat !== endFloat || tail.runs !== last.totalAfter) {
      points.push({ overFloat: endFloat, runs: last.totalAfter, wickets: last.wicketsAfter });
    }
  }
  return { points, wickets, endOver: i.balls / 6 };
}

export function chaseStats(target:number,innings:Innings,limitOvers:number){
 const remaining=Math.max(0,target-innings.runs),ballsLeft=Math.max(0,limitOvers*6-innings.balls);
 return {remaining,ballsLeft,requiredRate:remaining===0?0:innings.ended||ballsLeft===0?null:remaining*6/ballsLeft};
}

export type LocalPerformance = {
  matchId: string; team: string; opponent: string; date: string; result: string;
  runs: number; balls: number; fours: number; sixes: number;
  wickets: number; bowledBalls: number; conceded: number;
  batted: boolean; bowled: boolean;
};
export type LocalCareer = {
  matches: number; wins: number; runs: number; balls: number; highScore: number;
  fours: number; sixes: number; wickets: number; bowledBalls: number; conceded: number;
  recent: LocalPerformance[];
};
export type LocalPlayerLink={teamId:string; names:string[]};
export function localPlayerCareer(matches: Match[], playerName: string, links:LocalPlayerLink[]=[]): LocalCareer {
  const key = playerName.trim().toLocaleLowerCase();
  const out: LocalCareer = { matches: 0, wins: 0, runs: 0, balls: 0, highScore: 0, fours: 0, sixes: 0, wickets: 0, bowledBalls: 0, conceded: 0, recent: [] };
  if (!key&&!links.length) return out;
  const sorted = [...matches].sort((a, b) => (b.events.at(-1)?.at ?? b.config.createdAt).localeCompare(a.events.at(-1)?.at ?? a.config.createdAt));
  for (const m of sorted) {
    let state;
    try { state = derive(m); } catch { continue; }
    if (state.phase !== 'completed') continue;
    for (const side of [0, 1] as const) {
      const link=links.find(l=>l.teamId===m.config.teams[side].id);
      if(links.length&&!link)continue;
      const names=new Set(link?link.names.map(n=>n.trim().toLocaleLowerCase()):[key]);
      const same=(n:string)=>names.has(n.trim().toLocaleLowerCase());
      const own = state.innings.find(i => i.batting === side);
      const other = state.innings.find(i => i.batting !== side);
      const bat = own?.batters.find(b => same(b.name));
      const bowl = other?.bowlers.find(b => same(b.name));
      if (!bat && !bowl) continue;
      const won=winnerSide(state,m.config)===side;
      const perf: LocalPerformance = {
        matchId: m.config.id,
        team: m.config.teams[side].name,
        opponent: m.config.teams[1 - side].name,
        date: m.events.at(-1)?.at ?? m.config.createdAt,
        result: state.result ?? '',
        runs: bat?.runs ?? 0,
        balls: bat?.balls ?? 0,
        fours: bat?.fours ?? 0,
        sixes: bat?.sixes ?? 0,
        wickets: bowl?.wickets ?? 0,
        bowledBalls: bowl?.balls ?? 0,
        conceded: bowl?.runs ?? 0,
        batted: !!bat,
        bowled: !!bowl
      };
      out.matches++;
      if (won) out.wins++;
      out.runs += perf.runs;
      out.balls += perf.balls;
      out.fours += perf.fours;
      out.sixes += perf.sixes;
      out.highScore = Math.max(out.highScore, perf.runs);
      out.wickets += perf.wickets;
      out.bowledBalls += perf.bowledBalls;
      out.conceded += perf.conceded;
      if (out.recent.length < 5) out.recent.push(perf);
      break;
    }
  }
  return out;
}

type PlayerHistory={name:string;matches:number;runs:number;balls:number;highScore:number;wickets:number;bowledBalls:number;conceded:number;};
export function teamHistory(matches:Match[],teamId:string){
 const players=new Map<string,PlayerHistory>();let completed=0,wins=0,ties=0,losses=0;
 for(const match of matches){
  const side=match.config.teams.findIndex(t=>t.id===teamId) as Side|-1;
  if(side===-1)continue;
  const state=derive(match);if(state.phase!=='completed')continue;
  completed++;
  const own=state.innings.find(i=>i.batting===side);
  const opponent=state.innings.find(i=>i.batting!==side);
  const ownTotal=recordedTotal(state,match.config,side),oppTotal=recordedTotal(state,match.config,(1-side) as Side);
  if(ownTotal!==undefined&&oppTotal!==undefined){if(ownTotal>oppTotal)wins++;else if(ownTotal===oppTotal)ties++;else losses++;}
  const participated=new Set<string>();
  function get(name:string){const key=name.trim().toLocaleLowerCase();let p=players.get(key);if(!p){p={name,matches:0,runs:0,balls:0,highScore:0,wickets:0,bowledBalls:0,conceded:0};players.set(key,p)}if(!participated.has(key)){p.matches++;participated.add(key)}return p}
  for(const b of own?.batters??[]){const p=get(b.name);p.runs+=b.runs;p.balls+=b.balls;p.highScore=Math.max(p.highScore,b.runs)}
  for(const b of opponent?.bowlers??[]){const p=get(b.name);p.wickets+=b.wickets;p.bowledBalls+=b.balls;p.conceded+=b.runs}
 }
 return {completed,wins,ties,losses,players:[...players.values()].sort((a,b)=>b.runs-a.runs||b.wickets-a.wickets||a.name.localeCompare(b.name))};
}
