import { useCloud } from './cloud';
import { authorizeTournamentChanges, type LocalActor } from './tournament-access';
import {captureFailure} from './monitoring';
import {recoveryBuild} from './build-mode';
import { recover, withOriginals } from './recovery';
import React, {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useCallback,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { loadData, saveData } from './storage';
import { markLocalChanges } from './backup-state';
import { EMPTY, type Data } from './local-data';
export type { SharedRef } from './local-data';
type Context = {
  actor: LocalActor;
  recoveryCount: number;
  reload: () => Promise<void>;
  data: Data;
  ready: boolean;
  error: string | null;
  commit: (fn: (d: Data) => Data) => Promise<void>;
  commitBackup: (fn: (d: Data) => Data) => Promise<void>;
  getCurrent: () => Data;
};
const C = createContext<Context | null>(null);
export const id = () =>
  globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
export function DataProvider({ children }: { children: ReactNode }) {
  const { session, loading } = useCloud();
  const actor = loading ? undefined : session?.user.id ?? null;
  const activeActor = useRef(actor);
  useLayoutEffect(() => { activeActor.current = actor; }, [actor]);
  const [data, setData] = useState<Data>(EMPTY);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recoveryCount, setRecoveryCount] = useState(0);
  const hidden = useRef<Data['matches']>([]);
  const value = useRef(EMPTY),
    loaded = useRef(false);
  const queue = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const original=await loadData();
        const offline=recoveryBuild;
        const { visible: saved, hidden: skipped } = recover(offline ? {...original,backup:{...original.backup,enabled:false}} : original);
        if(active&&saved.backup.enabled!==original.backup.enabled){
          // Only persist metadata. Keep raw SQLite rows untouched, even when
          // the user has previously saved a scorecard we cannot parse.
          await saveData({...original,backup:saved.backup},original).catch(()=>undefined);
        }
        if (active) {
          hidden.current = skipped;
          setRecoveryCount(skipped.length);
          value.current = saved;
          loaded.current = true;
          setData(value.current);
          setReady(true);
        }
      } catch (e) {
        if(active)captureFailure(e,"storage");
        if (active) setError(e instanceof Error ? e.message : 'Unable to open saved matches');
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  const enqueue = useCallback((fn: (d: Data) => Data, local: boolean, user: LocalActor) => {
    const task = queue.current.then(async () => {
      if (!loaded.current) throw new Error('Wait for saved matches to load.');
      if (user !== activeActor.current) throw new Error('Account changed. Reopen this screen to continue.');
      const prior = value.current;
      const result = fn(prior);
      const next = local ? markLocalChanges(prior, authorizeTournamentChanges(prior, result, user)) : result;
      if (next === value.current) return;
      await saveData(withOriginals(next, hidden.current), withOriginals(value.current, hidden.current));
      value.current = next;
      setData(next);
    });
    queue.current = task.catch(() => {});
    return task;
  }, []);
  const reload = useCallback(() => {
    const task = queue.current.then(async () => {
      if (!loaded.current) return;
      const { visible: saved, hidden: skipped } = recover(await loadData(), !value.current.backup.enabled);
      hidden.current = skipped;
      setRecoveryCount(skipped.length);
      value.current = saved;
      setData(saved);
    });
    queue.current = task.catch(() => {});
    return task;
  }, []);
  const commit = useCallback((fn: (d: Data) => Data) => enqueue(fn, true, actor), [enqueue, actor]);
  const commitBackup = useCallback((fn: (d: Data) => Data) => enqueue(fn, false, actor), [enqueue, actor]);
  const getCurrent = useCallback(() => value.current, []);
  return (
    <C.Provider
      value={{
        actor,
        recoveryCount,
        reload,
        data,
        ready,
        error,
        commit,
        commitBackup,
        getCurrent,
      }}
    >
      {children}
    </C.Provider>
  );
}
export function useData() {
  const ctx = useContext(C);
  if (!ctx) throw new Error('DataProvider missing');
  return ctx;
}
