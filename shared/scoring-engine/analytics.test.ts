import {test} from 'node:test';
import assert from 'node:assert/strict';
import {append,derive,undo,type Match,type Command} from './index.ts';
import {analyzeInnings,chaseStats,localPlayerCareer,teamHistory,wormSeries} from './analytics.ts';
let seq=0;
const add=(m:Match,c:Command)=>append(m,c,String(++seq),'2026-12-20');
const fresh=(overs=2,playersPerSide=4):Match=>({config:{id:'m',teams:[{id:'a',name:'Royal XI',players:[]},{id:'b',name:'Thunder XI',players:[]}],overs,playersPerSide,battingFirst:0,ground:'',createdAt:'2026-12-20'},events:[]});
const start=(m=fresh())=>add(m,{type:'start',striker:'Arun',nonStriker:'Pranav',bowler:'Iqbal'});
const send=(m:Match,runs:number)=>add(m,{type:'delivery',runs});
test('over history includes extras without consuming a legal-ball number, and cumulative scores match',()=>{
 let m=start();m=add(m,{type:'delivery',runs:0,extra:'wide'});m=send(m,4);m=add(m,{type:'delivery',runs:2,extra:'no-ball'});m=send(m,1);m=send(m,6);m=send(m,0);m=add(m,{type:'delivery',runs:2,extra:'bye'});m=send(m,1);
 let i=derive(m).innings[0],a=analyzeInnings(i);assert.equal(i.runs,18);assert.equal(a.overs[0].legalBalls,6);assert.deepEqual(a.overs[0].deliveries.map(d=>d.label),['Wd','4','2Nb','1','6','0','2B','1']);assert.deepEqual(a.overs[0].deliveries.map(d=>d.ball),[1,1,2,2,3,4,5,6]);assert.equal(a.dots,1);assert.equal(a.fours,1);assert.equal(a.sixes,1);
 m=add(m,{type:'new-bowler',name:'Dev'});m=send(m,2);i=derive(m).innings[0];a=analyzeInnings(i);assert.equal(a.overs[1].over,2);assert.equal(a.overs[1].total,20);assert.equal(a.overs[1].bowler,'Dev');assert.equal(a.overs[1].complete,false);assert.equal(a.overs.reduce((v,o)=>v+o.runs,0),i.runs);
});
test('wicket closes partnership, odd strike rotations keep the same pairing, fall of wicket is correct',()=>{
 let m=start();m=send(m,1);m=send(m,4);m=add(m,{type:'delivery',runs:0,dismissal:'run-out'});m=add(m,{type:'new-batter',name:'Karthik'});m=send(m,2);
 const i=derive(m).innings[0],a=analyzeInnings(i);assert.deepEqual(a.partnerships.map(p=>[p.runs,p.balls,p.ended]),[[5,3,true],[2,1,false]]);assert.deepEqual(a.falls,[{wicket:1,score:5,overs:'0.3',batter:'Pranav',dismissal:'run-out'}]);assert.equal(a.dots,1);
});
test('undo removes derived history and does not change stored events',()=>{
 const m=send(send(start(),4),6);const before=derive(m).innings[0];const after=derive(undo(m)).innings[0];assert.equal(before.history.length,2);assert.equal(after.history.length,1);assert.equal(analyzeInnings(after).overs[0].runs,4);assert.equal(m.events.length,3);
});
test('second innings independently restarts over numbers; chase rate changes and completed result is correct',()=>{
 let m=start(fresh(1));for(const n of [1,1,1,1,1,1])m=send(m,n);m=add(m,{type:'start',striker:'Dev',nonStriker:'Iqbal',bowler:'Arun'});m=send(m,4);
 let state=derive(m);assert.equal(state.innings[1].history[0].over,1);assert.deepEqual(chaseStats(state.target!,state.innings[1],1),{remaining:3,ballsLeft:5,requiredRate:3.6});m=send(m,4);state=derive(m);assert.equal(state.phase,'completed');assert.equal(chaseStats(state.target!,state.innings[1],1).requiredRate,0);
 const hist=teamHistory([m,start(fresh(1))],'a');assert.equal(hist.completed,1);assert.equal(hist.losses,1);assert.equal(hist.players.find(p=>p.name==='Arun')?.matches,1);assert.equal(teamHistory([m],'other').completed,0);
});
test('localPlayerCareer aggregates completed local matches (including chase-only) case-insensitively',()=>{
 const chase:Match={config:{id:'c1',teams:[{id:'a',name:'Royal XI',players:['Dhushyandh']},{id:'b',name:'Opp',players:['Bowler']}],overs:1,playersPerSide:3,battingFirst:0,ground:'',createdAt:'2026-12-21',initialTarget:8},events:[]};
 let m=add(chase,{type:'start',striker:'dhushyandh',nonStriker:'Partner',bowler:'Bowler'});
 m=add(m,{type:'delivery',runs:4});
 m=add(m,{type:'delivery',runs:4});
 const career=localPlayerCareer([m,start(fresh(1))],'Dhushyandh');
 assert.equal(career.matches,1);
 assert.equal(career.wins,1);
 assert.equal(career.runs,8);
 assert.equal(career.balls,2);
 assert.equal(career.fours,2);
 assert.equal(career.highScore,8);
 assert.equal(career.recent.length,1);
});
test('wormSeries produces cumulative over points and wicket markers',()=>{
 let m=start(fresh(2));
 m=send(m,4);m=send(m,2);m=add(m,{type:'delivery',runs:1,dismissal:'run-out'});m=add(m,{type:'new-batter',name:'Kiran'});
 m=send(m,0);m=send(m,1);m=send(m,4);
 const w=wormSeries(derive(m).innings[0]);
 assert.equal(w.points[0].runs,0);
 assert.equal(w.wickets.length,1);
 assert.equal(w.wickets[0].runs,7);
 assert.equal(w.points.at(-1)?.runs,12);
 assert.equal(w.endOver,1);
});

test('analytics keeps all completed matches while profile shows five',()=>{
 const base:Match={config:{id:'cup',teams:[{id:'a',name:'Royal XI',players:['Dhushyandh']},{id:'b',name:'Opp',players:['Bowler']}],overs:1,playersPerSide:3,battingFirst:0,ground:'',createdAt:'2026-12-21',initialTarget:4},events:[]};
 const finished=add(add(base,{type:'start',striker:'Dhushyandh',nonStriker:'Partner',bowler:'Bowler'}),{type:'delivery',runs:4});
 const career=localPlayerCareer(Array.from({length:18},(_,i)=>({...finished,config:{...finished.config,id:'m'+i}})),'Dhushyandh');
 assert.equal(career.history.length,18);
 assert.equal(career.recent.length,5);
 assert.equal(career.notOuts,18);
});
