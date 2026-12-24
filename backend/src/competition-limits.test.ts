import {fixtureKeySchema} from './modules/tournaments/service.ts';
import {generateFixtures} from '../../shared/tournament/index.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { tournamentSchema } from './modules/backups/service.ts';
import { openSchema } from './modules/tournaments/control.ts';
import { validateTournament, type Format } from '../../shared/tournament/index.ts';
import { FORMAT_LIMITS } from '../../shared/tournament/limits.ts';
test('registration and scheduled backups support every format at its actual capacity', () => {
  for (const format of Object.keys(FORMAT_LIMITS) as Format[]) {
    const config = { format, name: 'Winter cup', ground: 'Oval', overs: 10 };
    openSchema.parse(config);
    const teams = Array.from({ length: FORMAT_LIMITS[format].maxTeams }, (_, n) => ({
      id: 't' + n,
      name: 'Team ' + n,
      players: [],
    }));
    const t = tournamentSchema.parse({
      ...config,
      teams,
      phase: 'scheduled',
      id: 'cup',
      createdAt: '2026-12-23',
      edits: {},
      playersPerSide: 11,
      ...(format === 'group-knockout' ? { groupCount: 16 } : {}),
    });
    validateTournament(t);
    for(const f of generateFixtures(t))fixtureKeySchema.parse(f.key);
    assert.throws(() =>
      validateTournament({ ...t, teams: [...teams, { id: 'more', name: 'More', players: [] }] }),
    );
  }
});
