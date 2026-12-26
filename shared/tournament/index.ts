import {calculateNRR} from './nrr.ts';
import {derive,validateConfig,winnerSide,type Match,type MatchConfig,type Side,type Team,type ScoreState,type Innings} from '../scoring-engine/index.ts';
import {defaultGroupCount,getFormatLimit} from './limits.ts';

export type Format='league'|'double-round-robin'|'league-final'|'league-playoffs'|'league-semis'|'knockout'|'group-knockout';
export type FixtureEdit={durationMinutes?:number;locked?:true;date?:string;time?:string;ground?:string;noResult?:true;tieWinnerId?:string};
export type Phase='registration'|'scheduled'|'live'|'paused'|'cancelled';
export type Tournament={
 phase?:Phase; rules?:'eleven'; excluded?:string[]; disciplinePolicies?:Record<string,'preserve-and-walkover'|'exclude-from-standings'>; bracketSeeds?:string[];
 maxTeams?:number;squadSize?:number;regStartDate?:string;timeZone?:string;
 eligibility?:string;instructions?:string;registrationDeadline?:string;groupCount?:number;
 history?:{action:string;reason:string;at:string}[];
 id:string;name:string;format:Format;teams:Team[];overs:number;playersPerSide:number;ground:string;createdAt:string;edits:Record<string,FixtureEdit>;archived?:true};
type Slot={teamId:string}|{winnerOf:string}|{loserOf:string}|{rank:1|2|3|4}|{groupRank:{group:number;rank:1|2}}|null;
export function slotLabel(slot:Slot){
 if(!slot)return 'Bye';
 if('groupRank' in slot)return `Group ${String.fromCharCode(65+slot.groupRank.group)} #${slot.groupRank.rank}`;
 if('rank' in slot)return 'League #'+slot.rank;
 if('winnerOf' in slot)return 'Winner of '+slot.winnerOf;
 if('loserOf' in slot)return 'Loser of '+slot.loserOf;
 return 'To be decided';
}
export type Fixture={key:string;matchId:string;stage:'league'|'knockout'|'final';round:number;roundLabel:string;group?:number;a:Slot;b:Slot};
export type FixtureStatus='waiting'|'ready'|'live'|'completed'|'no-result'|'bye'|'tie-break'|'review';
export type FixtureView=Fixture&{teams:[Team|undefined,Team|undefined];status:FixtureStatus;winnerId?:string;match?:Match;score?:ScoreState;edit:FixtureEdit;reason?:string};
export type Standing={disqualified?:boolean;team:Team;played:number;wins:number;losses:number;ties:number;noResults:number;points:number;nrr:number|null;runsFor:number;runsAgainst:number;ballsFor:number;ballsAgainst:number;nrrIncomplete:boolean;seed:number};
export type Leader={key:string;team:Team;name:string;matches:number;runs:number;balls:number;highScore:number;fours:number;sixes:number;wickets:number;bowledBalls:number;conceded:number;batted:boolean;bowled:boolean};
export type TournamentView={fixtures:FixtureView[];table:Standing[];leaders:Leader[];completed:number;total:number;champion?:Team;finished:boolean;needsReview:boolean};

