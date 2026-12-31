// SVELTE
import { error } from '@sveltejs/kit'
// DRIZZLE
import { and, eq, sql } from 'drizzle-orm'
// VALIDATION
import { z } from 'zod'
import { ContentLocaleSchema } from '#lib/content-locales/model.js'
// API
import { guardedQuery } from './server/guarded.js'
import {
  authorizeFeatureListForContext,
  toAuthMessage,
} from './services/authz/index.js'
import { toQueryConditions, toRequestedListState } from './services/feature.js'
// DB
import { feature } from '#lib/db/schema/index.js'
import { buildFeatureQueryConditions } from '#lib/db/services/featureQuery.js'
// PUBLIC ARCHIVE
import legacy from '#lib/server/eventSite/legacy.json'
// PRESENTATION
import { readingCredit } from '#lib/features/bookReadings.js'
import { editionYears } from '#lib/server/editionYears.js'

/** Read published credits and all individual performances of one visible book.
 * @param input Feature identity, preferred language and public query scope.
 * @returns Display credits, sourced edition year and public instants. Private profile data stays server-side.
 * @remarks Neither editorial access nor a client-supplied project ID grants preview rights.
 */
export const getBookReading = guardedQuery(
  z.object({
    id: z.string().min(1).max(160),
    locale: ContentLocaleSchema,
    scope: z.string().max(4096),
  }),
  async ({ id, locale, scope }, ctx) => {
    const { db, user, userRoles, event } = ctx
    const hub = event.locals.hub
    const requested = { isPublished: true, isArchived: false, isDraft: false }
    const decision = authorizeFeatureListForContext({
      user,
      userRoles,
      requestedListState: toRequestedListState(requested),
      resourceHubId: hub.id ?? null,
    })
    if (!decision.allowed)
      throw error(403, toAuthMessage(decision.code ?? 'INSUFFICIENT_ROLE'))
    if (!hub.isCore && !hub.code && !hub.domain) throw error(403, 'HUB_REQUIRED')
    const { conditions } = toQueryConditions(
      db,
      user,
      false,
      requested,
      userRoles,
      undefined,
      hub.id ?? null,
    )
    const visible = buildFeatureQueryConditions(
      db,
      { prisms: {}, meta: { scope, isAdminRequest: false } },
      conditions,
      hub,
    )
    // Constrain both reads to the same public Feature, independent of active date filters.
    const where = and(
      ...visible,
      eq(feature.id, id),
      eq(feature.featureType, 'reading'),
      eq(feature.isPublished, true),
      eq(feature.isDraft, false),
      eq(feature.isArchived, false),
    )
    const [book, rows] = await Promise.all([
      db
        .select({
          project: feature.projectId,
          layer: feature.layerId,
          // Match eventSite/programme.ts. Even a hidden replacement retires the legacy listing.
          claimed: sql<number>`EXISTS(SELECT 1 FROM event e LEFT JOIN programmeLayer pl ON pl.programmeId=e.id
 JOIN json_each(${JSON.stringify(legacy)}) old ON json_extract(old.value,'$.layer')=feature.layerId
 WHERE e.projectId=feature.projectId AND (pl.layerId=feature.layerId OR e.id='eln-'||substr(json_extract(old.value,'$.date'),1,4)))`,
          isbn: sql<
            string | null
          >`(SELECT value FROM featureProperty WHERE featureId=feature.id AND propertyId='eln_isbn')`,
          slots: sql<string>`(SELECT json_group_array(json_object('start',i.startUtc,'end',i.endUtc)) FROM eventFeature ef
 JOIN event e ON e.id=ef.eventId AND e.type='event' AND e.projectId=feature.projectId
 JOIN eventPublic pub ON pub.id=e.id JOIN eventInstant i ON i.id=e.id
 WHERE ef.featureId=feature.id AND NOT coalesce(json_extract(e.content,'$.dateOnly'),0))`,
        })
        .from(feature)
        .where(where)
        .get(),
      // Respect the enabled layer role, published programme and exact portrait grant.
      db
        .select({
          role: sql<string>`a.role`,
          overrides: sql<string>`a.overrides`,
          person: sql<
            string | null
          >`CASE WHEN a.personId IS NULL AND a.role='performer' AND a.projectId='vGBvWfSZNELM' AND a.featureId IN ('elnBook00007','elnBook00011','eln2025Book013') THEN
 json_object('name',json_extract(a.overrides,'$.name'),'bio',json('{}'),'portrait','','socials',json('{}'),'published',json('true'))
 ELSE json_remove(p.profile,'$.email','$.review','$.images') END`,
          approved: sql<number>`EXISTS(SELECT 1 FROM personImagePublication pub JOIN imageRevision ir ON ir.id=pub.imageRevisionId
 JOIN image im ON im.id=ir.imageId AND NOT im.isArchived WHERE pub.personId=p.id
 AND pub.projectId=CASE WHEN json_extract(a.overrides,'$.portrait') IS NOT NULL THEN a.projectId ELSE p.projectId END
 AND pub.imageRevisionId=coalesce(json_extract(a.overrides,'$.portrait'),json_extract(p.profile,'$.portrait')))`,
        })
        .from(feature)
        .innerJoin(
          sql`currentAppearance a`,
          sql`a.featureId=feature.id AND a.projectId=feature.projectId AND a.eventId='' AND a.role IN ('author','reader','performer','translator')`,
        )
        .innerJoin(
          sql`layerPeopleField enabled`,
          sql`enabled.layerId=feature.layerId AND enabled.projectId=a.projectId AND enabled.role=a.role`,
        )
        .leftJoin(sql`person p`, sql`p.id=a.personId`)
        .where(
          and(
            where,
            sql`(a.edition='layer-'||feature.layerId OR EXISTS(
 SELECT 1 FROM eventFeature ef JOIN event e ON e.id=ef.eventId JOIN eventPublic pub ON pub.id=e.id
 WHERE e.projectId=a.projectId AND ef.featureId=a.featureId AND e.parentId=a.edition))`,
          ),
        )
        .orderBy(sql`a.role,a.position`),
    ])
    if (!book) throw error(404, 'FEATURE_NOT_FOUND')
    const credits = rows.flatMap(row => readingCredit(row, locale) ?? [])
    const slots = z
      .array(z.object({ start: z.number(), end: z.number() }))
      .parse(JSON.parse(book.slots))
    // The reviewed archive uses ten-minute readings in Hong Kong (scripts/eln/history.md).
    if (!slots.length && !book.claimed) {
      const edition = legacy.find(
        item => item.layer === book.layer && item.project === book.project,
      )
      for (const time of edition?.times ?? []) {
        const start = Date.parse(edition?.date + 'T' + time + ':00+08:00') / 1000
        slots.push({ start, end: start + 600 })
      }
    }
    return {
      credits,
      slots,
      year:
        book.project === 'vGBvWfSZNELM' && book.isbn
          ? editionYears.get(book.isbn)
          : undefined,
    }
  },
)
