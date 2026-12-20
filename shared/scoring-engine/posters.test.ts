import assert from 'node:assert/strict';
import test from 'node:test';
import {derive,append,type Match,type Command,type MatchConfig,type ScoreState} from './index.ts';
import {playerPerformances,scorePages,statusOf,winnerOf,resultOf,performanceSummary,type PosterSource} from '../../frontend/src/lib/posters.ts';
const config:MatchConfig={id:'match',teams:[{id:'a',name:'Royal XI',players:[]},{id:'b',name:'Thunder XI',players:[]}],overs:1,playersPerSide:3,battingFirst:0,ground:'Test ground',createdAt:'2026-12-20T10:00:00Z'};
function fixture():Match{
 let match:Match={config,events:[]};
 const add=(command:Command)=>{match=append(match,command,String(match.events.length),'2026-12-20T10:00:00Z')};
 add({type:'start',striker:'Arun',nonStriker:'Dev',bowler:'Arun'});
 for(const runs of [4,4,0,0,0,0])add({type:'delivery',runs});
 add({type:'start',striker:'Arun',nonStriker:'Karthik',bowler:'Dev'});
 add({type:'delivery',runs:6});add({type:'delivery',runs:4});
 return match;
}
test('winner and result are derived, never guessed from selected template',()=>{
 const state=derive(fixture()),source:PosterSource={config,state,origin:'local'};
 assert.equal(winnerOf(source)?.name,'Thunder XI');
 assert.equal(resultOf(source),'Thunder XI won by 2 wickets');
 assert.equal(statusOf(source),'Final · Local match');
 assert.equal(statusOf({...source,origin:'shared',verified:false}),'Final · Awaiting verification');
 assert.equal(statusOf({...source,origin:'shared',verified:true}),'Verified final result');
 assert.equal(winnerOf({...source,state:{...state,phase:'scoring'}}),null);
});
test('same name on opposing sides stays distinct while batting and bowling merge by team',()=>{
 const players=playerPerformances(derive(fixture()));
 const aruns=players.filter(p=>p.name==='Arun');assert.equal(aruns.length,2);
 assert.equal(aruns.find(p=>p.side===0)?.bat?.runs,8);
 const a=aruns.find(p=>p.side===1)!;assert.equal(a.bat?.runs,10);assert.equal(a.bowl?.runs,8);
 assert.match(performanceSummary(a),/10 runs/);
});
test('full scorecard pagination preserves all recorded batter and bowler rows',()=>{
 const real=derive(fixture());
 const i=real.innings[0];
 const state:ScoreState={...real,innings:[{...i,batters:Array.from({length:30},(_,n)=>({name:'Bat '+n,runs:n,balls:n+1,fours:0,sixes:0})),bowlers:Array.from({length:30},(_,n)=>({name:'Bowl '+n,runs:n,balls:6,wickets:0}))},real.innings[1]]};
 const pages=scorePages(state);
 assert.ok(pages.every(p=>p.rows.length<=9));
 const first=pages.filter(p=>p.innings===0).flatMap(p=>p.rows);
 assert.equal(first.length,60);assert.deepEqual(first.map(r=>r.player.name),[...state.innings[0].batters,...state.innings[0].bowlers].map(p=>p.name));
 assert.equal(pages.filter(p=>p.innings===1).flatMap(p=>p.rows).length,real.innings[1].batters.length+real.innings[1].bowlers.length);
});
test('a tied result has no winner',()=>{
 const state=derive(fixture()); const tied={...state,innings:[state.innings[0],{...state.innings[1],runs:state.innings[0].runs}],result:'Match tied'};
 assert.equal(winnerOf({config,state:tied,origin:'local'}),null);
});
