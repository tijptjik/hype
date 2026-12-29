// DOMAIN
import { profile, appearance, resolveAppearance } from '../../people/model'
import { displayLinkValue, listItems } from '../../properties/value'
// NAVIGATION
import { getAdminMapHref } from '../../navigation/adminMapLink'
// DATA
import details from './editionDetails.json'
import legacy from './legacy.json'
// TYPES
import type { D1Database } from '@cloudflare/workers-types'

// TOC • public edition discovery • listing projection • permanent links
type Edition = {
  id: string
  project: string
  layer: string | null
  title: string
  intro: string
  start: string
  end: string
  admission: string | null
  zone: string
  year: string
  venue: string | null
}
type Row = {
  layerId: string
  projectCode: string
  id: string
  cover: string | null
  title: string
  address: string | null
  venueName: string | null
  venueAddress: string | null
  linked: number
  fields: string
  times: string
}

// An explicit series convention prevents unrelated programmes in a project joining the archive.
const editions = `SELECT e.id,p.id project,NULL layer,
 json_extract(e.content,'$.translations.en.title') title,
 coalesce(nullif(json_extract(e.content,'$.translations.en.description'),''),(
 SELECT i.description FROM programmeLayer pl JOIN layer l ON l.id=pl.layerId
 JOIN layerI18n i ON i.layerId=l.id AND i.locale='en' WHERE pl.programmeId=e.id
 AND l.projectId=p.id AND l.isPublished AND NOT l.isArchived ORDER BY l.rank,l.id LIMIT 1),'') intro,
 e.start,e.end,json_extract(e.content,'$.admission') admission,p.timeZone zone,
 CASE WHEN e.id=?1 THEN '' ELSE substr(e.start,1,4) END year,
 (SELECT group_concat(v.name,' · ') FROM eventLocation el JOIN eventVenue v ON v.id=el.locationId WHERE el.eventId=e.id) venue
 FROM eventPublic pub JOIN event e ON e.id=pub.id JOIN project p ON p.id=e.projectId
 JOIN organisation o ON o.id=p.organisationId AND NOT o.isArchived
 WHERE e.parentId IS NULL AND e.type IN ('programme','event')
 AND (e.id=?1 OR (p.code=?1 AND e.type='programme' AND e.id=p.code||'-'||substr(e.start,1,4)))
 AND (NOT EXISTS(SELECT 1 FROM programmeLayer WHERE programmeId=e.id) OR EXISTS(
 SELECT 1 FROM programmeLayer pl JOIN layer l ON l.id=pl.layerId WHERE pl.programmeId=e.id
 AND l.projectId=p.id AND l.isPublished AND NOT l.isArchived))
 UNION ALL
 SELECT '',p.id,l.id,i.name,li.description,json_extract(j.value,'$.date'),json_extract(j.value,'$.date'),
 NULL,p.timeZone,substr(json_extract(j.value,'$.date'),1,4),NULL
 FROM json_each(?2) j JOIN project p ON p.id=json_extract(j.value,'$.project')
 JOIN organisation o ON o.id=p.organisationId AND NOT o.isArchived
 JOIN projectI18n i ON i.projectId=p.id AND i.locale='en'
 JOIN layer l ON l.projectId=p.id AND l.id=json_extract(j.value,'$.layer')
 JOIN layerI18n li ON li.layerId=l.id AND li.locale='en'
 WHERE p.code=?1 AND p.isPublished AND NOT p.isArchived AND l.isPublished AND NOT l.isArchived
 AND NOT EXISTS(SELECT 1 FROM event e LEFT JOIN programmeLayer pl ON pl.programmeId=e.id
 WHERE e.projectId=p.id AND (pl.layerId=l.id OR e.id=p.code||'-'||substr(json_extract(j.value,'$.date'),1,4)))
 ORDER BY start DESC`

