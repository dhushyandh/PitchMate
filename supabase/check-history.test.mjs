import test from 'node:test';
import assert from 'node:assert/strict';
import { compareHistory } from './check-history.mjs';

test('history preserves zero padding and distinguishes unrecorded and remote-only versions', () => {
  const files = ['0018_cleanup.sql', '0019_validate.sql'];
  assert.deepEqual(compareHistory(files, []), {unrecorded:['0018','0019'], remoteOnly:[]});
  assert.deepEqual(compareHistory(files, ['0018','0021']), {unrecorded:['0019'], remoteOnly:['0021']});
  assert.deepEqual(compareHistory(files, ['0018','0019']), {unrecorded:[],remoteOnly:[]});
  assert.throws(() => compareHistory([...files, '0019_duplicate.sql'], []), /duplicate/);
});
