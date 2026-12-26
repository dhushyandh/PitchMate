import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registrationSquad} from '../src/lib/registration-squad.ts';

const members = Array.from({length:15}, (_,i) => ({id:String(i), scoreName:'Player '+i, isOwner:i===0}));
const club = {id:'club',name:'Panthers',players:members.map(m=>m.scoreName),members,isOwner:true,isMember:true,captain:'Player 13',keeper:'Player 14'};
test('full roster is submitted with captain and keeper promoted into XI',()=>{
  assert.deepEqual(registrationSquad(club,15),['0','1','2','3','4','5','6','7','8','13','14','9','10','11','12']);
  const eleven = members.slice(4);
  assert.deepEqual(registrationSquad({...club,members:eleven},11),eleven.map(m=>m.id));
});
test('invalid squads fail without dropping players or substituting officials',()=>{
  assert.throws(()=>registrationSquad(club,14),/11–14/);
  assert.throws(()=>registrationSquad({...club,members:members.slice(5)},15),/11–15/);
  assert.throws(()=>registrationSquad({...club,members:[...members,members[0]]},15),/11–15/);
  assert.throws(()=>registrationSquad({...club,keeper:'Missing'},15),/wicketkeeper/);
  assert.throws(()=>registrationSquad({...club,captain:undefined},15),/captain/);
  assert.throws(()=>registrationSquad({...club,isOwner:false},15),/owner/);
});