// Claimed occurrences suppress the original start even when the replacement is hidden.
const listings = `WITH members AS (
 SELECT f.id,NULL time FROM feature f WHERE f.layerId=?1 AND ?1 IS NOT NULL
 UNION ALL
 SELECT st.featureId,json_extract(j.value,'$.start') FROM programmeStop st
 JOIN eventSchedule s ON s.id=st.scheduleId JOIN json_each(s.content,'$.starts') j
 WHERE st.programmeId=?2 AND NOT coalesce(json_extract(j.value,'$.cancelled'),0)
 AND NOT EXISTS(SELECT 1 FROM event r WHERE r.scheduleId=s.id
 AND r.serviceDay=json_extract(j.value,'$.day') AND r.slotKey=json_extract(j.value,'$.key'))
 UNION ALL
 SELECT ef.featureId,r.start FROM event r JOIN eventPublic pub ON pub.id=r.id
 JOIN eventFeature ef ON ef.eventId=r.id
 WHERE (r.parentId=?2 OR r.id=?2) AND (r.scheduleId IS NULL OR EXISTS(
 SELECT 1 FROM programmeStop st WHERE st.scheduleId=r.scheduleId AND st.programmeId=?2 AND st.featureId=ef.featureId))
 )
 SELECT f.id,f.layerId,(SELECT code FROM project WHERE id=f.projectId) projectCode,CASE WHEN f.nameTemplate IS NULL THEN i.title ELSE i.baseName END title,
 i.displayAddress address,fl.featureId IS NOT NULL linked,
 factsText.name venueName,placeText.displayAddress venueAddress,json_group_array(DISTINCT m.time) times,
 (SELECT ir.id FROM featureRevisionImage pin
 JOIN featureRevision r ON r.id=pin.featureRevisionId AND r.featureId=f.id
 JOIN featureImage fi ON fi.featureId=f.id AND fi.imageId=pin.imageId AND fi.isPublished
 JOIN image i ON i.id=fi.imageId AND NOT i.isArchived
 JOIN imageRevision ir ON ir.id=pin.imageRevisionId AND ir.imageId=i.id
 JOIN imageAssetVersion av ON av.id=ir.assetVersionId AND av.imageId=i.id
 JOIN project projectOwner ON projectOwner.id=f.projectId AND projectOwner.organisationId=f.organisationId
 JOIN organisation org ON org.id=f.organisationId AND org.isPublished AND NOT org.isArchived
 JOIN json_each(r.content,'$.gallery.entries') entry ON entry.key=i.id
 WHERE pin.featureRevisionId=f.currentRevisionId AND fi.intent='canonical' AND pin.intent='canonical'
 AND json_extract(entry.value,'$.imageRevisionId')=ir.id AND json_extract(entry.value,'$.isPublished')=1
 ORDER BY pin.position LIMIT 1) cover,
 (SELECT json_group_object(p.key,coalesce(vi.value,t.value,fp.value,CASE WHEN p.dataType='link' THEN fp.valueJson END))
 FROM featureProperty fp JOIN property p ON p.id=fp.propertyId AND p.projectId=f.projectId
 JOIN projectProperty pp ON pp.projectId=f.projectId AND pp.propertyId=p.id AND pp.isEnabled
 JOIN layerProperty lp ON lp.layerId=f.layerId AND lp.propertyId=p.id AND lp.isVisible
 LEFT JOIN featurePropertyI18n t ON t.featureId=f.id AND t.propertyId=p.id AND t.locale='en'
 LEFT JOIN propertyValue v ON v.id=fp.propertyValueId AND v.propertyId=p.id
 LEFT JOIN propertyValueI18n vi ON vi.propertyValueId=v.id AND vi.locale='en'
 WHERE fp.featureId=f.id AND p.audience='public' AND p.key IN
 ('country','bookTitle','author','authorBio','synopsis','readerName','readerBio','performer','performerBio','host','publicationDate','awards','editionSources')) fields
 FROM members m JOIN feature f ON f.id=m.id JOIN layer l ON l.id=f.layerId AND l.projectId=f.projectId
 JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
 -- Use accepted revisions for the linked identity and the public event venue boundary.
 LEFT JOIN featureLocation fl ON fl.featureId=f.id
 LEFT JOIN eventVenue visible ON visible.id=fl.locationId
 LEFT JOIN locationRevision facts ON facts.id=fl.factsRevisionId AND facts.locationId=visible.id AND facts.origin='saanseoi'
 LEFT JOIN locationRevision place ON place.id=fl.locationRevisionId AND place.locationId=visible.id AND place.origin='saanseoi'
 LEFT JOIN locationRevisionI18n factsText ON factsText.revisionId=facts.id AND factsText.locale='en'
 LEFT JOIN locationRevisionI18n placeText ON placeText.revisionId=place.id AND placeText.locale='en'
 WHERE f.projectId=?3 AND f.isPublished AND NOT f.isArchived AND NOT f.isDraft
 AND l.isPublished AND NOT l.isArchived GROUP BY f.id ORDER BY i.title,f.id`

