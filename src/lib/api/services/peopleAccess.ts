// SVELTE
import { error } from '@sveltejs/kit'
// API
import {
  canAccessAdminPanel,
  authorizeProjectReadForProbe,
  authorizeProjectUpdateForSubmission,
} from './authz'
import { isCoreHubAdmin } from './authz/hubPolicy'
// PEOPLE
import { custodianAccess } from '#lib/people/policy.js'
// TYPES
import type { GuardedBaseContext } from '../guarded.types'

// TOC • project permissions • authorized image revisions
/** Resolve projects using the same server-side permission as event management.
 * @param ctx Guarded identity
 * @param projectId Optional project to require
 * @returns Authorized projects only
 */
export async function access(ctx: GuardedBaseContext, projectId?: string) {
  const { user, userRoles } = ctx
  if (
    user.isAnonymous ||
    !ctx.isAdminRequest ||
    !canAccessAdminPanel({ superAdmin: user.superAdmin, userRoles })
  )
    error(403, 'Admin access required')
  const db = ctx.event.locals.platform?.env.DB
  if (!db) error(503, 'Database unavailable')
  const rows = await db
    .prepare(
      `SELECT p.id,p.code,p.organisationId,o.hubId,p.isPublished,p.isArchived FROM project p JOIN organisation o ON o.id=p.organisationId WHERE NOT p.isArchived AND NOT o.isArchived ORDER BY p.code`,
    )
    .all<{
      id: string
      code: string
      organisationId: string
      hubId: string | null
      isPublished: number
      isArchived: number
    }>()
  const projects = rows.results
    .filter(row => {
      const probe = {
        ...row,
        isPublished: !!row.isPublished,
        isArchived: !!row.isArchived,
      }
      return (
        authorizeProjectReadForProbe({ user, userRoles, probe }).allowed &&
        authorizeProjectUpdateForSubmission({
          user,
          userRoles,
          resource: probe,
          submittedData: { settings: true },
        }).allowed
      )
    })
    .map(({ id, code, organisationId }) => ({ id, code, organisationId }))
  if (projectId && !projects.some(p => p.id === projectId))
    error(403, 'Project management required')
  // Resolve restricted custody from explicit roles, independently of the selected project.
  const actor = {
    platform: !!user.superAdmin || isCoreHubAdmin(userRoles),
    custodians: custodianAccess(userRoles, projects),
    manages: projects.length > 0,
  }
  return { db, projects, actor }
}

// Only approved gallery entries and private portraits belonging to this managed project are selectable.
export const gallery = `SELECT DISTINCT pin.imageRevisionId id,i.title,f.id featureId,pin.position,av.storageNamespace FROM feature f
 JOIN layer l ON l.id=f.layerId AND l.projectId=f.projectId
 JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
 JOIN featureRevision r ON r.id=f.currentRevisionId AND r.featureId=f.id
 JOIN featureRevisionImage pin ON pin.featureRevisionId=r.id
 JOIN featureImage fi ON fi.featureId=f.id AND fi.imageId=pin.imageId AND fi.isPublished
 JOIN image im ON im.id=fi.imageId AND NOT im.isArchived
 JOIN imageRevision ir ON ir.id=pin.imageRevisionId AND ir.imageId=im.id
 JOIN imageAssetVersion av ON av.id=ir.assetVersionId AND av.imageId=im.id
 JOIN json_each(r.content,'$.gallery.entries') j ON j.key=im.id
 WHERE f.projectId=?1 AND f.isPublished AND NOT f.isDraft AND NOT f.isArchived AND l.isPublished AND NOT l.isArchived
 AND json_extract(j.value,'$.imageRevisionId')=ir.id AND json_extract(j.value,'$.isPublished')=1
 UNION SELECT pi.imageRevisionId,json_extract(p.profile,'$.name.en'),NULL,NULL,NULL FROM personImage pi
 JOIN person p ON p.id=pi.personId
 JOIN imageRevision ir ON ir.id=pi.imageRevisionId JOIN image im ON im.id=ir.imageId AND NOT im.isArchived
 WHERE pi.projectId=?1`

// Restrict gallery contents to the actor's explicitly managed projects.
export const managedGallery = gallery
  .replace('f.projectId=?1', 'f.projectId IN (SELECT value FROM json_each(?1))')
  .replace('pi.projectId=?1', 'pi.projectId IN (SELECT value FROM json_each(?1))')

// Published portrait grants travel with the person, never with an unrelated appearance.
export const grantedPortrait = `EXISTS(
 SELECT 1 FROM personImagePublication pub
 JOIN imageRevision ir ON ir.id=pub.imageRevisionId
 JOIN image im ON im.id=ir.imageId AND NOT im.isArchived
 WHERE pub.personId=p.id AND pub.projectId=p.projectId
 AND pub.imageRevisionId=json_extract(p.profile,'$.portrait'))`

/** Reject media from other projects or withdrawn gallery entries.
 * @param db Authorized database
 * @param projectId Managed project
 * @param images Requested revisions
 * @returns Nothing after checking the selection
 */
export async function checkImages(
  db: Awaited<ReturnType<typeof access>>['db'],
  projectId: string,
  images: string[],
): Promise<void> {
  const ids = [...new Set(images.filter(Boolean))]
  if (!ids.length) return
  const count = await db
    .prepare(
      `SELECT count(DISTINCT id) n FROM (${gallery}) WHERE id IN(SELECT value FROM json_each(?2))`,
    )
    .bind(projectId, JSON.stringify(ids))
    .first<number>('n')
  if (count !== ids.length) error(400, 'Choose available project images')
}
