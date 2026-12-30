// SVELTE
import { error } from '@sveltejs/kit'
// API
import { guardedQuery } from './server/guarded'
import {
  authorizeProjectReadForProbe,
  authorizeProjectUpdateForSubmission,
} from './services/authz'
import { canAccessAdminPanel } from './services/authz/user'
import { authorizeFeatureAdminReadForProbe } from './services/authz/feature'
import { requireLocationOrganisationManager } from './services/locationOwnership'
import { isCanonicalLocationDraft } from '../locations/canonicalDraft'
// DB
import { probeLocationIdentityScope } from '../db/services/locationIdentityReview'
import { queryEventIndex } from '../db/services/eventIndex'
// DOMAIN
import { eventIndexQuery } from '../events/indexQuery'
import { getLocale } from '../i18n'

/** List events visible to this admin under the same grants as the project calendar.
 * @param input Prism selections, filters and page offset or null for the badge
 * @returns Matching total and safe event summaries
 */
export const getEventIndexPage = guardedQuery(eventIndexQuery, async (input, ctx) => {
  const { user, userRoles, isAdminRequest } = ctx
  if (
    !isAdminRequest ||
    user.isAnonymous ||
    !canAccessAdminPanel({ superAdmin: user.superAdmin, userRoles })
  )
    error(403, 'Admin access required')
  const db = ctx.event.locals.platform?.env.DB
  if (!db) error(503, 'Database unavailable')
  // A project grant alone cannot disclose a private or unpublished Location.
  if (input.locationId) {
    if (input.featureId) error(400, 'Choose one association')
    const location = await probeLocationIdentityScope(ctx.db, input.locationId)
    if (
      !location ||
      location.state === 'redirect' ||
      (isCanonicalLocationDraft(location) && !user.superAdmin)
    )
      error(404, 'Location unavailable')
    if (location.state === 'manual') {
      if (!location.ownerOrganisationId) error(403, 'Location unavailable')
      await requireLocationOrganisationManager(ctx, location.ownerOrganisationId)
    }
  }
  const result = await queryEventIndex(
    db,
    input,
    ctx.userId,
    probe => {
      if (!authorizeProjectReadForProbe({ user, userRoles, probe }).allowed) return null
      return authorizeProjectUpdateForSubmission({
        user,
        userRoles,
        resource: probe,
        submittedData: { settings: true },
      }).allowed
        ? 'manager'
        : 'reader'
    },
    getLocale(),
    probe => authorizeFeatureAdminReadForProbe({ user, userRoles, probe }).allowed,
  )

  // Hydrate only Feature identities already authorized for this page. Use the accepted,
  // published canonical gallery pin, never an upload or pending image proposal.
  const ids = [
    ...new Set(result.rows.flatMap(row => (row.featureId ? [row.featureId] : []))),
  ]
  if (!ids.length) return result
  const covers = await db
    .prepare(`SELECT f.id,f.projectId,coalesce((SELECT coalesce(t.value,fp.value)
    FROM featureProperty fp JOIN property p ON p.id=fp.propertyId AND p.projectId=f.projectId
    JOIN projectProperty pp ON pp.projectId=f.projectId AND pp.propertyId=p.id AND pp.isEnabled
    JOIN layerProperty lp ON lp.layerId=f.layerId AND lp.propertyId=p.id AND lp.isVisible
    LEFT JOIN featurePropertyI18n t ON t.featureId=f.id AND t.propertyId=p.id AND t.locale='en'
    WHERE fp.featureId=f.id AND p.key='bookTitle' AND p.audience='public'),i.baseName) title,
  (SELECT ir.id FROM featureRevisionImage pin
    JOIN featureRevision r ON r.id=pin.featureRevisionId AND r.featureId=f.id
    JOIN featureImage fi ON fi.featureId=f.id AND fi.imageId=pin.imageId AND fi.isPublished
    JOIN image im ON im.id=fi.imageId AND NOT im.isArchived
    JOIN imageRevision ir ON ir.id=pin.imageRevisionId AND ir.imageId=im.id
    JOIN imageAssetVersion av ON av.id=ir.assetVersionId AND av.imageId=im.id
    JOIN json_each(r.content,'$.gallery.entries') entry ON entry.key=im.id
    WHERE pin.featureRevisionId=f.currentRevisionId AND fi.intent='canonical' AND pin.intent='canonical'
    AND json_extract(entry.value,'$.imageRevisionId')=ir.id AND json_extract(entry.value,'$.isPublished')=1
    ORDER BY pin.position,ir.id LIMIT 1) revision
    FROM feature f LEFT JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
    WHERE f.id IN (SELECT value FROM json_each(?)) AND NOT f.isArchived`)
    .bind(JSON.stringify(ids))
    .all<{
      id: string
      projectId: string
      title: string
      revision: string | null
      cover?: string
    }>()
  // The loopback ELN fixture has inventory covers instead of persisted gallery assets.
  if (
    import.meta.env.DEV &&
    ['localhost', '127.0.0.1', '[::1]'].includes(
      new URL(ctx.event.request.url).hostname,
    )
  ) {
    const { localMedia } = await import('../server/eventSite/localMedia')
    await Promise.all(
      covers.results
        .filter(record => record.projectId === 'vGBvWfSZNELM' && !record.revision)
        .map(localMedia),
    )
  }
  const images = new Map(
    covers.results.map(record => [
      record.id,
      record.revision
        ? '/api/images/revisions/' +
          encodeURIComponent(record.revision) +
          '?t=c_fill,h_256,w_256'
        : record.cover,
    ]),
  )
  // Each Feature belongs to exactly one index group. Send the cover once.
  for (const row of result.rows) {
    if (!row.featureId) continue
    row.cover = images.get(row.featureId)
    images.delete(row.featureId)
  }
  return result
})