/** Derive a single safe path segment.
 * @param value Public label
 * @returns Lower-case slug
 */
function slug(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

/** Load just the published material for one route.
 * @param db Request binding
 * @param path Validated code, optional year and listing
 * @returns Public view or null for every missing or ineligible route
 */
export async function programme(db: D1Database, path: string[]) {
  const [code, segment, detail] = path
  const rows = (
    await db.prepare(editions).bind(code, JSON.stringify(legacy)).all<Edition>()
  ).results.filter(e => e.title)
  const annual = rows.filter(e => e.year)
  const options = annual.length ? annual : rows
  const year = annual.length ? segment : undefined
  const key = annual.length ? detail : segment
  if (!annual.length && detail) return null
  const edition = options.find(e => year === undefined || e.year === year)
  if (!edition || options.some(e => e.project !== edition.project)) return null
  // Confirmed edition terms fill gaps in imported snapshots only.
  const supplement = Object.entries(details).find(
    ([id, value]) => id === edition.id && value.project === edition.project,
  )?.[1]
  if (!edition.admission && supplement) edition.admission = supplement.admission
  const base = '/' + code + (edition.year ? '/' + edition.year : '')
  const fallback = legacy.find(l => l.layer === edition.layer)
  // Check schema capability for databases awaiting the additive People migration.
  const blockedPhotos = new Set<string>()
  const credits = new Map<string, ReturnType<typeof resolveAppearance>>()
  if (
    await db
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='personAppearance'",
      )
      .first()
  ) {
    // Historical credits remain valid only for the original layer in its matching annual programme.
    const archive = legacy.find(
      l =>
        l.project === edition.project && edition.id === code + '-' + l.date.slice(0, 4),
    )
    // Never select the private address or the additional gallery from the profile.
    const rows = await db
      .prepare(`SELECT a.featureId,a.role,a.overrides,
      json_remove(p.profile,'$.email','$.images') profile,
      (SELECT json_group_array(pin.imageRevisionId) FROM featureRevisionImage pin
       JOIN featureRevision r ON r.id=pin.featureRevisionId AND r.featureId=f.id
       JOIN featureImage fi ON fi.featureId=f.id AND fi.imageId=pin.imageId AND fi.isPublished
       JOIN image im ON im.id=fi.imageId AND NOT im.isArchived
       JOIN imageRevision ir ON ir.id=pin.imageRevisionId AND ir.imageId=im.id
       JOIN organisation org ON org.id=f.organisationId AND org.isPublished AND NOT org.isArchived
       JOIN json_each(r.content,'$.gallery.entries') j ON j.key=im.id
       WHERE pin.featureRevisionId=f.currentRevisionId AND json_extract(j.value,'$.imageRevisionId')=ir.id AND json_extract(j.value,'$.isPublished')=1) images
      FROM personAppearance a JOIN feature f ON f.id=a.featureId AND f.projectId=a.projectId
      LEFT JOIN person p ON p.id=a.personId AND p.projectId=a.projectId
      WHERE a.projectId=?1 AND (a.edition=?2 OR (a.edition='layer-'||?3 AND f.layerId=?3 AND EXISTS (
       SELECT 1 FROM programmeLayer pl WHERE pl.programmeId=?2 AND pl.layerId=?3)))
       AND f.isPublished AND NOT f.isDraft AND NOT f.isArchived
       ORDER BY a.edition=?2`)
      .bind(
        edition.project,
        edition.id || 'layer-' + edition.layer,
        archive?.layer ?? null,
      )
      .all<{
        featureId: string
        role: string
        profile: string | null
        overrides: string
        images: string
      }>()
    for (const row of rows.results) {
      const source = profile.safeParse(JSON.parse(row.profile || 'null'))
      const override = appearance.safeParse(JSON.parse(row.overrides))
      const resolved =
        source.success && override.success
          ? resolveAppearance(source.data, override.data)
          : null
      if (resolved && !JSON.parse(row.images).includes(resolved.portrait))
        resolved.portrait = ''
      if (
        row.role === 'reader' &&
        (!resolved ||
          !override.success ||
          override.data.portrait !== undefined ||
          resolved.portrait)
      )
        blockedPhotos.add(row.featureId)
      credits.set(row.featureId + '/' + row.role, resolved)
    }
  }
  const stops = (
    await db
      .prepare(listings)
      .bind(edition.layer, edition.id, edition.project)
      .all<Row>()
  ).results.map(row => {
    const p: Record<string, string> = JSON.parse(row.fields)
    const title = p.bookTitle || row.title || 'Listing'
    const writer = credits.get(row.id + '/author')
    const reader = credits.get(row.id + '/reader')
    const performer = credits.get(row.id + '/performer')
    const sources = displayLinkValue({ cardinality: 'many' }, p.editionSources, ['en'])
    const starts: string[] = JSON.parse(row.times)
    return {
      id: row.id,
      map:
        'https://hype.hk' +
        getAdminMapHref(
          { organisation: [], project: [row.projectCode], layer: [row.layerId] },
          'feature',
          row.id,
        ),
      cover:
        row.cover && (p.bookTitle || p.author)
          ? 'https://hype.hk/api/images/revisions/' +
            encodeURIComponent(row.cover) +
            '?t=c_fit,h_1024,w_1024'
          : undefined,
      blockPreviewPhoto: blockedPhotos.has(row.id),
      portrait: reader?.portrait
        ? 'https://hype.hk/api/images/revisions/' +
          encodeURIComponent(reader.portrait) +
          '?t=c_fill,h_256,w_256'
        : undefined,
      slug: slug(p.country || title) || 'listing',
      title,
      country: p.country,
      awards: listItems(p.awards),
      publicationDate: p.publicationDate,
      host: p.host,
      sources: sources.kind === 'links' ? sources.links : [],
      writer,
      readerCredit: reader,
      performer,
      author: writer === undefined ? p.author : writer?.name.en,
      authorBio: writer === undefined ? p.authorBio : writer?.bio.en,
      synopsis: p.synopsis,
      reader: reader === undefined ? p.readerName || p.performer : reader?.name.en,
      bio: reader === undefined ? p.readerBio || p.performerBio : reader?.bio.en,
      // The archive retains its published address snapshot while awaiting a binding.
      venue:
        edition.project !== 'vGBvWfSZNELM' || fallback
          ? row.address
          : row.linked
            ? [row.venueName, row.venueAddress].filter(Boolean).join(', ')
            : null,
      times:
        fallback?.times ??
        starts
          .filter(Boolean)
          .sort()
          .map(t =>
            t.slice(0, 10) === edition.start.slice(0, 10)
              ? t.slice(11, 16)
              : t.replace('T', ' '),
          ),
    }
  })
  const used = new Set<string>()
  for (const stop of stops) {
    const label = stop.slug
    let n = 1
    while (used.has(stop.slug)) stop.slug = label + '-' + ++n
    used.add(stop.slug)
  }
  const selected = stops.find(s => s.slug === key)
  if (key && !selected) return null
  return { edition, base, years: annual.map(e => e.year), code, stops, selected }
}
