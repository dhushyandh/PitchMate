import {test} from 'node:test';
import assert from 'node:assert/strict';
import {append,derive,undo,type Command,type Match,type Side} from '../scoring-engine/index.ts';
import {createFixtureMatch,fixtureAccess,generateFixtures,hasDependentMatch,tournamentView,updateFixture,validateTournament,validSchedule,type Format,type Tournament} from './index.ts';
const now='2026-12-21T10:00:00Z';
const fixture=(format:Format='league',count=4):Tournament=>({id:' cup '.trim(),name:'Sunday Cup',format,teams:Array.from({length:count},(_,n)=>({id:'t'+n,name:'Team '+(n+1),players:['Alex','Ravi']})),overs:1,playersPerSide:2,ground:'Oval',createdAt:now,edits:{}});
let sequence=0;
function record(m:Match,c:Command){return append(m,c,'e'+(++sequence),now)}
function innings(m:Match,runs:number[],allOut=false){
 m=record(m,{type:'start',striker:'Alex',nonStriker:'Ravi',bowler:'Alex'});
 for(const n of runs){if(derive(m).phase==='scoring')m=record(m,{type:'delivery',runs:n})}
 if(allOut&&derive(m).phase==='scoring')m=record(m,{type:'delivery',runs:0,dismissal:'bowled'});
 return m;
}
function result(t:Tournament,matches:Match[],key:string,a:number[],b:number[],battingFirst:Side=0,allOutFirst=false){
 let m=createFixtureMatch(t,matches,key,battingFirst,now);
 m=innings(m,a,allOutFirst);assert.equal(derive(m).phase,'innings-break');
 m=innings(m,b);assert.equal(derive(m).phase,'completed');return m;
}
test('round robin pairs every team once, with no double-booked round or phantom bye fixture',()=>{
 for(const count of [2,3,4,5,16]){
  const t=fixture('league',count),fixtures=generateFixtures(t);validateTournament(t);
  assert.equal(fixtures.length,count*(count-1)/2);
  const pairs=new Set<string>(),rounds=new Map<number,Set<string>>();
  for(const f of fixtures){assert.ok(f.a&&'teamId' in f.a&&f.b&&'teamId' in f.b);const ids=[f.a.teamId,f.b.teamId];pairs.add(ids.sort().join(':'));const used=rounds.get(f.round)??new Set();for(const id of ids){assert.ok(!used.has(id));used.add(id)}rounds.set(f.round,used)}
  assert.equal(pairs.size,fixtures.length);assert.equal(new Set(fixtures.map(f=>f.matchId)).size,fixtures.length);
 }
});
test('league points, NRR, player totals and repeated names use actual scorecards',()=>{
 const t=fixture('league',2),key=generateFixtures(t)[0].key,m=result(t,[],key,[4],[5],0,true);
 const v=tournamentView(t,[m]);assert.equal(v.completed,1);assert.equal(v.finished,true);
 assert.equal(v.champion?.id,'t1');assert.equal(v.table[0].points,2);assert.equal(v.table[0].nrr,26);
 assert.equal(v.table[1].losses,1);assert.equal(v.table[1].nrr,-26);
 const alex=v.leaders.filter(l=>l.name==='Alex');assert.equal(alex.length,2);assert.equal(alex.find(l=>l.team.id==='t1')?.runs,5);assert.equal(alex.find(l=>l.team.id==='t1')?.wickets,1);assert.equal(alex.find(l=>l.team.id==='t1')?.matches,1);
 assert.equal(v.leaders.reduce((sum,l)=>sum+l.runs,0),9);
 assert.equal(tournamentView(t,[undo(m)]).completed,0);
});
test('batting first may be side 1 and standings do not reverse the winner',()=>{
 const t=fixture('league',2),f=generateFixtures(t)[0],m=result(t,[],f.key,[1,1,1,1,1,1],[0,0,0,0,0,0],1);
 const v=tournamentView(t,[m]);assert.equal(v.champion?.id,'t1');assert.equal(v.table[0].nrr,6);
});
test('tied and abandoned league matches share points; partial scorecard is excluded',()=>{
 let t=fixture('league',2),f=generateFixtures(t)[0];
 const tied=result(t,[],f.key,[1,1,1,1,1,1],[1,1,1,1,1,1]);
 let v=tournamentView(t,[tied]);assert.equal(v.table[0].ties,1);assert.equal(v.table[0].points,1);assert.equal(v.table[1].nrr,0);
 const partial=innings(createFixtureMatch(t,[],f.key,0,now),[4]);
 t=updateFixture(t,[partial],f.key,{noResult:true});v=tournamentView(t,[partial]);assert.equal(v.fixtures[0].status,'no-result');assert.equal(v.table[0].points,1);assert.equal(v.table[0].noResults,1);assert.equal(v.table[0].nrr,null);assert.equal(v.leaders.length,0);assert.ok(fixtureAccess([t],[partial],partial.config.id).blocked);
 assert.equal(tournamentView(t,[tied]).fixtures[0].status,'review');
 t=updateFixture(t,[partial],f.key,{noResult:undefined});assert.equal(tournamentView(t,[partial]).fixtures[0].status,'live');
});
test('league + final seeds top two only after league completion and locks qualifying corrections',()=>{
 const t=fixture('league-final',3),matches:Match[]=[];
 assert.equal(tournamentView(t,matches).fixtures.at(-1)?.status,'waiting');
 for(const f of generateFixtures(t).filter(f=>f.stage==='league'))matches.push(result(t,matches,f.key,[4],[5],0,true));
 const v=tournamentView(t,matches),final=v.fixtures.at(-1)!;
 assert.equal(final.status,'ready');assert.deepEqual(final.teams.map(t=>t?.id),v.table.slice(0,2).map(r=>r.team.id));
 const m=createFixtureMatch(t,matches,final.key,0,now);assert.equal(createFixtureMatch(t,[...matches,m],final.key,1,now),m);
 assert.ok(hasDependentMatch(tournamentView(t,[...matches,m]),matches[0].config.id.split('-').slice(-2).join('-')));
 assert.ok(fixtureAccess([t],[...matches,m],matches[0].config.id).undoBlocked);
});
test('knockout byes advance without scorecards; a tie waits for a recorded on-field tiebreak',()=>{
 let t=fixture('knockout',3),v=tournamentView(t,[]);
 assert.equal(v.fixtures.filter(f=>f.status==='bye').length,1);assert.equal(v.total,2);
 const semi=v.fixtures.find(f=>f.status==='ready')!;
 const m=result(t,[],semi.key,[1,1,1,1,1,1],[1,1,1,1,1,1]);
 v=tournamentView(t,[m]);assert.equal(v.fixtures.find(f=>f.key===semi.key)?.status,'tie-break');assert.equal(v.fixtures.at(-1)?.status,'waiting');
 t=updateFixture(t,[m],semi.key,{tieWinnerId:semi.teams[0]!.id});v=tournamentView(t,[m]);assert.equal(v.fixtures.find(f=>f.key===semi.key)?.winnerId,semi.teams[0]!.id);assert.equal(v.fixtures.at(-1)?.status,'ready');assert.ok(fixtureAccess([t],[m],m.config.id).undoBlocked);
 const final=result(t,[m],v.fixtures.at(-1)!.key,[4],[5],0,true);
 v=tournamentView(t,[m,final]);assert.equal(v.finished,true);assert.ok(v.champion);assert.equal(v.completed,2);
});
test('invalid linked scorecards are excluded and schedules are validated, including leap days',()=>{
 const t=fixture('league',2),f=generateFixtures(t)[0],m=result(t,[],f.key,[4],[5],0,true),bad={...m,config:{...m.config,overs:2}};
 assert.equal(tournamentView(t,[bad]).fixtures[0].status,'review');assert.equal(tournamentView(t,[bad]).table[0].points,0);
 assert.ok(fixtureAccess([t],[bad],bad.config.id).blocked);
 assert.equal(validSchedule({date:'2028-02-29',time:'18:35'}),true);assert.equal(validSchedule({date:'2027-02-29'}),false);assert.equal(validSchedule({time:'15:00'}),false);
 assert.throws(()=>updateFixture(t,[m],f.key,{date:'2026-12-99'}));
 assert.throws(()=>createFixtureMatch({...t,archived:true},[],f.key,0,now));
 assert.throws(()=>validateTournament({...t,teams:[t.teams[0],t.teams[0]]}));
});
test('NRR is unavailable if a chase ends with zero legal balls',()=>{
 const t=fixture('league',2),key=generateFixtures(t)[0].key;let m=createFixtureMatch(t,[],key,0,now);m=innings(m,[0,0,0,0,0,0]);m=record(m,{type:'start',striker:'Alex',nonStriker:'Ravi',bowler:'Alex'});m=record(m,{type:'delivery',runs:0,extra:'wide'});
 assert.equal(derive(m).phase,'completed');const v=tournamentView(t,[m]);assert.equal(v.table[0].points,2);assert.equal(v.table[0].nrr,null);assert.equal(v.table[1].nrr,null);
});

