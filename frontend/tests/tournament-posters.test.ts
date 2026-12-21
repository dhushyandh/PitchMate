import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tournamentView,type Tournament} from '../../shared/tournament/index.ts';
import {leadersFor,posterKinds,tablePages} from '../src/lib/tournament-posters.ts';
import type {TournamentPosterSource} from '../../shared/live-tournament/types.ts';
test('all 16 squads are included in paginated points table without fabricated awards',()=>{
 const t:Tournament={id:'cup',name:'Cup',format:'league',teams:Array.from({length:16},(_,n)=>({id:'t'+n,name:'Team '+n,players:[]})),overs:6,playersPerSide:11,ground:'',createdAt:'now',edits:{}};
 const v=tournamentView(t,[]),source:TournamentPosterSource={name:t.name,format:t.format,completed:v.completed,total:v.total,finished:v.finished,table:v.table,leaders:v.leaders,origin:'offline'};
 const pages=tablePages(v.table);assert.equal(pages.length,2);assert.deepEqual(pages.flat(),v.table);assert.deepEqual(posterKinds(source),['table']);
});
test('leader cards use real nonzero recorded performances; champions only after completion',()=>{
 const team={id:'a',name:'Kings',players:[]},source:TournamentPosterSource={name:'Cup',format:'knockout',completed:1,total:2,finished:false,champion:team,table:[],origin:'online',leaders:[{key:'1',team,name:'Arun',matches:1,runs:20,balls:10,highScore:20,fours:2,sixes:1,wickets:0,bowledBalls:0,conceded:0,batted:true,bowled:false},{key:'2',team,name:'Bala',matches:1,runs:0,balls:1,highScore:0,fours:0,sixes:0,wickets:2,bowledBalls:6,conceded:3,batted:true,bowled:true}]};
 assert.deepEqual(posterKinds(source),['runs','wickets']);assert.equal(leadersFor(source,'runs')[0].name,'Arun');assert.equal(leadersFor(source,'wickets')[0].name,'Bala');assert.deepEqual(posterKinds({...source,finished:true}),['champion','runs','wickets']);
});
