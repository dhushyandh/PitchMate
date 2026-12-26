import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeData, type TournamentDraft } from '../src/lib/local-data.ts';
import {
  assignedFixtures, prepareGuestLink, linkGuestTournament, authorizeTournamentChanges, canEditLocalMatch, canOrganizeLocal, draftFor, writeDraft,
} from '../src/lib/tournament-access.ts';
import { createFixtureMatch, generateFixtures, type Tournament } from '../../shared/tournament/index.ts';
import type { LiveTournamentDetail } from '../../shared/live-tournament/types.ts';

const cup: Tournament = {
  id:'winter-cup', name:'Winter Cup', format:'league', teams:[
    { id:'a', name:'A', players:['A1','A2'] }, { id:'b', name:'B', players:['B1','B2'] },
  ], overs:2, playersPerSide:2, ground:'Oval', createdAt:'2026-12-21', edits:{},
};
const empty = normalizeData({});
const saved = authorizeTournamentChanges(empty, {...empty, tournaments:[cup]}, 'creator');
const match = createFixtureMatch(cup, [], generateFixtures(cup)[0].key, 0, 'now');

test('only the creator can edit, archive or score on a shared device', () => {
  const scored = authorizeTournamentChanges(saved, {...saved,matches:[match]}, 'creator');
  const archived = {...scored,tournaments:[{...cup,archived:true as const}]};
  assert.equal(canOrganizeLocal(scored,cup.id,'creator'),true);
  assert.equal(canEditLocalMatch(scored,match.config.id,'creator'),true);
  assert.doesNotThrow(()=>authorizeTournamentChanges(scored,archived,'creator'));
  for (const other of ['another',null,undefined]) {
    assert.equal(canOrganizeLocal(scored,cup.id,other),false);
    assert.equal(canEditLocalMatch(scored,match.config.id,other),false);
    assert.throws(()=>authorizeTournamentChanges(scored,archived,other),/creator/);
    assert.throws(()=>authorizeTournamentChanges(scored,{...scored,matches:[{...match}]},other),/creator/);
    assert.throws(()=>authorizeTournamentChanges(scored,{...scored,matches:[]},other),/creator/);
    assert.throws(()=>authorizeTournamentChanges(scored,{...scored,tournamentOwners:{[cup.id]:'another'}},other),/creator/);
    assert.equal(canEditLocalMatch(scored,'standalone',other),true);
  }
  assert.equal(canOrganizeLocal(scored,'unknown',null),false);
  assert.equal(canEditLocalMatch(empty,match.config.id,null),false);
});

test('guest events remain local and an unrelated login never acquires organizer rights', () => {
  const guest = authorizeTournamentChanges(empty,{...empty,tournaments:[cup]},null);
  assert.equal(canOrganizeLocal(guest,cup.id,null),true);
  assert.equal(canOrganizeLocal(guest,cup.id,'other'),false);
  const legacy = normalizeData({tournaments:[cup]});
  assert.equal(canOrganizeLocal(legacy,cup.id,'other'),false);
  assert.equal(canOrganizeLocal(legacy,cup.id,null),true);
  const backed = {...legacy,backup:{...legacy.backup,ownerId:'linked',markers:{
    ['tournament:'+cup.id]:{version:1,dirty:false}
  }}};
  assert.equal(canOrganizeLocal(backed,cup.id,'linked'),true);
  assert.equal(canOrganizeLocal(backed,cup.id,'other'),false);
  assert.equal(canOrganizeLocal(backed,cup.id,null),false);
  assert.throws(()=>authorizeTournamentChanges(empty,{...empty,tournaments:[cup]},undefined));
});

test('guest linking is explicit, expires and cannot transfer an existing creator’s event', () => {
  const other = {...cup,id:'other-cup'};
  const guest = authorizeTournamentChanges(empty,{...empty,tournaments:[cup,other]},null);
  const request = prepareGuestLink(guest,cup.id,null);
  assert.throws(()=>prepareGuestLink(guest,cup.id,'someone'));
  assert.throws(()=>prepareGuestLink(saved,cup.id,null));
  assert.throws(()=>linkGuestTournament(saved,request,'someone'));
  assert.throws(()=>linkGuestTournament(guest,{...request,expiresAt:0},'someone'));
  assert.throws(()=>linkGuestTournament(guest,{...request,createdAt:'stale'},'someone'));
  const linked = linkGuestTournament(guest,request,'alice');
  assert.equal(canOrganizeLocal(linked,cup.id,'alice'),true);
  assert.equal(canOrganizeLocal(linked,cup.id,null),false);
  assert.equal(canOrganizeLocal(linked,other.id,null),true);
  assert.throws(()=>linkGuestTournament(linked,request,'bob'));
});

test('switching accounts cannot resume or overwrite another user’s tournament draft', () => {
  const draft: TournamentDraft = {
    name:'Draft',step:0,format:'league',overs:'6',ground:'',selected:[],roster:'',quick:'',
    open:false,manual:false,deadline:'',
  };
  const guest = writeDraft(empty,null,draft);
  const a = writeDraft(guest,'A',{...draft,name:'A draft'});
  assert.equal(draftFor(a,'B'),undefined);
  assert.equal(draftFor(a,undefined),undefined);
  const b = writeDraft(a,'B',{...draft,name:'B draft'});
  const done = writeDraft(b,'B');
  assert.equal(draftFor(done,'B'),undefined);
  assert.equal(draftFor(done,'A')?.name,'A draft');
  assert.equal(draftFor(done,null)?.name,'Draft');
});

test('scorers only see their assignments, including paused fixtures and older API responses', () => {
  const d = {role:'scorer',fixtures:[
    {key:'mine',assignedToMe:true,canScore:false},
    {key:'other',assigned:true,assignedToMe:false,canScore:false},
    {key:'legacy',canScore:true},
    {key:'unassigned',canScore:false},
  ]} as LiveTournamentDetail;
  assert.deepEqual(assignedFixtures(d).map(f=>f.key),['mine','legacy']);
  assert.deepEqual(assignedFixtures({...d,role:'owner'}),[]);
});

test('clearing data preserves tournaments, fixtures and drafts held by other organizers',async()=>{
 const {clearRecords}=await import('../src/lib/clear-records.ts');
 const other={...cup,id:'other'};
 const fixture=createFixtureMatch(other,[],generateFixtures(other)[0].key,0,'now');
 const draft:TournamentDraft={name:'Draft',step:0,format:'league',overs:'6',ground:'',selected:[],roster:'',quick:'',open:false,manual:false,deadline:''};
 const data={...saved,tournaments:[cup,other],matches:[match,fixture],
  tournamentOwners:{[cup.id]:'creator',other:'second'},tournamentDrafts:{creator:draft,second:draft}};
 const after=authorizeTournamentChanges(data,clearRecords(data,'creator'),'creator');
 assert.deepEqual(after.tournaments,[other]);
 assert.deepEqual(after.matches,[fixture]);
 assert.equal(draftFor(after,'creator'),undefined);
 assert.deepEqual(draftFor(after,'second'),draft);
 assert.equal(canOrganizeLocal(after,other.id,'second'),true);
});