const fail=(condition:unknown,message:string)=>{if(!condition)throw new Error(message)};
const norm=(s:string)=>s.trim().toLocaleLowerCase();
export const formatLabel=(format:Format)=>format==='knockout'?'Knockout':format==='double-round-robin'?'Double league':format==='group-knockout'?'Groups + knockout':format==='league-final'?'League + final':format==='league-playoffs'?'League + playoffs':format==='league-semis'?'League + semi-finals':'League';
export const nrrText=(n:number|null)=>n===null?'—':(n>=0?'+':'')+n.toFixed(3);
export const matchIdFor=(tournamentId:string,key:string)=>'tour-'+tournamentId+'-'+key;
export function validSchedule(edit:FixtureEdit){
 if(edit.durationMinutes!==undefined&&(!Number.isInteger(edit.durationMinutes)||edit.durationMinutes<30||edit.durationMinutes>600))return false;
 if(edit.date){
  const parts=/^(\d{4})-(\d{2})-(\d{2})$/.exec(edit.date);
  if(!parts)return false;
  const [y,m,d]=parts.slice(1).map(Number),date=new Date(Date.UTC(y,m-1,d));
  if(y<2000||y>2100||date.getUTCFullYear()!==y||date.getUTCMonth()!==m-1||date.getUTCDate()!==d)return false;
 }
 if(edit.time&&(!edit.date||!/^([01]\d|2[0-3]):[0-5]\d$/.test(edit.time)))return false;
 return !edit.ground||edit.ground.length<=150;
}
export function validateTournament(t:Tournament){
 fail(/^[A-Za-z0-9_-]{1,64}$/.test(t.id),'Invalid tournament ID.');
 fail(t.name.trim()&&t.name.length<=70,'Enter a tournament name (up to 70 characters).');
 fail(['league','double-round-robin','league-final','league-playoffs','league-semis','knockout','group-knockout'].includes(t.format),'Choose a valid tournament format.');
 fail(!['league-playoffs','league-semis'].includes(t.format)||t.teams.length>=4,'Select at least 4 squads for playoffs.');
 const limit=getFormatLimit(t.format);
 fail(t.teams.length>=limit.minTeams&&t.teams.length<=limit.maxTeams,`Choose between ${limit.minTeams} and ${limit.maxTeams} squads for ${formatLabel(t.format)}.`);
 if(t.rules==='eleven'){
  fail(t.playersPerSide===11,'Use 11 players per side.');
  for(const team of t.teams)fail(team.players.length>=11&&team.players.length<=15&&new Set(team.players.map(norm)).size===team.players.length,team.name+' needs 11–15 distinct players.');
 }
 fail(new Set(t.teams.map(x=>x.id)).size===t.teams.length,'Choose different squads.');
 fail(new Set(t.teams.map(x=>norm(x.name))).size===t.teams.length,'Squad names must be different.');
 fail(t.teams.every(x=>x.name.trim()&&x.name.length<=100&&x.id.length>0&&x.id.length<=100&&x.players.length<=100&&x.players.every(p=>p.trim()&&p.length<=100)),'Invalid squad or player details.');
 fail(Number.isInteger(t.overs)&&t.overs>=1&&t.overs<=100,'Overs must be between 1 and 100.');
 fail(Number.isInteger(t.playersPerSide)&&t.playersPerSide>=2&&t.playersPerSide<=30,'Players per side must be between 2 and 30.');
 fail(t.ground.length<=150,'Venue must be at most 150 characters.');
 fail(typeof t.createdAt==='string'&&t.createdAt.length<=40,'Invalid tournament creation date.');
 if(t.excluded)fail(new Set(t.excluded).size===t.excluded.length&&t.excluded.length<t.teams.length&&t.excluded.every(id=>t.teams.some(team=>team.id===id)),'Invalid disqualification list.');
 if(t.bracketSeeds)fail(new Set(t.bracketSeeds).size===t.bracketSeeds.length&&t.bracketSeeds.every(id=>t.teams.some(team=>team.id===id)),'Invalid bracket seeds.');
 if(t.groupCount!==undefined)fail(t.format==='group-knockout'&&Number.isInteger(t.groupCount)&&t.groupCount>=2&&t.groupCount<=Math.min(16,t.teams.length/2),'Choose a valid group count.');
 const fixtures=new Map(generateFixtures(t).map(f=>[f.key,f]));
 fail(fixtures.size<=limit.maxFixtures,'Too many matches. Increase the number of groups.');
 for(const [key,edit] of Object.entries(t.edits)){
  const fixture=fixtures.get(key);fail(fixture,'Invalid fixture.');
  fail(validSchedule(edit),'Enter a valid fixture date, time and venue.');
  fail(!edit.noResult||fixture?.stage==='league','No-result is only available in league rounds.');
  fail(!edit.tieWinnerId||fixture?.stage!=='league'&&t.teams.some(x=>x.id===edit.tieWinnerId),'Invalid tie-break winner.');
 }
}
export function buildGroups(teams:readonly Team[],groupCount?:number):Team[][]{
 const count=Math.max(2,Math.min(Math.floor(teams.length/2),groupCount??defaultGroupCount(teams.length)));
 const groups:Team[][]=Array.from({length:count},()=>[]);
 // Snake-style balanced seeding across groups.
 teams.forEach((team,idx)=>{
  const cycle=Math.floor(idx/count);
  const pos=idx%count;
  const g=cycle%2===0?pos:count-1-pos;
  groups[g].push(team);
 });
 return groups;
}
function make(t:Tournament,key:string,stage:Fixture['stage'],round:number,roundLabel:string,a:Slot,b:Slot,group?:number):Fixture{return {key,matchId:matchIdFor(t.id,key),stage,round,roundLabel,...(group!==undefined?{group}:{}),a,b}}
function knockoutLabel(remaining:number){return remaining===2?'Final':remaining===4?'Semi-finals':remaining===8?'Quarter-finals':'Round of '+remaining}
export function generateFixtures(t:Tournament):Fixture[]{
 if(!t.teams.length)return [];
 if(t.format==='knockout'){
  let size=2;while(size<t.teams.length)size*=2;
  // Seeded bracket: high seeds receive available byes. No phantom match is scored.
  let seeds=[1,2];while(seeds.length<size){const next=seeds.length*2;seeds=seeds.flatMap(seed=>[seed,next+1-seed])}
  let slots:Slot[]=seeds.map(seed=>t.teams[seed-1]?{teamId:t.teams[seed-1].id}:null);
  const out:Fixture[]=[];let round=1;
  while(slots.length>1){
   const next:Slot[]=[];
   for(let n=0;n<slots.length;n+=2){const key='K'+round+'-'+(n/2+1);out.push(make(t,key,slots.length===2?'final':'knockout',round,knockoutLabel(slots.length),slots[n],slots[n+1]));next.push({winnerOf:key})}
   slots=next;round++;
  }
  return out;
 }
 if(t.format==='group-knockout'){
  const groups=buildGroups(t.teams,t.groupCount);
  const out:Fixture[]=[];
  let maxRound=0;
  groups.forEach((members,g)=>{
   const letter=String.fromCharCode(65+g);
   const ring:(Team|null)[]=[...members];if(ring.length%2)ring.push(null);
   for(let r=1;r<ring.length;r++){
    maxRound=Math.max(maxRound,r);
    for(let n=0;n<ring.length/2;n++){
     const a=ring[n],b=ring[ring.length-1-n];
     if(a&&b)out.push(make(t,`G${letter}${r}-${n+1}`,'league',r,`Group ${letter} · R${r}`,{teamId:a.id},{teamId:b.id},g));
    }
    ring.splice(1,0,ring.pop()!);
   }
  });
  // Cross-group knockout: A#1 vs B#2, B#1 vs A#2, etc.
  const qualifiers:Slot[]=[];
  for(let g=0;g<groups.length;g+=2){
   if(g+1<groups.length){
    qualifiers.push({groupRank:{group:g,rank:1}},{groupRank:{group:g+1,rank:2}});
    qualifiers.push({groupRank:{group:g+1,rank:1}},{groupRank:{group:g,rank:2}});
   }else{
    qualifiers.push({groupRank:{group:g,rank:1}},{groupRank:{group:g,rank:2}});
   }
  }
  let size=2;while(size<qualifiers.length)size*=2;
  let slots:Slot[]=[...qualifiers,...Array<Slot>(Math.max(0,size-qualifiers.length)).fill(null)];
  let round=maxRound+1,kRound=1;
  while(slots.length>1){
   const next:Slot[]=[];
   for(let n=0;n<slots.length;n+=2){
    const key=slots.length===2?'F1':'K'+kRound+'-'+(n/2+1);
    out.push(make(t,key,slots.length===2?'final':'knockout',round,knockoutLabel(slots.length),slots[n],slots[n+1]));
    next.push({winnerOf:key});
   }
   slots=next;round++;kRound++;
  }
  return out;
 }
 const ring:(Team|null)[]=[...t.teams];if(ring.length%2)ring.push(null);
 const out:Fixture[]=[];
 const legs=t.format==='double-round-robin'?2:1;
 let roundCounter=1;
 for(let leg=0;leg<legs;leg++){
  const legRing=[...ring];
  for(let r=1;r<legRing.length;r++){
   for(let n=0;n<legRing.length/2;n++){
    const a=leg===0?legRing[n]:legRing[legRing.length-1-n];
    const b=leg===0?legRing[legRing.length-1-n]:legRing[n];
    if(a&&b)out.push(make(t,'L'+roundCounter+'-'+(n+1),'league',roundCounter,'Round '+roundCounter,{teamId:a.id},{teamId:b.id}));
   }
   legRing.splice(1,0,legRing.pop()!);
   roundCounter++;
  }
 }
 if(t.format==='league-semis'){
  out.push(
   make(t,'S1','knockout',roundCounter,'Semi-final 1',{rank:1},{rank:4}),
   make(t,'S2','knockout',roundCounter,'Semi-final 2',{rank:2},{rank:3}),
   make(t,'F1','final',roundCounter+1,'Final',{winnerOf:'S1'},{winnerOf:'S2'})
  );
 }
 if(t.format==='league-playoffs'){
  out.push(
   make(t,'Q1','knockout',roundCounter,'Qualifier 1',{rank:1},{rank:2}),
   make(t,'E1','knockout',roundCounter,'Eliminator',{rank:3},{rank:4}),
   make(t,'Q2','knockout',roundCounter+1,'Qualifier 2',{loserOf:'Q1'},{winnerOf:'E1'}),
   make(t,'F1','final',roundCounter+2,'Final',{winnerOf:'Q1'},{winnerOf:'Q2'})
  );
 }
 if(t.format==='league-final')out.push(make(t,'F1','final',roundCounter,'Final',{rank:1},{rank:2}));
 return out;
}
const nrrBalls=(i:Innings,match:Match)=>i.wickets>=match.config.playersPerSide-1?match.config.overs*6:i.balls;
function rowsFor(t:Tournament,fixtures:FixtureView[]):Standing[]{
 const map=new Map<string,Standing>(t.teams.map((team,seed)=>[team.id,{team,seed,played:0,wins:0,losses:0,ties:0,noResults:0,points:0,nrr:null,runsFor:0,runsAgainst:0,ballsFor:0,ballsAgainst:0,nrrIncomplete:false} satisfies Standing] as const));
 const excludedByPolicyB=new Set((t.excluded??[]).filter(id=>t.disciplinePolicies?.[id]==='exclude-from-standings'));
 for(const f of fixtures){
  if(f.stage!=='league'||!f.teams[0]||!f.teams[1]||(f.status!=='completed'&&f.status!=='no-result'))continue;
  // Policy B ('exclude-from-standings'): exclude affected league matches from standings & NRR while keeping historical scorecards.
  if(excludedByPolicyB.has(f.teams[0].id)||excludedByPolicyB.has(f.teams[1].id))continue;
  const rows=[map.get(f.teams[0].id)!,map.get(f.teams[1].id)!];
  rows.forEach(row=>row.played++);
  if(f.status==='no-result'){rows.forEach(row=>{row.noResults++;row.points++});continue}
  for(const row of rows){if(!f.winnerId){row.ties++;row.points++}else if(f.winnerId===row.team.id){row.wins++;row.points+=2}else row.losses++}
  if(f.reason||!f.score)continue; // Administrative wins award points without synthetic runs or balls.
  const match=f.match!,state=f.score!;
  const first=state.innings.find(i=>i.batting===0),second=state.innings.find(i=>i.batting===1);
  if(!first||!second){rows.forEach(r=>r.nrrIncomplete=true);continue}
  const a=nrrBalls(first,match),b=nrrBalls(second,match);
  // A zero-legal-ball chase has no denominator. Don't fabricate an over.
  if(!a||!b){rows.forEach(r=>r.nrrIncomplete=true);continue}
  rows[0].runsFor+=first.runs;rows[0].runsAgainst+=second.runs;rows[0].ballsFor+=a;rows[0].ballsAgainst+=b;
  rows[1].runsFor+=second.runs;rows[1].runsAgainst+=first.runs;rows[1].ballsFor+=b;rows[1].ballsAgainst+=a;
 }
 const table:Standing[]=[...map.values()].map(row=>({...row,nrr:!row.nrrIncomplete?calculateNRR({runsFor:row.runsFor,ballsFaced:row.ballsFor,runsAgainst:row.runsAgainst,ballsBowled:row.ballsAgainst}):null}));
 const ranked:Standing[]=table.map(row=>t.excluded?.includes(row.team.id)?{...row,disqualified:true}:row);
 const rate=(a:Standing,b:Standing)=>(b.nrr??-Infinity)-(a.nrr??-Infinity);
 ranked.sort((a,b)=>Number(!!a.disqualified)-Number(!!b.disqualified)||b.points-a.points||
  (t.rules==='eleven'?b.wins-a.wins||rate(a,b):rate(a,b)||b.wins-a.wins)||a.seed-b.seed);
 // Head-to-head points within each tied group, then published seed order.
 if(t.rules==='eleven')for(let start=0,end=0;start<ranked.length;start=end){
  const a=ranked[start];end=start+1;
  while(end<ranked.length&&ranked[end].disqualified===a.disqualified&&ranked[end].points===a.points&&ranked[end].wins===a.wins&&ranked[end].nrr===a.nrr)end++;
  if(end===start+1)continue;
  const group=ranked.slice(start,end),pts=new Map(group.map(x=>[x.team.id,0]));
  for(const f of fixtures)if(f.stage==='league'&&['completed','no-result'].includes(f.status)&&f.teams.every(x=>x&&pts.has(x.id))){
   for(const x of f.teams)if(x)pts.set(x.id,pts.get(x.id)!+(!f.winnerId?1:f.winnerId===x.id?2:0));
  }
  ranked.splice(start,group.length,...group.sort((x,y)=>pts.get(y.team.id)!-pts.get(x.team.id)!||x.seed-y.seed));
 }
 return ranked;
}
function leadersFor(fixtures:FixtureView[]):Leader[]{
 const leaders=new Map<string,Leader>();
 for(const f of fixtures){
  if(f.reason||(f.status!=='completed'&&f.status!=='tie-break')||!f.match||!f.score)continue;
  const counted=new Set<string>();
  function player(team:Team,name:string){const key=JSON.stringify([team.id,norm(name)]);let p=leaders.get(key);if(!p){p={key,team,name,matches:0,runs:0,balls:0,highScore:0,fours:0,sixes:0,wickets:0,bowledBalls:0,conceded:0,batted:false,bowled:false};leaders.set(key,p)}if(!counted.has(key)){p.matches++;counted.add(key)}return p}
  for(const i of f.score.innings){const batting=f.teams[i.batting]!,bowling=f.teams[1-i.batting]!;
   for(const b of i.batters){const p=player(batting,b.name);p.batted=true;p.runs+=b.runs;p.balls+=b.balls;p.highScore=Math.max(p.highScore,b.runs);p.fours+=b.fours;p.sixes+=b.sixes}
   for(const b of i.bowlers){const p=player(bowling,b.name);p.bowled=true;p.wickets+=b.wickets;p.bowledBalls+=b.balls;p.conceded+=b.runs}
  }
 }
 return [...leaders.values()];
}
const done=(f:FixtureView)=>f.status==='completed'||f.status==='no-result'||f.status==='bye';
export function tournamentView(t:Tournament,matches:readonly Match[],includeLeaders=true, authoritativeScores?:ReadonlyMap<string,ScoreState>):TournamentView{
 const byMatch=new Map(matches.map(m=>[m.config.id,m])),byTeam=new Map(t.teams.map(team=>[team.id,team])),views:FixtureView[]=[],byFixture=new Map<string,FixtureView>();
 let table:Standing[]=[];
 const resolve=(slot:Slot):string|null|undefined=>{
  if(slot===null)return null;
  if('teamId' in slot)return slot.teamId;
  if('groupRank' in slot){
   const gFixtures=views.filter(f=>f.stage==='league'&&f.group===slot.groupRank.group);
   if(!gFixtures.length||!gFixtures.every(done))return undefined;
   const gTeams=buildGroups(t.teams,t.groupCount)[slot.groupRank.group]??[];
   const gTable=rowsFor({...t,teams:gTeams},gFixtures);
   return gTable.filter(r=>!r.disqualified)[slot.groupRank.rank-1]?.team.id??null;
  }
  if('winnerOf' in slot){const prior=byFixture.get(slot.winnerOf);return prior?.winnerId??(prior&&done(prior)?null:undefined)}
  if('loserOf' in slot){
   const source=byFixture.get(slot.loserOf);
   if(!source||!done(source))return undefined;
   return source.teams.find(team=>team&&team.id!==source.winnerId&&!t.excluded?.includes(team.id))?.id??null;
  }
  return views.filter(f=>f.stage==='league').every(done)?(t.bracketSeeds?.[slot.rank-1]??table.filter(r=>!r.disqualified)[slot.rank-1]?.team.id??null):undefined;
 };
 for(const fixture of generateFixtures(t)){
  if(fixture.stage!=='league'&&t.format!=='knockout'&&!table.length)table=rowsFor(t,views);
  const a=resolve(fixture.a),b=resolve(fixture.b),teams:[Team|undefined,Team|undefined]=[a?byTeam.get(a):undefined,b?byTeam.get(b):undefined];
  const match=byMatch.get(fixture.matchId),edit=t.edits[fixture.key]??{};
  let view:FixtureView={...fixture,teams,status:'waiting',match,edit};
  if(a===undefined||b===undefined){if(match)view={...view,status:'review',reason:'A qualifying result changed. Review the linked scorecard.'}}
  else if(a===null||b===null){if(match)view={...view,status:'review',reason:'A match was created for a bye.'};else view={...view,status:'bye',winnerId:a??b??undefined}}
  else if(!teams[0]||!teams[1]||a===b)view={...view,status:'review',reason:'Invalid fixture teams.'};
  else if(match){
   const cfg=match.config;
   if((t.rules==='eleven'&&(!cfg.lockedXI||cfg.teams.some((team,n)=>team.players.some(p=>!teams[n]?.players.includes(p)))))||cfg.teams[0].id!==a||cfg.teams[1].id!==b||cfg.overs!==t.overs||cfg.playersPerSide!==t.playersPerSide||cfg.initialTarget!==undefined||cfg.battingOnly){
    view={...view,status:'review',reason:'Fixture teams or match rules no longer match.'};
   }else try{
    const score=authoritativeScores?.get(match.config.id)??derive(match);
    if(edit.noResult&&score.phase==='completed')view={...view,score,status:'review',reason:'A completed match conflicts with the no-result marker. Clear the marker to use the scorecard.'};
    else if(edit.noResult)view={...view,score,status:'no-result'};
    else if(score.phase==='completed'){
     const winner=winnerSide(score,cfg);
     const tieWinner=fixture.stage!=='league'&&(edit.tieWinnerId===a||edit.tieWinnerId===b)?edit.tieWinnerId:undefined;
     const winnerId=winner!==null?cfg.teams[winner].id:tieWinner;
     view={...view,score,status:winnerId||fixture.stage==='league'?'completed':'tie-break',winnerId};
    }else view={...view,score,status:score.phase==='setup'?'ready':'live'};
   }catch{view={...view,status:'review',reason:'The linked match history needs review.'}}
  }else view={...view,status:edit.noResult?'no-result':'ready'};
  if(['ready','live','tie-break','bye'].includes(view.status)&&teams.some(x=>x&&t.excluded?.includes(x.id))){
   const winner=teams.find(x=>x&&!t.excluded?.includes(x.id));
   view={...view,status:winner?'completed':fixture.stage==='league'?'no-result':'bye',winnerId:winner?.id,reason:winner?'Walkover · '+winner.name:'No eligible team'};
  }
  views.push(view);byFixture.set(view.key,view);
 }
 if(t.format==='league'||t.format==='double-round-robin')table=rowsFor(t,views);
 if(t.format==='group-knockout'){
  table=rowsFor(t,views.filter(f=>f.stage==='league'));
 }
 const total=views.filter(f=>f.status!=='bye').length,completed=views.filter(f=>f.status!=='bye'&&done(f)).length;
 const finished=t.phase!=='cancelled'&&views.length>0&&views.every(done);
 const champion=finished?(t.format==='league'||t.format==='double-round-robin'?table[0]?.team:byTeam.get(views.at(-1)?.winnerId??'')):undefined;
 return {fixtures:views,table,leaders:includeLeaders?leadersFor(views):[],completed,total,finished,champion,needsReview:views.some(f=>f.status==='review')};
}
export function groupStandings(t:Tournament,view:TournamentView):{group:number;label:string;rows:Standing[]}[]{
 if(t.format!=='group-knockout')return [];
 const groups=buildGroups(t.teams,t.groupCount);
 return groups.map((members,g)=>({
  group:g,
  label:`Group ${String.fromCharCode(65+g)}`,
  rows:rowsFor({...t,teams:members},view.fixtures.filter(f=>f.stage==='league'&&f.group===g)),
 }));
}
export function createFixtureMatch(t:Tournament,allMatches:readonly Match[],key:string,battingFirst:Side,createdAt:string,view?:TournamentView,lineups?:Record<string,string[]>):Match{
 if(t.phase&&t.phase!=='live')throw new Error('Tournament is not live.');
 if(t.archived)throw new Error('Restore this tournament before scoring.');
 const f=(view??tournamentView(t,allMatches,false)).fixtures.find(x=>x.key===key);
 if(!f||f.status!=='ready'||!f.teams[0]||!f.teams[1])throw new Error('This fixture is not ready to score.');
 if(f.match)return f.match;
 const lineup=(team:Team)=>{
  if(t.rules!=='eleven')return team;
  const players=lineups?.[team.id]??team.players.slice(0,11);
  fail(players.length===11&&new Set(players).size===11&&players.every(p=>team.players.includes(p)),'Select 11 different squad members for '+team.name+'.');
  return {...team,players};
 };
 const cfg:MatchConfig={...(t.rules==='eleven'?{lockedXI:true as const}:{}),id:f.matchId,teams:[lineup(f.teams[0]),lineup(f.teams[1])],overs:t.overs,playersPerSide:t.playersPerSide,battingFirst,ground:f.edit.ground??t.ground,createdAt};
 validateConfig(cfg);
 return {config:cfg,events:[]};
}
export function updateFixture(t:Tournament,matches:readonly Match[],key:string,patch:FixtureEdit,view?:TournamentView):Tournament{
 const state=view??tournamentView(t,matches,false);
 const current=state.fixtures.find(f=>f.key===key);
 if(!current)throw new Error('Fixture not found.');
 if(t.phase==='cancelled'||(t.phase==='paused'&&('noResult' in patch||'tieWinnerId' in patch)))throw new Error('Tournament is '+t.phase+'.');
 const next={...t,edits:{...t.edits,[key]:{...current.edit,...patch}}};
 validateTournament(next);
 const edit=next.edits[key];
 const changed=edit.durationMinutes!==current.edit.durationMinutes||edit.date!==current.edit.date||edit.time!==current.edit.time||edit.ground!==current.edit.ground;
 fail(!current.edit.locked||!changed,'Unlock the schedule before editing.');
 fail(!edit.locked||!!(edit.date&&edit.time),'Choose a date and time before locking.');
 if(changed||edit.locked!==current.edit.locked)fail(!current.match?.events.length&&!['completed','bye','no-result'].includes(current.status),'Fixture is no longer editable.');
 if(edit.noResult!==current.edit.noResult||edit.tieWinnerId!==current.edit.tieWinnerId){
  fail(!hasDependentMatch(state,key),'Result locked because a dependent match exists.');
 }
 if(edit.date&&edit.time&&(edit.date!==current.edit.date||edit.time!==current.edit.time||edit.ground!==current.edit.ground)){
  const venue=norm(edit.ground||t.ground);
  for(const other of state.fixtures){
   if(other.key===key||other.status==='bye'||other.edit.date!==edit.date||other.edit.time!==edit.time)continue;
   fail(!venue||norm(other.edit.ground||t.ground)!==venue,'Venue already booked for '+other.key+' at this time.');
   fail(!current.teams.some(team=>team&&other.teams.some(x=>x?.id===team.id)),'Squad already playing in '+other.key+' at this time.');
  }
 }
 return next;
}

