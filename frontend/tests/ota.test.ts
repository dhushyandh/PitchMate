import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {verifyMaps} from '../scripts/ota-android.mjs';

test('OTA checks refuse empty exports, missing maps and mismatched debug IDs',t=>{
 const dir=mkdtempSync(join(tmpdir(),'pm-test-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const root=join(dir,'_expo/static/js/android');
 mkdirSync(root,{recursive:true});
 assert.throws(()=>verifyMaps(dir),/No Android/);
 const file=join(root,'entry.hbc');
 writeFileSync(file,'debug-id-a');
 assert.throws(()=>verifyMaps(dir),/ENOENT/);
 const map={debugId:'debug-id-b',sources:['src/test.ts'],mappings:'AAAA'};
 writeFileSync(file+'.map',JSON.stringify(map));
 assert.throws(()=>verifyMaps(dir),/mismatched/);
 writeFileSync(file,map.debugId);
 assert.deepEqual(verifyMaps(dir),[map.debugId]);
});
