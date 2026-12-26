import { useMemo, useRef, useState } from 'react';
import { useFeedback } from '../components/Feedback';
import { api } from './cloud';
import { useLiveResource } from './live-tournament';

export function useTournamentFollows(token: string) {
  const resource = useLiveResource<{ tournamentIds: string[] }>('/tournaments/following', token, 60000);
  const { notify } = useFeedback();
  const writes = useRef(new Map<string, boolean>());
  const [pending, setPending] = useState(new Map<string, boolean>());
  // Keep pending choices visible even if a poll finishes during a write.
  const ids = useMemo(() => {
    const result = new Set(resource.value?.tournamentIds);
    pending.forEach((selected, id) => selected ? result.add(id) : result.delete(id));
    return result;
  }, [resource.value, pending]);

  async function toggle(id: string) {
    if (!resource.current.current || writes.current.has(id)) return;
    const selected = !ids.has(id);
    writes.current.set(id, selected);
    setPending(new Map(writes.current));
    try {
      await api('/tournaments/' + encodeURIComponent(id) + '/follow', {
        method: selected ? 'POST' : 'DELETE', token,
      });
      // Merge into the latest confirmed list so parallel saves can finish in either order.
      const latest = resource.current.current;
      if (latest) {
        const next = new Set(latest.tournamentIds);
        if (selected) next.add(id);
        else next.delete(id);
        resource.apply({ tournamentIds: [...next] });
      }
    } catch {
      notify({ title: 'Could not update bookmark', detail: 'Please try again.', tone: 'error' });
      void resource.refresh();
    } finally {
      writes.current.delete(id);
      setPending(new Map(writes.current));
    }
  }
  return { ids, toggle, pending, ready: !!resource.value, error: resource.error, refresh: resource.refresh };
}
