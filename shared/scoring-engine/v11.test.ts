import {test} from 'node:test';
import assert from 'node:assert/strict';
import {append,derive,undo,winnerSide,recordedTotal,type Match,type Command} from './index.ts';
import {localPlayerCareer,teamHistory} from './analytics.ts';

let counter=0;
const add=(m:Match,c:Command)=>append(m,c,'e'+(++counter),new Date().toISOString());
const base=(extra:Partial<Match['config']>={}):Match=>({config:{id:'m',teams:[{id:'ours',name:'Our XI',players:['Dhushyandh','Arun']},{id:'opp',name:'Rivals',players:['Dhushyandh','Bowler']}],overs:1,playersPerSide:3,battingFirst:0,ground:'',createdAt:'2026-12-21',...extra},events:[]});
const start=(m=base())=>add(m,{type:'start',striker:'Dhushyandh',nonStriker:'Arun',bowler:'Bowler'});
const delivery=(m:Match,runs:number)=>add(m,{type:'delivery',runs});
test('explicit run-out always dismisses chosen player at odd/even runs and preserves prior state',()=>{
 for(const runs of [0,1,2,3,4,5,6])for(const name of ['Dhushyandh','Arun']){
  const m=start(),before=derive(m);
  const next=add(m,{type:'delivery',runs,dismissal:'run-out',dismissedBatter:name});
  const i=derive(next).innings[0];
  assert.equal(i.history[0].outBatterName,name);
  assert.equal(i.batters.find(b=>b.name===name)?.dismissal,'run-out');
  assert.equal(i.runs,runs);assert.equal(i.wickets,1);assert.equal(i.bowlers[0].wickets,0);
  assert.equal(i.batters[0].fours,0);assert.equal(i.batters[0].sixes,0);
  assert.equal(before.innings[0].runs,0);assert.deepEqual(derive(undo(next)),before);
  // Fresh replay must match cached incremental application.
  assert.deepEqual(derive({config:{...next.config},events:next.events.map(e=>({...e}))}),derive(next));
 }
});
test('run-out crossing and final ball rotate the vacancy, not the wrong player',()=>{
 let m=start(base({overs:2}));for(let n=0;n<5;n++)m=delivery(m,0);
 m=add(m,{type:'delivery',runs:1,dismissal:'run-out',dismissedBatter:'Dhushyandh',crossed:true});
 const i=derive(m).innings[0];assert.equal(i.history.at(-1)?.outBatterName,'Dhushyandh');assert.equal(i.vacancy,'nonStriker');assert.equal(i.striker,'Arun');assert.equal(i.bowler,null);
});
test('explicit run-out off a wide or no-ball preserves extras and legal ball count',()=>{
 for(const extra of ['wide','no-ball','bye','leg-bye'] as const){
  const m=add(start(),{type:'delivery',runs:1,extra,dismissal:'run-out',dismissedBatter:'Arun'});
  const i=derive(m).innings[0];assert.equal(i.history[0].outBatterName,'Arun');assert.equal(i.wickets,1);assert.equal(i.bowlers[0].wickets,0);
  assert.equal(i.balls,extra==='wide'||extra==='no-ball'?0:1);
  assert.equal(i.runs,extra==='wide'||extra==='no-ball'?2:1);
 }
});
test('winning completed runs cannot record a new run-out',()=>{
 const m=start(base({initialTarget:1}));
 assert.throws(()=>add(m,{type:'delivery',runs:1,dismissal:'run-out',dismissedBatter:'Dhushyandh'}),/Winning runs/);
 assert.equal(derive(delivery(m,1)).phase,'completed');
});
test('first batting innings records opponent total later, without fabricated deliveries',()=>{
 let m=start(base({battingOnly:true}));for(let n=0;n<6;n++)m=delivery(m,2);
 const atBreak=derive(m);assert.equal(atBreak.phase,'innings-break');assert.equal(atBreak.target,13);
 assert.throws(()=>add(m,{type:'start',striker:'A',nonStriker:'B',bowler:'C'}),/cannot be started/);
 for(const total of [8,12,13]){
  const final=add(m,{type:'record-opponent',runs:total}),s=derive(final);
  assert.equal(s.phase,'completed');assert.equal(s.innings.length,1);assert.equal(recordedTotal(s,m.config,1),total);
  assert.equal(winnerSide(s,m.config),total<12?0:total===12?null:1);
  assert.deepEqual(derive(undo(final)),atBreak);
 }
});
test('local career links by squad ID and alias, never the same name on another squad',()=>{
 let m=start(base({initialTarget:5}));m=delivery(m,5);
 const other={...m,config:{...m.config,id:'another',teams:[{...m.config.teams[0],id:'unlinked'},m.config.teams[1]] as Match['config']['teams']}};
 const linked=localPlayerCareer([m,other],'New profile name',[{teamId:'ours',names:['Dhushyandh']}]);
 assert.equal(linked.matches,1);assert.equal(linked.runs,5);assert.equal(linked.wins,1);
 assert.equal(localPlayerCareer([m,other],'Dhushyandh').matches,2);
 assert.equal(teamHistory([m],'opp').losses,1);
});