test('league playoffs seed the actual table, give Q1 loser a second chance and lock prior results',()=>{
 assert.throws(()=>validateTournament(fixture('league-playoffs',3)),/at least 4/);
 for(const count of [4,5,16]){
  let t=fixture('league-playoffs',count);
  const games=generateFixtures(t),matches:Match[]=[];
  assert.equal(games.length,count*(count-1)/2+4);
  assert.throws(()=>createFixtureMatch(t,matches,'Q1',0,now),/not ready/);
  for(const f of games.slice(0,-5))t=updateFixture(t,matches,f.key,{noResult:true});
  const view=()=>tournamentView(t,matches);
  assert.ok(view().fixtures.slice(-4).every(f=>f.status==='waiting'));
  matches.push(result(t,matches,games.at(-5)!.key,[4],[5],0,true));
  const standings=view().table;
  const ids=standings.map(x=>x.team.id);
  assert.deepEqual(view().fixtures.slice(-4,-2).flatMap(f=>f.teams.map(x=>x!.id)),ids.slice(0,4));
  matches.push(result(t,matches,'Q1',[4],[5],0,true));
  assert.throws(()=>updateFixture(t,matches,games[0].key,{noResult:undefined}),/locked/);
  assert.throws(()=>createFixtureMatch(t,matches,'Q2',0,now),/not ready/);
  matches.push(result(t,matches,'E1',[4],[5],0,true));
  assert.deepEqual(view().fixtures.at(-2)?.teams.map(x=>x!.id),[ids[0],ids[3]]);
  matches.push(result(t,matches,'Q2',[5],[1,0,0,0,0,0],0,true));
  assert.ok(hasDependentMatch(view(),'Q1'));
  assert.ok(hasDependentMatch(view(),'E1'));
  assert.deepEqual(view().fixtures.at(-1)?.teams.map(x=>x!.id),[ids[1],ids[0]]);
  matches.push(result(t,matches,'F1',[4],[5],0,true));
  assert.equal(view().champion?.id,ids[0]);
  assert.deepEqual(view().table,standings);
 }
});

