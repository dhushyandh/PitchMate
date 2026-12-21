import {test} from 'node:test';
import assert from 'node:assert/strict';
import {commandSchema} from './schemas.ts';
test('new explicit run-out command accepted; local-only result submission rejected',()=>{
 assert.equal(commandSchema.safeParse({type:'delivery',runs:1,dismissal:'run-out',dismissedBatter:'Arun',crossed:true}).success,true);
 assert.equal(commandSchema.safeParse({type:'record-opponent',runs:80}).success,false);
});
