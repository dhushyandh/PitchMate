import {test} from 'node:test';
import assert from 'node:assert/strict';
import {append,derive,type Match,type Command} from '../../shared/scoring-engine/index.ts';
import {analyzeInnings} from '../../shared/scoring-engine/analytics.ts';
import {tempo} from '../src/lib/tempo.ts';

function overs(...commands:Command[]){
 let match:Match={config:{id:'a',teams:[{id:'x',name:'Kings',players:[]},{id:'y',name:'Royals',players:[]}],overs:10,playersPerSide:11,battingFirst:0,ground:'',createdAt:'2026-12-23'},events:[]};
 match=append(match,{type:'start',striker:'Arun',nonStriker:'Jai',bowler:'Hari'},'1','2026-12-23');
 for(const command of commands) match=append(match,command,String(match.events.length+1),'2026-12-23');
 return analyzeInnings(derive(match).innings[0]).overs;
}
test('no-ball boundaries separate the penalty, byes and wides are extras',()=>{
 const t=tempo(overs({type:'delivery',extra:'no-ball',runs:6},{type:'delivery',extra:'wide',runs:1},{type:'delivery',extra:'bye',runs:4},{type:'delivery',runs:0},{type:'delivery',runs:2}));
 assert.deepEqual(t,{runs:15,balls:3,dots:1,wickets:0,fours:0,sixes:1,extras:7,other:2,boundaryShare:40,dotShare:33});
});
test('no legal deliveries or runs have undefined percentages',()=>{
 assert.equal(tempo([]).boundaryShare,null);
 assert.equal(tempo(overs({type:'delivery',extra:'wide',runs:0})).dotShare,null);
});
test('partial over filters do not count earlier runs or balls',()=>{
 const a=overs(...Array(6).fill({type:'delivery',runs:1}),{type:'new-bowler',name:'Ravi'},{type:'delivery',runs:0,dismissal:'bowled'});
 const last=tempo(a.slice(-1));
 assert.equal(last.runs,0);
 assert.equal(last.balls,1);
 assert.equal(last.dotShare,100);
 assert.equal(last.wickets,1);
});
