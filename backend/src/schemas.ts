import {z} from 'zod';
import {battingHands, playerRoles} from '../../shared/cricket/types.ts';

export const nameSchema = z.string().trim().min(1).max(100);
export const idSchema = z.string().min(1).max(100);
export const sideSchema = z.union([z.literal(0), z.literal(1)]);
export const versionSchema = z.number().int().nonnegative();
export const credentialSchema = z.string().min(8).max(128);
export const uuidSchema = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

export const teamSchema = z
  .object({
    id: idSchema,
    name: nameSchema,
    players: z.array(nameSchema).max(30),
    roles: z.record(nameSchema,z.enum(['Batter','Bowler','All-rounder','Wicket-keeper'])).optional(),
    captain: nameSchema.optional(),
    keeper: nameSchema.optional()
  });

export const matchConfigSchema = z
  .object({
    id: idSchema,
    teams: z.tuple([teamSchema, teamSchema]),
    overs: z.number().int().min(1).max(100),
    lockedXI:z.literal(true).optional(),
    playersPerSide: z.number().int().min(2).max(30),
    battingFirst: sideSchema,
    ground: z.string().max(150),
    createdAt: z.string().max(40),
    initialTarget: z.number().int().min(1).max(2000).optional()
  })
  .strict();

export const commandSchema = z.discriminatedUnion('type', [
  z.object({type: z.literal('start'), striker: nameSchema, nonStriker: nameSchema, bowler: nameSchema}).strict(),
  z
    .object({
      type: z.literal('delivery'),
      runs: z.number().int().min(0).max(7),
      extra: z.enum(['wide', 'no-ball', 'bye', 'leg-bye']).optional(),
      dismissal: z.enum(['bowled', 'caught', 'lbw', 'run-out', 'stumped', 'hit-wicket']).optional(),
      outBatter: z.enum(['striker', 'nonStriker']).optional(),
      dismissedBatter: nameSchema.optional(),
      crossed: z.boolean().optional()
    })
    .strict(),
  z.object({type: z.literal('new-batter'), name: nameSchema}).strict(),
  z.object({type: z.literal('new-bowler'), name: nameSchema}).strict(),
  z.object({type: z.literal('retire-batter'), outBatter: z.enum(['striker', 'nonStriker']), name: nameSchema}).strict(),
  z.object({type: z.literal('change-bowler'), name: nameSchema}).strict(),
  z.object({type: z.literal('swap')}).strict()
]);

export const submissionSchema = z
  .object({
    eventId: idSchema,
    expectedVersion: versionSchema,
    scoringEpoch: versionSchema,
    command: commandSchema
  })
  .strict();

export const changeSchema = z
  .object({
    expectedVersion: versionSchema,
    scoringEpoch: versionSchema
  })
  .strict();

export const undoSchema = changeSchema
  .extend({
    correctionId: idSchema,
    targetEventId: idSchema
  })
  .strict();

export const createMatchSchema = z
  .object({
    config: matchConfigSchema,
    representativeSide: sideSchema
  })
  .strict();

export const listMatchesQuerySchema = z
  .object({
    filter: z.enum(['All', 'Live', 'Completed']).default('All'),
    offset: z.coerce.number().int().min(0).max(100000).default(0)
  })
  .strict();

export const createInviteSchema = z
  .object({
    kind: z.enum(['representative', 'viewer']),
    expectedVersion: versionSchema
  })
  .strict();

export const revokeInviteSchema = z
  .object({
    kind: z.enum(['representative', 'viewer']),
    expectedVersion: versionSchema,
    reason: z.string().trim().max(200).optional()
  })
  .strict();

export const authorityReasonSchema = changeSchema
  .extend({
    reason: z.string().trim().min(1).max(200).default('Handover requested')
  })
  .strict();

export const transferRespondSchema = changeSchema
  .extend({
    accept: z.boolean(),
    reason: z.string().trim().max(200).optional()
  })
  .strict();

export const emergencyTakeoverSchema = changeSchema
  .extend({
    reason: z.string().trim().min(1).max(200),
    acknowledged: z.literal(true)
  })
  .strict();

export const replaceRepSchema = changeSchema
  .extend({
    side: sideSchema,
    reason: z.string().trim().min(1).max(200).default('Representative replaced')
  })
  .strict();

export const joinMatchSchema = z.object({credential: credentialSchema}).strict();
export const confirmResultSchema = z.object({expectedVersion: versionSchema}).strict();

export const profileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(70),
    role: z.enum(playerRoles),
    battingHand: z.enum(battingHands),
    bowlingStyle: z.string().trim().max(70),
    location: z.string().trim().max(80)
  })
  .strict();

export const clubIdSchema = z.string().regex(/^club:[0-9a-f-]{36}$/i);
export const teamCodeSchema = z.object({code: z.string().trim().regex(/^[0-9a-f]{12}$/i)}).strict();
export const createTeamSchema = z.object({name: z.string().trim().min(1).max(70)}).strict();