test('an undecided qualifier tie blocks both paths until the organizer records the winner',()=>{
 let t=fixture('league-playoffs');
 for(const f of generateFixtures(t).slice(0,-4))t=updateFixture(t,[],f.key,{noResult:true});
 const matches=[result(t,[],'Q1',[4],[4,0,0,0,0,0],0,true),result(t,[],'E1',[4],[5],0,true)];
 assert.deepEqual(tournamentView(t,matches).fixtures.slice(-4).map(f=>f.status),['tie-break','completed','waiting','waiting']);
 t=updateFixture(t,matches,'Q1',{tieWinnerId:'t1'});
 assert.equal(tournamentView(t,matches).fixtures.at(-2)?.teams[0]?.id,'t0');
});

test('parallel starts require distinct grounds and squads',()=>{
 const slot={date:'2026-12-30',time:'15:00'};
 const t=updateFixture(fixture(),[],'L1-1',slot);
 assert.throws(()=>updateFixture(t,[],'L1-2',{...slot,ground:' OVAL '}),/Venue/);
 assert.throws(()=>updateFixture(t,[],'L2-1',{...slot,ground:'West'}),/Squad/);
 assert.doesNotThrow(()=>updateFixture(t,[],'L1-2',{...slot,ground:'West'}));
});

test('semi-finals are 1 v 4 and 2 v 3, results carry through to the final only',()=>{
 const t=fixture('league-semis',5),matches:Match[]=[];
 for(const game of generateFixtures(t).filter(x=>x.stage==='league'))matches.push(result(t,matches,game.key,[4],[5],0,true));
 const before=tournamentView(t,matches);
 assert.equal(before.total,13);
 const [a,b,c,d]=before.table.map(r=>r.team.id);
 assert.deepEqual(before.fixtures.slice(-3,-1).map(f=>f.teams.map(x=>x?.id)),[[a,d],[b,c]]);
 matches.push(result(t,matches,'S1',[4],[5],0,true));
 assert.throws(()=>createFixtureMatch(t,matches,'F1',0,now));
 matches.push(result(t,matches,'S2',[4],[5],0,true));
 assert.deepEqual(tournamentView(t,matches).fixtures.at(-1)?.teams.map(x=>x?.id),[d,c]);
 matches.push(result(t,matches,'F1',[4],[5],0,true));
 assert.equal(tournamentView(t,matches).champion?.id,c);
 assert.deepEqual(tournamentView(t,matches).table,before.table);
 assert.throws(()=>validateTournament(fixture('league-semis',3)));
});
test('registered competition enforces roster size, unique XI, and prevents scoring for reserves',()=>{
 const t=fixture('league-semis',4);t.rules='eleven';t.playersPerSide=11;
 const roster=Array.from({length:16},(_,i)=>'Player '+i);
 for(const n of [10,11,15,16]){
  t.teams.forEach(team=>team.players=roster.slice(0,n));
  if(n===10||n===16)assert.throws(()=>validateTournament(t));else validateTournament(t);
 }
 t.teams.forEach(team=>team.players=roster.slice(0,15));
 assert.throws(()=>createFixtureMatch(t,[],'L1-1',0,now,undefined,{t0:roster.slice(0,10)}));
 const m=createFixtureMatch(t,[],'L1-1',0,now,undefined,{t0:roster.slice(1,12)});
 assert.equal(m.config.teams[0].players.length,11);
 assert.throws(()=>record(m,{type:'start',striker:'Player 0',nonStriker:'Player 1',bowler:'Player 2'}),/playing XI/);
 assert.doesNotThrow(()=>record(m,{type:'start',striker:'Player 11',nonStriker:'Player 1',bowler:'Player 2'}));
});
test('walkovers preserve previous results and do not fabricate balls for NRR',()=>{
 const t=fixture('league',4),matches=[result(t,[],'L1-1',[4],[5],0,true)];
 t.excluded=['t0'];
 const view=tournamentView(t,matches);
 assert.equal(view.table.at(-1)?.team.id,'t0');
 assert.equal(view.table.at(-1)?.ballsFor,6);
 assert.equal(view.fixtures.filter(f=>f.reason?.startsWith('Walkover')).length,2);
 assert.equal(view.table.find(r=>r.team.id==='t1')?.points,2);
 assert.equal(view.table.find(r=>r.team.id==='t1')?.nrr,null);
});

