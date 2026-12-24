import {test} from 'node:test';
import assert from 'node:assert/strict';
import {watchSession} from '../src/lib/session-start.ts';
import {setTimeout as wait} from 'node:timers/promises';

test('a stalled startup unlocks sign-in and a late stale read cannot replace a new login', async()=>{
  let receive!:(v:string)=>void,resolve!:(v:string)=>void;
  const pending=new Promise<string>(r=>{resolve=r});
  let ready=false;
  const seen:string[]=[];
  const stop=watchSession(()=>pending,fn=>{receive=fn;return ()=>{}},s=>seen.push(s),()=>{ready=true},5);
  await wait(20);
  assert.ok(ready);
  receive('new');
  resolve('old');
  await wait(0);
  stop();
  receive('ignored');
  assert.deepEqual(seen,['new']);
});
