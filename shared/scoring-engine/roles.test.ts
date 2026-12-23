import {test} from 'node:test';
import assert from 'node:assert/strict';
import {priority,type Roles} from '../cricket/order.ts';
test('selection ranks saved cricket roles with unknown players last',()=>{
 const roles:Roles={A:'Bowler',B:'Batter',C:'Wicket-keeper',D:'All-rounder'};
 const order=(mode:'batter'|'bowler')=>['A','B','C','D','E'].sort((a,b)=>priority(roles,a,mode)-priority(roles,b,mode));
 assert.deepEqual(order('batter'),['B','C','D','A','E']);
 assert.deepEqual(order('bowler'),['A','D','B','C','E']);
});
