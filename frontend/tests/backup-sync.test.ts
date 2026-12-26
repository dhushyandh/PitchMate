import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeData,type Data} from '../src/lib/local-data.ts';
import {enableBackup,markLocalChanges,recordAt,acknowledge,importRemote,pendingCount} from '../src/lib/backup-state.ts';
import {syncBackups,resolveBackup,type BackupTransport,type SyncAccess} from '../src/lib/backup-sync.ts';
import {sameBackup,type BackupItem,type BackupRecord} from '../../shared/backup/types.ts';
import {append,derive,type Match} from '../../shared/scoring-engine/index.ts';

const owner='A';
const base:Match={config:{id:'m',teams:[{id:'a',name:'Kings',players:['Arun','Mani']},{id:'b',name:'XI',players:[]}],overs:2,playersPerSide:3,battingFirst:0,ground:'',createdAt:'2026-12-21'},events:[]};
const started=append(base,{type:'start',striker:'Arun',nonStriker:'Mani',bowler:'Bala'},'start','2026-12-21');
function store(initial:Data){
 let data=initial,active=true;
 const access:SyncAccess={get:()=>data,commit:async fn=>{data=fn(data)},active:()=>active};
 return {access,get:()=>data,edit:(fn:(d:Data)=>Data)=>{data=markLocalChanges(data,fn(data))},deactivate:()=>{active=false}};
}
function cloud(){
 const items=new Map<string,BackupItem>();
 const transport:BackupTransport={
  async list(after){const heads=[...items.values()].filter(x=>!after||x.key>after).sort((a,b)=>a.key.localeCompare(b.key)).map(({key,version,updatedAt})=>({key,version,updatedAt}));return {items:heads.slice(0,50),next:heads.length>50?heads[49].key:null}},
  async read(key){const item=items.get(key);if(!item)throw Error('Missing record');return structuredClone(item)},
  async put(key,record,version){const prev=items.get(key);if(prev&&sameBackup(prev.record,record))return structuredClone(prev);if((prev?.version??0)!==version)throw Object.assign(Error('Conflict'),{status:409});const item={key,record:structuredClone(record),version:version+1,updatedAt:'2026-12-21'};items.set(key,item);return structuredClone(item)}
 };
 return {transport,items};
}
test('backup is consent-gated and locked to the original account; legacy local changes do not upload',async()=>{
 const original=normalizeData({matches:[started]});
 assert.equal(original.backup.enabled,false);
 const c=cloud(),d=store(original);
 await syncBackups(owner,c.transport,d.access);assert.equal(c.items.size,0);
 const enabled=enableBackup(original,owner);assert.throws(()=>enableBackup(enabled,'B'),/another account/);
 assert.equal(pendingCount(enabled),1);
});
test('recover local scorecards, squads and identity after reinstall without duplicating records',async()=>{
 const c=cloud(),phone=store(enableBackup(normalizeData({matches:[started],teams:[base.config.teams[0]],playerLinks:[{teamId:'a',names:['Arun']}],sharedMatches:[{id:'shared',teams:['A','B'],userId:owner}]}),owner));
 await syncBackups(owner,c.transport,phone.access);
 assert.equal(c.items.size,3);assert.equal(pendingCount(phone.get()),0);
 const other=store(enableBackup(normalizeData({}),owner));
 await syncBackups(owner,c.transport,other.access);
 assert.deepEqual(other.get().matches,[started]);assert.deepEqual(other.get().playerLinks,[{teamId:'a',names:['Arun']}]);assert.equal(other.get().sharedMatches.length,0);
 await syncBackups(owner,c.transport,other.access);assert.equal(other.get().matches.length,1);
});
test('upload acknowledgment cannot lose a ball saved while the request was in flight',async()=>{
 const c=cloud(),phone=store(enableBackup(normalizeData({matches:[started]}),owner));
 const sent=recordAt(phone.get(),'match:m')!;
 phone.edit(d=>({...d,matches:[append(started,{type:'delivery',runs:4},'ball1','2026-12-21')]}));
 const item=await c.transport.put('match:m',sent,0);
 await phone.access.commit(d=>acknowledge(d,owner,item,sent));
 assert.equal(phone.get().backup.markers['match:m'].dirty,true);
 assert.equal(phone.get().backup.markers['match:m'].version,1);
 assert.equal(derive(phone.get().matches[0]).innings[0].runs,4);
 await syncBackups(owner,c.transport,phone.access);
 assert.equal(phone.get().backup.markers['match:m'].dirty,false);
 assert.equal((c.items.get('match:m')!.record as Extract<BackupRecord,{kind:'match'}>).match.events.length,2);
});
test('divergent offline edits produce a conflict instead of dropping runs; explicit choice resolves it',async()=>{
 const c=cloud(),a=store(enableBackup(normalizeData({matches:[started]}),owner));
 await syncBackups(owner,c.transport,a.access);
 const b=store(enableBackup(normalizeData({}),owner));await syncBackups(owner,c.transport,b.access);
 a.edit(d=>({...d,matches:[append(d.matches[0],{type:'delivery',runs:4},'a','now')]}));
 b.edit(d=>({...d,matches:[append(d.matches[0],{type:'delivery',runs:2},'b','now')]}));
 await syncBackups(owner,c.transport,a.access);
 const report=await syncBackups(owner,c.transport,b.access);
 assert.equal(report.conflicts.length,1);assert.equal(derive(b.get().matches[0]).innings[0].runs,2);
 await resolveBackup(owner,report.conflicts[0],'cloud',c.transport,b.access);
 assert.equal(derive(b.get().matches[0]).innings[0].runs,4);assert.equal(pendingCount(b.get()),0);
});
test('remote restore cannot overwrite an event saved during its fetch or apply after signing out',async()=>{
 const c=cloud(),phone=store(enableBackup(normalizeData({matches:[started]}),owner));
 await syncBackups(owner,c.transport,phone.access);
 const observed=recordAt(phone.get(),'match:m')!,marker=phone.get().backup.markers['match:m'];
 const remote=await c.transport.put('match:m',{kind:'match',match:append(started,{type:'delivery',runs:6},'remote','now')},1);
 phone.edit(d=>({...d,matches:[append(d.matches[0],{type:'delivery',runs:1},'local','now')]}));
 await phone.access.commit(d=>importRemote(d,owner,remote,observed,marker));
 assert.equal(derive(phone.get().matches[0]).innings[0].runs,1);
 phone.deactivate();const report=await syncBackups(owner,c.transport,phone.access);assert.equal(report.transferred,0);
});
test('bounded batches rotate beyond first 30 records',async()=>{
 const c=cloud(),many=Array.from({length:64},(_,n)=>({id:'team'+n,name:'Local '+n,players:[]}));
 const phone=store(enableBackup(normalizeData({teams:many}),owner));
 const r=await syncBackups(owner,c.transport,phone.access);assert.equal(r.transferred,30);assert.equal(r.remaining,true);
 const r2=await syncBackups(owner,c.transport,phone.access,r.cursor);assert.equal(r2.transferred,30);
 await syncBackups(owner,c.transport,phone.access,r2.cursor);assert.equal(c.items.size,64);assert.equal(pendingCount(phone.get()),0);
});
test('tournament and linked match restore together; future fixture edits remain dirty until synced',async()=>{
 const {generateFixtures,createFixtureMatch,tournamentView,updateFixture}=await import('../../shared/tournament/index.ts');
 let t={id:'cup',name:'Cup',format:'league' as const,teams:base.config.teams,overs:2,playersPerSide:3,ground:'Oval',createdAt:'2026-12-21',edits:{}};
 const f=generateFixtures(t)[0],m=createFixtureMatch(t,[],f.key,0,'now'),c=cloud();
 const a=store(enableBackup(normalizeData({tournaments:[t],matches:[m],tournamentOwners:{cup:owner}}),owner));await syncBackups(owner,c.transport,a.access);assert.equal(c.items.size,2);
 const b=store(enableBackup(normalizeData({}),owner));await syncBackups(owner,c.transport,b.access);
 assert.equal(b.get().tournamentOwners?.cup,owner);
 // A guest, an unlinked legacy record and another account's event must
 // never become owned by this account just because backup was enabled.
 for(const tournamentOwners of [{cup:'different'},{cup:null},undefined]){
  const differentAccount=store(enableBackup(normalizeData({tournaments:[t],matches:[m],tournamentOwners}),owner));
  const other=cloud();
  await syncBackups(owner,other.transport,differentAccount.access);
  assert.equal(other.items.size,0);
  assert.equal(pendingCount(differentAccount.get()),0);
 }
 assert.equal(tournamentView(b.get().tournaments[0],b.get().matches).fixtures[0].match?.config.id,m.config.id);
 b.edit(d=>({...d,tournaments:[updateFixture(d.tournaments[0],d.matches,f.key,{date:'2026-12-22',noResult:true})]}));
 assert.equal(pendingCount(b.get()),1);await syncBackups(owner,c.transport,b.access);await syncBackups(owner,c.transport,a.access);
 assert.equal(tournamentView(a.get().tournaments[0],a.get().matches).fixtures[0].status,'no-result');
});

