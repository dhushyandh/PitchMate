import assert from 'node:assert/strict';
import {test} from 'node:test';
import {defaultPreferences,readPreferences,shouldShowWelcome} from '../src/lib/preferences.ts';

const empty={name:'',matches:[],teams:[],sharedMatches:[]};
test('legacy preferences preserve current scoring behavior',()=>{
 assert.deepEqual(readPreferences(undefined),defaultPreferences);
 assert.deepEqual(readPreferences(null),defaultPreferences);
 assert.equal(readPreferences({scoringHighlights:'false'}).scoringHighlights,true);
 assert.equal(readPreferences({autoCelebrations:false}).autoCelebrations,false);
});
test('preferences survive a saved JSON round trip',()=>{
 const selected={welcomeSeen:true,scoringHighlights:false,autoCelebrations:false,scoringVibration:true,theme:'dark'};
 assert.deepEqual(readPreferences(JSON.parse(JSON.stringify(selected))),selected);
 assert.equal(readPreferences({theme:'neon'}).theme,'system');
});
test('welcome is shown only to a fresh, unsigned-in installation',()=>{
 assert.equal(shouldShowWelcome(defaultPreferences,empty,false),true);
 assert.equal(shouldShowWelcome(defaultPreferences,empty,true),false);
 assert.equal(shouldShowWelcome({...defaultPreferences,welcomeSeen:true},empty,false),false);
 for(const state of [{...empty,name:'Arun'},{...empty,matches:[{}]},{...empty,teams:[{}]},{...empty,sharedMatches:[{}]}]){
  assert.equal(shouldShowWelcome(defaultPreferences,state,false),false);
 }
});
