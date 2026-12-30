// DOMAIN
import { eventPageSize, type EventIndexQuery } from '../../events/indexQuery'
// TYPES
import type { D1Database } from '@cloudflare/workers-types'
import type { EventContent } from '../../events/model'

type ProjectProbe = {
  id: string
  organisationId: string
  hubId: string | null
  isPublished: boolean
  isArchived: boolean
}
type Row = Pick<
  EventContent,
  'type' | 'purpose' | 'parentId' | 'status' | 'start' | 'end' | 'capacity'
> & {
  id: string
  title: string
  projectId: string
  projectName: string
  featureId: string | null
  featureName: string | null
  translationFields?: string
  hasAlt?: number
  image?: string | null
  cover?: string
  viaFeature?: number
  past?: number
  venues: number
}

/** Fetch persisted events only. A null offset requests just the navigation count.
 * @param db Request database
 * @param input Active prisms, filters and pagination
 * @param userId Signed-in actor for delegated grants
 * @param authorize Server policy evaluated against persisted project ancestry
 * @param locale Preferred title language
 * @param canReadFeature Per-feature permission check for indirect Location links. Defaults to denial.
 * @returns Exact count and requested page without private snapshot fields
 */
export async function queryEventIndex(
  db: D1Database,
  { prisms, filters, offset, featureId, locationId }: EventIndexQuery,
  userId: string,
  authorize: (project: ProjectProbe) => 'manager' | 'reader' | null,
  locale: string,
  canReadFeature: (probe: {
    id: string
    projectId: string
    layerId: string
    organisationId: string
    resourceHubId: string | null
    isPublished: boolean
    isArchived: boolean
  }) => boolean = () => false,
): Promise<{ totalCount: number; groupCount: number; rows: Row[] }> {
  // Resolve the deepest selections per branch, retaining unrelated project and organisation branches.
  const projects = await db
    .prepare(`WITH
    organisations AS (SELECT value FROM json_each(?)),
    selected AS (SELECT value FROM json_each(?)),
    layers AS (SELECT projectId FROM layer WHERE id IN (SELECT value FROM json_each(?)))
    SELECT p.id,p.organisationId,o.hubId,p.isPublished,p.isArchived,
      p.id IN (SELECT projectId FROM layers) AS narrow
    FROM project p JOIN organisation o ON o.id=p.organisationId
    WHERE NOT p.isArchived AND EXISTS (SELECT 1 FROM event WHERE projectId=p.id)
    AND (? OR p.id IN selected OR p.id IN (SELECT projectId FROM layers)
      OR (p.organisationId IN organisations AND NOT EXISTS (
        SELECT 1 FROM project sibling WHERE sibling.organisationId=p.organisationId
        AND (sibling.id IN selected OR sibling.id IN (SELECT projectId FROM layers)))))`)
    .bind(
      JSON.stringify(prisms.organisation),
      JSON.stringify(prisms.project),
      JSON.stringify(prisms.layer),
      Number(!Object.values(prisms).some(ids => ids.length)),
    )
    .all<ProjectProbe & { narrow: number }>()
  const scope = []
  for (const p of projects.results) {
    const role = authorize({
      ...p,
      isPublished: !!p.isPublished,
      isArchived: !!p.isArchived,
    })
    if (role) scope.push({ id: p.id, manager: role === 'manager', narrow: p.narrow })
  }
  if (!scope.length) return { totalCount: 0, groupCount: 0, rows: [] }

  // Bind each set once. EXISTS keeps a multi-venue event unique across selected layers.
  const conditions = [
    `(json_extract(s.value,'$.manager') OR e.id IN (SELECT id FROM eventPublic)
    OR EXISTS (SELECT 1 FROM json_each(e.content,'$.permissions') WHERE key=?))`,
    `(NOT json_extract(s.value,'$.narrow') OR EXISTS (
      SELECT 1 FROM eventFeature ef JOIN feature f ON f.id=ef.featureId
      WHERE ef.eventId=e.id AND f.projectId=e.projectId AND f.layerId IN (SELECT value FROM json_each(?))) OR EXISTS (
 SELECT 1 FROM eventLayer WHERE eventId=e.id AND layerId IN (SELECT value FROM json_each(?))))`,
  ]
  const args: (string | number)[] = [
    JSON.stringify(scope),
    userId,
    JSON.stringify(prisms.layer),
    JSON.stringify(prisms.layer),
  ]
  for (const [condition, value] of [
    ['e.type=?', filters.type],
    ['e.purpose=?', filters.purpose],
    ['e.status=?', filters.status],
    ['e.end>?', filters.from && `${filters.from}T00:00`],
    ['e.start<?', filters.to && `${filters.to}T24:00`],
    ['(e.scheduleId IS NOT NULL)=?', filters.scheduled],
    ['(e.capacity IS NOT NULL)=?', filters.limited],
  ] as const) {
    if (value === undefined) continue
    conditions.push(condition)
    args.push(typeof value === 'boolean' ? Number(value) : value)
  }
  if (featureId) {
    // Delegated drafts do not grant access to private venue associations.
    conditions.push(`(json_extract(s.value,'$.manager') OR e.id IN (SELECT id FROM eventPublic))
      AND EXISTS (SELECT 1 FROM eventFeature WHERE eventId=e.id AND featureId=?)`)
    args.push(featureId)
  }
  const direct =
    'EXISTS (SELECT 1 FROM eventLocation el WHERE el.eventId=e.id AND el.locationId=?)'
  if (locationId) {
    // Restrict the indirect path to readable current links in the matching project and layer.
    const linked = await db
      .prepare(`SELECT DISTINCT f.id,f.layerId,f.projectId,p.organisationId,o.hubId resourceHubId,f.isPublished,f.isArchived
      FROM featureLocation fl JOIN feature f ON f.id=fl.featureId JOIN project p ON p.id=f.projectId
      JOIN organisation o ON o.id=p.organisationId JOIN json_each(?) s ON json_extract(s.value,'$.id')=p.id
      WHERE fl.locationId=? AND NOT f.isArchived AND EXISTS(SELECT 1 FROM eventFeature WHERE featureId=f.id)
      AND (NOT json_extract(s.value,'$.narrow') OR f.layerId IN (SELECT value FROM json_each(?)))`)
      .bind(JSON.stringify(scope), locationId, JSON.stringify(prisms.layer))
      .all<Parameters<typeof canReadFeature>[0]>()
    const allowed = linked.results
      .filter(row =>
        canReadFeature({
          ...row,
          isPublished: !!row.isPublished,
          isArchived: !!row.isArchived,
        }),
      )
      .map(row => row.id)
    // A current feature link is not historical venue evidence. Prefer a direct link if both match.
    conditions.push(`(json_extract(s.value,'$.manager') OR e.id IN (SELECT id FROM eventPublic))
      AND (${direct} OR (i.endUtc>unixepoch('now') AND EXISTS(
        SELECT 1 FROM eventFeature ef JOIN feature f ON f.id=ef.featureId
        JOIN featureLocation fl ON fl.featureId=f.id WHERE ef.eventId=e.id AND f.projectId=e.projectId
        AND fl.locationId=? AND f.id IN (SELECT value FROM json_each(?)))))`)
    args.push(locationId, locationId, JSON.stringify(allowed))
  }
  if (filters.q) {
    conditions.push(`(e.id=? OR EXISTS (SELECT 1 FROM json_each(e.content,'$.translations') t
      WHERE instr(lower(json_extract(t.value,'$.title')),lower(?))
      OR instr(lower(json_extract(t.value,'$.description')),lower(?))))`)
    args.push(filters.q, filters.q, filters.q)
  }
  const source = `FROM json_each(?) s JOIN event e ON e.projectId=json_extract(s.value,'$.id')
    ${featureId || locationId ? 'JOIN eventInstant i ON i.id=e.id' : ''} WHERE ${conditions.join(' AND ')}`
  if (offset === null) {
    const totalCount = await db
      .prepare(`SELECT count(*) AS totalCount ${source}`)
      .bind(...args)
      .first<number>('totalCount')
    return { totalCount: totalCount ?? 0, groupCount: 0, rows: [] }
  }

  if (featureId || locationId) {
    // Use the actual linked events, including multi-venue programmes. Sort with UTC
    // instants while keeping the project's wall-clock times for presentation.
    const count = db.prepare(`SELECT count(*) totalCount ${source}`).bind(...args)
    const page = db
      .prepare(`SELECT e.id,e.type,e.purpose,e.parentId,e.status,e.start,e.end,e.capacity,e.projectId,
      null featureId,null featureName,e.projectId projectName,
      (SELECT count(*) FROM eventFeature WHERE eventId=e.id)+(SELECT count(*) FROM eventLocation WHERE eventId=e.id) venues,
      (SELECT json_extract(t.value,'$.title') FROM json_each(e.content,'$.translations') t
        ORDER BY t.key=? DESC,t.key='en' DESC LIMIT 1) title,
      ${locationId ? `NOT ${direct} viaFeature,` : ''}
      i.endUtc<=unixepoch('now') past
      ${source}
      ORDER BY past,CASE WHEN i.endUtc<=unixepoch('now') THEN -i.startUtc ELSE i.startUtc END,e.id LIMIT ? OFFSET ?`)
      .bind(locale, ...(locationId ? [locationId] : []), ...args, eventPageSize, offset)
    const [total, rows] = await db.batch<{ totalCount: number } | Row>([count, page])
    const totalCount = (total.results[0] as { totalCount: number }).totalCount
    return { totalCount, groupCount: totalCount, rows: rows.results as Row[] }
  }
  // Only expose Feature identities to managers or when the entire event is public.
  // Multi-Feature events have no primary Feature and keep one independent row.
  const matches = `WITH matched AS (
    SELECT e.id,e.start,e.end,e.revisionId,e.projectId,CASE WHEN e.type='event' AND
      (json_extract(s.value,'$.manager') OR e.id IN (SELECT id FROM eventPublic))
      THEN (SELECT min(featureId) FROM eventFeature WHERE eventId=e.id HAVING count(*)=1)
      END featureId
    ${source}
  ), keyed AS (
    SELECT *,coalesce('feature:'||featureId,'event:'||id) groupKey FROM matched
  )`
  const direction = filters.descending ? 'DESC' : 'ASC'
  // Page complete groups in the same snapshot as the totals, including empty pages.
  const count = db
    .prepare(`${matches}
    SELECT count(*) totalCount,count(DISTINCT groupKey) groupCount FROM keyed`)
    .bind(...args)
  // Anchor each matching group to its last finish, earliest creation or latest edit.
  // The root and current revision point to immutable change sets, including legacy slots.
  const by = filters.sortBy ?? 'start'
  const title = by === 'title'
  const order = {
    start: filters.descending ? 'max(k.start)' : 'min(k.start)',
    end: 'max(k.end)',
    title: `coalesce(CASE WHEN count(*)>1 THEN
      (SELECT title FROM featureI18n WHERE featureId=k.featureId ORDER BY locale=? DESC,locale='en' DESC,locale LIMIT 1) END,
      min((SELECT json_extract(t.value,'$.title') FROM event ev,json_each(ev.content,'$.translations') t
      WHERE ev.id=k.id ORDER BY t.key=? DESC,t.key='en' DESC,t.key LIMIT 1))) COLLATE NOCASE`,
    createdAt: 'min(julianday(c.createdAt))',
    modifiedAt: 'max(julianday(c.createdAt))',
  }[by]
  const history =
    by === 'createdAt' || by === 'modifiedAt'
      ? `JOIN eventRevision r ON ${by === 'createdAt' ? "r.projectId=k.projectId AND r.kind='event' AND r.resourceId=k.id AND r.previousRevisionId IS NULL" : 'r.id=k.revisionId'}
       JOIN revisionChangeSet c ON c.id=r.changeSetId`
      : ''
  const page = db
    .prepare(`${matches}, groupsPage AS (
    SELECT k.groupKey,${order} sortValue
    FROM keyed k ${history} GROUP BY k.groupKey ORDER BY sortValue ${direction},k.groupKey LIMIT ? OFFSET ?
  )
  SELECT e.id,e.type,e.purpose,e.parentId,e.status,e.start,e.end,e.capacity,e.projectId,k.featureId,
    (SELECT json_group_object(lower(t.key),json_array(
      coalesce(length(trim(json_extract(t.value,'$.title'),char(9,10,13,32,12288))),0)>0,
      coalesce(length(trim(json_extract(t.value,'$.description'),char(9,10,13,32,12288))),0)>0))
      FROM json_each(e.content,'$.translations') t) translationFields,
    EXISTS(SELECT 1 FROM json_each(e.content,'$.translations') t WHERE trim(json_extract(t.value,'$.alt'))<>'') hasAlt,
    coalesce('/api/images/revisions/'||json_extract(e.content,'$.artworkRevisionId')||'?t=c_fill,h_256,w_256',
    (SELECT json_extract(t.value,'$.image') FROM json_each(e.content,'$.translations') t
      WHERE json_extract(t.value,'$.image') LIKE 'https://%' ORDER BY t.key=? DESC,t.key='en' DESC LIMIT 1)) image,
    (SELECT title FROM featureI18n WHERE featureId=k.featureId ORDER BY locale=? DESC,locale='en' DESC,locale LIMIT 1) featureName,
    (SELECT json_extract(t.value,'$.title') FROM json_each(e.content,'$.translations') t
      ORDER BY t.key=? DESC,t.key='en' DESC,t.key LIMIT 1) AS title,
    coalesce((SELECT name FROM projectI18n WHERE projectId=e.projectId ORDER BY locale=? DESC,locale='en' DESC LIMIT 1),e.projectId) AS projectName,
    (SELECT count(*) FROM eventFeature WHERE eventId=e.id)+(SELECT count(*) FROM eventLocation WHERE eventId=e.id) AS venues
    FROM groupsPage g JOIN keyed k ON k.groupKey=g.groupKey JOIN event e ON e.id=k.id
    ORDER BY g.sortValue ${title ? 'COLLATE NOCASE' : ''} ${direction},g.groupKey,e.start ${direction},e.id`)
    .bind(
      ...args,
      ...(title ? [locale, locale] : []),
      eventPageSize,
      offset,
      locale,
      locale,
      locale,
      locale,
    )
  type Totals = { totalCount: number; groupCount: number }
  const [total, rows] = await db.batch<Totals | Row>([count, page])
  return {
    ...(total.results[0] as Totals),
    rows: rows.results as Row[],
  }
}