test('squad removal survives backup without deleting matches or linked career records',async()=>{
 const c=cloud(),team={...base.config.teams[0],captain:'Arun',keeper:'Mani'};
 const phone=store(enableBackup(normalizeData({teams:[team],matches:[started],playerLinks:[{teamId:team.id,names:['Arun']}]}),owner));
 const other=store(enableBackup(normalizeData({}),owner));
 await syncBackups(owner,c.transport,phone.access);
 await syncBackups(owner,c.transport,other.access);
 assert.deepEqual(other.get().teams[0],team);
 phone.edit(d=>({...d,teams:[],removedSquads:[{id:team.id,name:'Deleted squad',players:[],deleted:true}]}));
 await syncBackups(owner,c.transport,phone.access);
 await syncBackups(owner,c.transport,other.access);
 assert.equal(other.get().teams.length,0);
 assert.equal(other.get().matches.length,1);
 assert.equal(other.get().playerLinks.length,1);
 assert.deepEqual(other.get().matches[0].config.teams[0].players,team.players);
});

test('an incompatible cloud history is isolated before import and later matches still restore',async()=>{
 const c=cloud(),phone=store(enableBackup(normalizeData({}),owner));
 const bad={...base,config:{...base.config,id:'bad',overs:0}};
 await c.transport.put('match:bad',{kind:'match',match:bad},0);
 await c.transport.put('match:m',{kind:'match',match:started},0);
 const report=await syncBackups(owner,c.transport,phone.access);
 assert.deepEqual(report.errors,['match:bad']);
 assert.deepEqual(phone.get().matches,[started]);
 assert.equal(c.items.size,2);
});

