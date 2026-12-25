import assert from 'node:assert/strict';
import test from 'node:test';
import { reduceCrash } from '../src/lib/diagnostics.ts';
test('crash events discard personal data and free text while retaining stack frames', () => {
  const secret = 'sample-private-record';
  const event = {
    message: secret,
    extra: { secret },
    request: { headers: { Authorization: secret } },
    user: { email: secret },
    contexts: { secret },
    breadcrumbs: [secret],
    tags: { secret },
    exception: {
      values: [
        {
          type: 'Error',
          value: secret,
          mechanism: { data: { secret } },
          stacktrace: { frames: [{ lineno: 123, vars: { secret }, filename: 'bundle.js?token=' + secret }] },
        },
      ],
    },
  };
  const result = reduceCrash(event);
  assert.ok(result);
  assert.ok(!JSON.stringify(result).includes(secret));
  assert.equal(event.exception.values[0].stacktrace.frames[0].lineno, 123);
  assert.equal(reduceCrash({ message: 'free text' }), null);
});