test('offline controls resume without a reason and stop scoring permanently after cancellation',async()=>{
 const {changeCompetition}=await import('./controls.ts');
 const t=fixture(),match=createFixtureMatch(t,[],'L1-1',0,now);
 const paused=changeCompetition(t,tournamentView(t,[match]),{kind:'pause',reason:'Rain delay'});
 assert.ok(fixtureAccess([paused],[match],match.config.id).blocked);
 const resume={kind:'resume' as const,reason:undefined};
 const active=changeCompetition(paused,tournamentView(paused,[match]),resume);
 assert.equal(active.history?.at(-1)?.reason,'');
 assert.equal(fixtureAccess([active],[match],match.config.id).blocked,false);
 const stopped=changeCompetition(active,tournamentView(active,[match]),{kind:'cancel',reason:'Flooding'});
 assert.throws(()=>changeCompetition(stopped,tournamentView(stopped,[match]),resume));
 assert.ok(fixtureAccess([stopped],[match],match.config.id).blocked);
});

test('playoffs do not leave the loser of a bye pending forever',()=>{
 const t=fixture('league-playoffs');
 t.excluded=['t0','t1','t2'];
 const v=tournamentView(t,[]);
 assert.equal(v.finished,true);
 assert.equal(v.champion?.id,'t3');
});

