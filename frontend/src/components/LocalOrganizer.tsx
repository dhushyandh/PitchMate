import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { useData } from '../lib/data';
import { canOrganizeLocal } from '../lib/tournament-access';
import { Action, Back, Body, Loading, Screen } from './ui';

export function LocalOrganizer({ id, children }: { id: string; children: ReactNode }) {
  const { data, ready, error, actor } = useData();
  if (error) return <Screen><Back title="Tournament" /><Body>{error}</Body></Screen>;
  if (!ready || actor === undefined) return <Loading />;
  if (canOrganizeLocal(data, id, actor)) return <>{children}</>;
  return (
    <Screen>
      <Back title="Tournament" />
      {data.tournaments.some(t => t.id === id) ? <>
        <Body>This tournament is read-only for this account.</Body>
        <Action label="View tournament" onPress={() => router.replace({ pathname: '/tournaments/[id]', params: { id } })} />
      </> : <Body>Tournament not found on this device.</Body>}
    </Screen>
  );
}
