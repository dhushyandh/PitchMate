import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createInbox,type InboxState} from '../src/lib/inbox-store.ts';

test('offline reads survive reopening, retry and do not acknowledge new arrivals',async()=>{
 type Row={id:string;read:boolean};
 let disk:InboxState<Row>|null=null;
 let offline=false;
 const rows=[{id:'a',read:false},{id:'b',read:false}];
 const sent:string[]=[];
 const open=()=>createInbox<Row>({
  read:async()=>disk,save:async s=>{disk=s},
  fetchRows:async()=>rows,acknowledge:async ids=>{if(offline)throw Error('offline');sent.push(...ids)}
 });
 const first=open();
 await first.sync();
 offline=true;
 await Promise.all([first.mark('a'),first.mark('b')]);
 await assert.rejects(first.sync(),/offline/);
 const next=open();
 assert.deepEqual((await next.cached()).map(x=>x.read),[true,true]);
 rows.push({id:'c',read:false});
 offline=false;
 assert.deepEqual((await next.sync()).map(x=>x.read),[true,true,false]);
 await next.sync();
 assert.deepEqual(sent,['a','b']);
});