test('every format progresses through real scoring, including all 63 matches in both large draws',()=>{
 for(const [format,count,total] of [
  ['group-knockout',32,63],['knockout',64,63],['league',4,6],['double-round-robin',4,12],
  ['league-semis',4,9],['league-playoffs',4,10],['league-final',4,7]
 ] as const){
  const t=fixture(format,count),matches:Match[]=[];
  validateTournament(t);
  for(let n=0;n<total;n++){
   const view=tournamentView(t,matches,false);
   const f=view.fixtures.find(x=>x.status==='ready');
   assert.ok(f,format+' stalled at '+n);
   assert.notEqual(f.teams[0]?.id,f.teams[1]?.id);
   if(format==='group-knockout'&&n===48){
    assert.equal(f.teams[0]?.id,view.table.find(row=>view.fixtures.some(x=>x.group===0&&x.teams.includes(row.team)))?.team.id);
    assert.equal(f.teams[1]?.id,view.table.filter(row=>view.fixtures.some(x=>x.group===1&&x.teams.includes(row.team)))[1]?.team.id);
   }
   matches.push(result(t,matches,f.key,[0,0,0,0,0,0],[1]));
  }
  const final=tournamentView(t,matches);
  assert.equal(final.finished,true,format);
  assert.equal(final.completed,total);
  assert.ok(final.champion);
  if(format!=='league'&&format!=='double-round-robin')assert.equal(final.champion.id,final.fixtures.at(-1)?.winnerId);
 }
});

test('manual schedule locks survive reload and require a separate unlock',()=>{
 const cup=fixture(),key=generateFixtures(cup)[0].key;
 assert.throws(()=>updateFixture(cup,[],key,{locked:true}),/date and time/);
 const saved=updateFixture(cup,[],key,{date:'2027-02-02',time:'09:00',locked:true});
 const loaded=JSON.parse(JSON.stringify(saved));
 assert.throws(()=>updateFixture(loaded,[],key,{time:'10:00',locked:undefined}),/Unlock/);
 const unlocked=updateFixture(loaded,[],key,{locked:undefined});
 assert.equal(updateFixture(unlocked,[],key,{time:'10:00'}).edits[key].time,'10:00');
});

test('custom draw is a complete permutation and cannot disturb locked games',async()=>{
 const {changeCompetition}=await import('./controls.ts');
 const cup=fixture('knockout'),order=['t1','t2','t0','t3'];
 const draw=(t:Tournament,ids=order)=>changeCompetition(t,tournamentView(t,[],false),{kind:'redraw',order:ids});
 const next=draw(cup);
 assert.deepEqual(next.teams.map(x=>x.id),order);
 assert.deepEqual(generateFixtures(next)[0].a,{teamId:'t1'});
 assert.throws(()=>draw(cup,['t0','t1','t1','t3']));
 assert.throws(()=>draw(cup,['t0','t1','t2','other']));
 assert.throws(()=>draw(updateFixture(cup,[],generateFixtures(cup)[0].key,{date:'2027-01-01',time:'09:00',locked:true})));
});

test('fixture duration persists, must be valid and cannot change while locked',()=>{
 const t=fixture(),key=generateFixtures(t)[0].key;
 const updated=updateFixture(t,[],key,{durationMinutes:180,date:'2027-01-10',time:'09:00',locked:true});
 assert.equal(tournamentView(updated,[],false).fixtures[0].edit.durationMinutes,180);
 assert.throws(()=>updateFixture(updated,[],key,{durationMinutes:60}),/Unlock/);
 assert.throws(()=>updateFixture(t,[],key,{durationMinutes:0}));
});
