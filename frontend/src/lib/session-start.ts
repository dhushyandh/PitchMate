// Stop blocking navigation if Android storage or token refresh stalls.
// A subsequent auth event still restores the real session.
export function watchSession<T>(
  read: () => Promise<T>,
  listen: (apply: (session: T) => void) => () => void,
  apply: (session: T) => void,
  finish: () => void,
  timeout = 8000,
) {
  let active = true;
  let receivedEvent = false;
  const timer = setTimeout(() => { if (active) finish(); }, timeout);
  const done = () => {
    clearTimeout(timer);
    if (active) finish();
  };
  const unsubscribe = listen(session => {
    if (!active) return;
    receivedEvent = true;
    apply(session);
    done();
  });
  void Promise.resolve().then(read).then(session => {
    if (active && !receivedEvent) apply(session);
  }).then(done, done);
  return () => { active = false; clearTimeout(timer); unsubscribe(); };
}
