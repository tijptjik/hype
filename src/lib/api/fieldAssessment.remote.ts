// VALIDATION
import { z } from 'zod'
// API
import { guardedCommand, guardedQuery } from './server/guarded.js'
// SERVICES
import {
  assessRecord,
  listAssessmentRecords,
  listAssessmentSessions,
} from '#lib/db/services/fieldAssessment.js'

const id = z.string().min(1).max(128)

/** @param input Empty query. @returns Sessions in the actor's assessment scope. */
export const getAssessmentSessions = guardedQuery(z.object({}), (_, ctx) =>
  listAssessmentSessions(ctx),
)

/** @param input Session and optional exclusive cursor. @returns A page of assessable captures. */
export const getAssessmentRecords = guardedQuery(
  z.object({ sessionId: id, before: z.number().int().positive().optional() }),
  (input, ctx) => listAssessmentRecords(ctx, input.sessionId, input.before),
)

/** @param input Displayed revision and nullable choice. @returns Accepted revision identity. */
export const setAssessmentDecision = guardedCommand(
  z.strictObject({
    sessionId: id,
    id,
    bindingVersion: id,
    revisionId: id,
    version: z.number().int().nonnegative(),
    decision: z.boolean().nullable(),
  }),
  (input, ctx) => assessRecord(ctx, input),
)
