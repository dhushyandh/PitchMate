import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recentMatches} from '../src/lib/recent.ts';
import type {Match} from '../../shared/scoring-engine/index.ts';
test('a resumed match moves ahead of a newer fixture without changing stored order',()=>{
 const make=(id:string,createdAt:string):Match=>({config:{id,createdAt,teams:[{id:'a',name:'A',players:[]},{id:'b',name:'B',players:[]}],ground:'',battingFirst:0,overs:2,playersPerSide:4},events:[]});
 const matches=[make('new','2026-09-05'),make('old','2026-09-01')];
 matches[1].events.push({type:'start',striker:'Raj',nonStriker:'Sai',bowler:'Tej',at:'2026-09-06',id:'1'});
 assert.equal(recentMatches(matches)[0].config.id,'old');
 assert.equal(matches[0].config.id,'new');
});