test('an older cloud snapshot cannot roll back a confirmed boundary',async()=>{
 const c=cloud(),phone=store(enableBackup(normalizeData({matches:[started]}),owner));
 await syncBackups(owner,c.transport,phone.access);
 const old=c.items.get('match:m')!;
 phone.edit(d=>({...d,matches:[append(started,{type:'delivery',runs:4},'b','2026-12-21')]}));
 await syncBackups(owner,c.transport,phone.access);
 c.items.set(old.key,old);
 const report=await syncBackups(owner,c.transport,phone.access);
 assert.deepEqual(report.errors,['match:m']);
 assert.equal(phone.get().backup.markers['match:m'].version,2);
 assert.equal(derive(phone.get().matches[0]).innings[0].runs,4);
});

test('cyclic manifests abort before transfers and allow retry',async()=>{
 const c=cloud(),phone=store(enableBackup(normalizeData({matches:[started]}),owner));
 let pages=0;
 const list=async()=>{
  if(++pages>3)throw Error('loop');
  const key=pages%2?'match:a':'match:b';
  return {items:[{key,version:1,updatedAt:'today'}],next:key};
 };
 await assert.rejects(syncBackups(owner,{...c.transport,list},phone.access),/Invalid backup/);
 assert.equal(c.items.size,0);
 await syncBackups(owner,c.transport,phone.access);
 assert.equal(pendingCount(phone.get()),0);
});

test('lost or mismatched write responses keep edits pending until verified',async()=>{
 for(const lost of [true,false]){
  const c=cloud(),phone=store(enableBackup(normalizeData({matches:[started]}),owner));
  const put:BackupTransport['put']=async(...args)=>{
   const saved=await c.transport.put(...args);
   if(lost)throw Error('network disconnected');
   return {...saved,key:'match:wrong'};
  };
  const attempt=syncBackups(owner,{...c.transport,put},phone.access);
  if(lost)await assert.rejects(attempt,/disconnected/);
  else assert.deepEqual((await attempt).errors,['match:m']);
  assert.equal(pendingCount(phone.get()),1);
  await syncBackups(owner,c.transport,phone.access);
  assert.equal(pendingCount(phone.get()),0);
  assert.equal(c.items.get('match:m')?.version,1);
 }
});

test('conflict resolution stops when local scoring continues during the review',async()=>{
 const c=cloud(),phone=store(enableBackup(normalizeData({matches:[started]}),owner));
 const local=recordAt(phone.get(),'match:m')!;
 const remote=await c.transport.put('match:m',{kind:'match',match:base},0);
 const read=async()=>{
  phone.edit(d=>({...d,matches:[append(started,{type:'delivery',runs:6},'six','2026-12-21')]}));
  return remote;
 };
 await assert.rejects(resolveBackup(owner,{key:remote.key,local,cloud:remote},'local',{...c.transport,read},phone.access),/Local record changed/);
 assert.equal(c.items.get('match:m')!.version,1);
 assert.equal(derive(phone.get().matches[0]).innings[0].runs,6);
 assert.equal(pendingCount(phone.get()),1);
});
