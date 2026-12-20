import {derive,oversText,type DeliveryRecord,type Innings,type Match,type Side} from './index.ts';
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
   if(d.dismissal){p.ended=true;falls.push({wicket:d.wicketsAfter,score:d.totalAfter,overs:oversText(d.ballsAfter),batter:d.batter,dismissal:d.dismissal})}
 }
 if(i.ended&&partnerships.length)partnerships[partnerships.length-1].ended=true;
 const bestOver=overs.reduce<OverSummary|undefined>((best,o)=>!best||o.runs>best.runs?o:best,undefined);
 const topBatter=[...i.batters].sort((a,b)=>b.runs-a.runs||a.balls-b.balls)[0];
 const bestBowler=i.bowlers.filter(b=>b.balls>0||b.wickets>0||b.runs>0).sort((a,b)=>b.wickets-a.wickets||a.runs-b.runs||b.balls-a.balls)[0];
 return {overs,partnerships,falls,dots,fours,sixes,bestOver,topBatter,bestBowler};
}

export function chaseStats(target:number,innings:Innings,limitOvers:number){
 const remaining=Math.max(0,target-innings.runs),ballsLeft=Math.max(0,limitOvers*6-innings.balls);
 return {remaining,ballsLeft,requiredRate:remaining===0?0:innings.ended||ballsLeft===0?null:remaining*6/ballsLeft};
}

type PlayerHistory={name:string;matches:number;runs:number;balls:number;highScore:number;wickets:number;bowledBalls:number;conceded:number;};
export function teamHistory(matches:Match[],teamId:string){
 const players=new Map<string,PlayerHistory>();let completed=0,wins=0,ties=0,losses=0;
 for(const match of matches){
  const side=match.config.teams.findIndex(t=>t.id===teamId) as Side|-1;
  if(side===-1)continue;
  const state=derive(match);if(state.phase!=='completed')continue;
  completed++;
  const own=state.innings.find(i=>i.batting===side)!;
  const opponent=state.innings.find(i=>i.batting!==side)!;
  if(own.runs>opponent.runs)wins++;else if(own.runs===opponent.runs)ties++;else losses++;
  const participated=new Set<string>();
  function get(name:string){const key=name.trim().toLocaleLowerCase();let p=players.get(key);if(!p){p={name,matches:0,runs:0,balls:0,highScore:0,wickets:0,bowledBalls:0,conceded:0};players.set(key,p)}if(!participated.has(key)){p.matches++;participated.add(key)}return p}
  for(const b of own.batters){const p=get(b.name);p.runs+=b.runs;p.balls+=b.balls;p.highScore=Math.max(p.highScore,b.runs)}
  for(const b of opponent.bowlers){const p=get(b.name);p.wickets+=b.wickets;p.bowledBalls+=b.balls;p.conceded+=b.runs}
 }
 return {completed,wins,ties,losses,players:[...players.values()].sort((a,b)=>b.runs-a.runs||b.wickets-a.wickets||a.name.localeCompare(b.name))};
}
