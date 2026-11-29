// VALIDATION
import { z } from 'zod'
// API
import { guardedCommand, guardedQuery } from './server/guarded.js'
// SERVICES
import {
  assessRecord,
  annotateRecord,
  listAssessmentProjects,
  listAssessmentRecords,
  listAssessmentSessions,
} from '#lib/db/services/fieldAssessment.js'

const id = z.string().min(1).max(128)

/** @param input Empty query. @returns Accessible projects with assessment sessions. */
export const getAssessmentProjects = guardedQuery(z.object({}), (_, ctx) =>
  listAssessmentProjects(ctx),
)

/** @param input Search terms, selected project and page. @returns A scoped session page. */
export const getAssessmentSessions = guardedQuery(
  z.object({
    projectId: id.optional(),
    search: z.string().max(200).optional(),
    page: z.number().int().min(0).max(1_000_000).optional(),
  }),
  (input, ctx) => listAssessmentSessions(ctx, input),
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

/** @param input Displayed revision and nullable annotation. @returns Accepted revision identity. */
export const setAssessmentAnnotation = guardedCommand(
  z.strictObject({
    sessionId: id,
    id,
    bindingVersion: id,
    revisionId: id,
    version: z.number().int().nonnegative(),
    annotation: z.string().max(10000).nullable(),
  }),
  (input, ctx) => annotateRecord(ctx, input),
)