// Finalized prerequisites cannot be corrected beneath an already-created later match.
export function hasDependentMatch(view:TournamentView,key:string):boolean{
 const visited=new Set<string>([key]);
 for(const f of view.fixtures){
  if(f.key===key)continue;
  const depends=[f.a,f.b].some(slot=>slot&&(('winnerOf' in slot&&visited.has(slot.winnerOf))||('loserOf' in slot&&visited.has(slot.loserOf))||('rank' in slot&&view.fixtures.some(x=>x.key===key&&x.stage==='league'))));
  if(depends){visited.add(f.key);if(f.match)return true}
 }
 return false;
}
export function fixtureAccess(tournaments:readonly Tournament[],matches:readonly Match[],matchId:string){
 const t=tournaments.find(x=>matchId.startsWith('tour-'+x.id+'-'));
 if(!t)return {blocked:false,undoBlocked:false,reason:undefined};
 const view=tournamentView(t,matches,false),fixture=view.fixtures.find(x=>x.matchId===matchId);
 if(t.phase&&t.phase!=='live')return {blocked:true,undoBlocked:true,reason:'Tournament is '+t.phase+'.'};
 if(fixture?.reason)return {blocked:true,undoBlocked:true,reason:fixture.reason};
 if(t.archived)return {blocked:true,undoBlocked:true,reason:'Restore the archived tournament to edit this scorecard.'};
 if(!fixture||!['ready','live','completed','tie-break'].includes(fixture.status))return {blocked:true,undoBlocked:true,reason:fixture?.reason??'This fixture is not available for scoring. Open Tournament to review it.'};
 const undoBlocked=!!fixture.edit.tieWinnerId||hasDependentMatch(view,fixture.key);
 return {blocked:false,undoBlocked,reason:undoBlocked?'Result locked because a tie-break was recorded or a dependent match exists.':undefined};
}
