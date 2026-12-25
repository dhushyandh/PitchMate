// Reports must not embed auth headers, account data or match contents.
export function reduceCrash(event: {
  message?: string;
  exception?: { values?: { value?: string; type?: string }[] };
}) {
  for (const k of Object.keys(event)) {
    if (
      ![
        'event_id',
        'timestamp',
        'platform',
        'environment',
        'release',
        'dist',
        'sdk',
        'debug_meta',
        'level',
        'exception',
      ].includes(k)
    )
      Reflect.deleteProperty(event, k);
  }
  const exceptions = event.exception?.values;
  if (!exceptions?.length) return null;
  for (const e of exceptions) {
    e.value = 'PitchMate application error';
    if (e.type && !/^[A-Za-z]{1,48}Error$|^Error$/.test(e.type)) e.type = 'ApplicationError';
    for (const key of Object.keys(e))
      if (!['type', 'value', 'stacktrace'].includes(key)) Reflect.deleteProperty(e, key);
    const trace = (e as { stacktrace?: { frames?: Record<string, unknown>[] } }).stacktrace;
    if (trace) {
      for (const key of Object.keys(trace)) if (key !== 'frames') Reflect.deleteProperty(trace, key);
      for (const frame of trace.frames ?? []) {
        for (const key of Object.keys(frame)) {
          if (
            ![
              'filename',
              'lineno',
              'colno',
              'function',
              'in_app',
              'abs_path',
              'instruction_addr',
              'image_addr',
              'platform',
            ].includes(key)
          )
            Reflect.deleteProperty(frame, key);
        }
        for (const key of ['filename', 'abs_path']) {
          if (typeof frame[key] === 'string') frame[key] = frame[key].split(/[?#]/)[0];
        }
      }
    }
  }
  return event;
}
