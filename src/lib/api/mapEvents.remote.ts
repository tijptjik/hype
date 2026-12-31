// SVELTE
import { error } from '@sveltejs/kit'
// DRIZZLE
import { and, inArray, sql } from 'drizzle-orm'
// SCHEMA
import { z } from 'zod'
// API
import { guardedBatchQuery } from './server/guarded.js'
import {
  authorizeFeatureListForContext,
  toAuthMessage,
} from './services/authz/index.js'
import { toQueryConditions, toRequestedListState } from './services/feature.js'
// DB
import { listingLayers, type ListingWindow } from '#lib/events/mapWindow.js'
import { getLayerHubFilter } from '#lib/db/services/hub.js'
import { feature, layer } from '#lib/db/schema/index.js'
import {
  buildFeatureQueryConditions,
  buildFeaturePrismConditions,
} from '#lib/db/services/featureQuery.js'
// TYPES
import type { EventWindow } from '#lib/events/mapWindow.js'

/**
 * Read public occurrence windows independently of pagination and active filters.
 * @param input - Selected layers and client cache scope.
 * @returns Only IDs and instants for visible features with public events.
 * @remarks Neither client scope nor access to an editor grants access to draft events.
 */
export const getMapEventWindows = guardedBatchQuery(
  z.object({
    layers: z.array(z.string().min(1).max(200)).min(1).max(1000),
    scope: z.string().max(4096),
  }),
  async (_inputs, ctx) =>
    async ({ layers, scope }): Promise<EventWindow[]> => {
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
      const prisms = { layer: layers }
      conditions.push(...buildFeaturePrismConditions(db, prisms))
      const visible = buildFeatureQueryConditions(
        db,
        { prisms, meta: { scope, isAdminRequest: false } },
        conditions,
        hub,
      )

      // Match actual slots, never the continuous span between the first and last event.
      return db
        .selectDistinct({
          featureId: feature.id,
          dateOnly:
            sql<boolean>`coalesce(json_extract(e.content,'$.dateOnly'),0)`.mapWith(
              Boolean,
            ),
          start: sql<number>`i.startUtc`,
          end: sql<number>`i.endUtc`,
        })
        .from(feature)
        .innerJoin(sql`eventFeature ef`, sql`ef.featureId=${feature.id}`)
        .innerJoin(
          sql`event e`,
          sql`e.id=ef.eventId AND e.projectId=${feature.projectId} AND e.type='event'`,
        )
        .innerJoin(sql`eventPublic pub`, sql`pub.id=e.id`)
        .innerJoin(sql`eventInstant i`, sql`i.id=e.id`)
        .where(and(...visible))
    },
)

/**
 * Resolve direct public Index listings and their child placements in the active hub.
 * @param input - Selected Index layer IDs.
 * @returns Public venue coordinates and occurrence windows without ownership data.
 * @remarks Mirror the public listing horizon. Never include the actor's draft queue.
 */
export const getMapListings = guardedBatchQuery(
  z.object({ layers: z.array(z.string()).min(1).max(2) }),
  async (_inputs, ctx) =>
    async ({ layers }): Promise<ListingWindow[]> => {
      const { db, event } = ctx
      const hub = event.locals.hub
      const ids = layers.filter(id => listingLayers.includes(id))
      if (!ids.length || (!hub.isCore && !hub.code && !hub.domain)) return []
      // A programme with public acts matches those individual windows, not the gaps between them.
      return db
        .selectDistinct({
          id: sql<string>`root.id`,
          venue: sql<string>`v.id`,
          name: sql<string>`v.name`,
          lng: sql<number>`v.lng`,
          lat: sql<number>`v.lat`,
          dateOnly:
            sql<boolean>`coalesce(json_extract(e.content,'$.dateOnly'),0)`.mapWith(
              Boolean,
            ),
          start: sql<number>`i.startUtc`,
          end: sql<number>`i.endUtc`,
        })
        .from(layer)
        .innerJoin(sql`eventLayer el`, sql`el.layerId=${layer.id}`)
        .innerJoin(
          sql`event root`,
          sql`root.id=el.eventId and root.parentId is null and root.projectId='hypeIndex001'`,
        )
        .innerJoin(sql`eventClaimable live`, sql`live.id=root.id`)
        .innerJoin(
          sql`event e`,
          sql`e.parentId=root.id or (e.id=root.id and not exists(select 1 from event child join eventPublic cp on cp.id=child.id where child.parentId=root.id))`,
        )
        .innerJoin(sql`eventPublic pub`, sql`pub.id=e.id`)
        .innerJoin(sql`eventInstant i`, sql`i.id=e.id`)
        .innerJoin(sql`eventPlacement ep`, sql`ep.eventId=e.id`)
        .innerJoin(sql`eventVenue v`, sql`v.id=ep.locationId`)
        .where(and(inArray(layer.id, ids), getLayerHubFilter(db, hub)))
    },
)
