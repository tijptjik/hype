import { creditName } from '../../people/honorific'
// DOMAIN
import {
  profile,
  appearance,
  resolveAppearance,
  peopleValues,
} from '../../people/model'
import { displayLinkValue, listItems } from '../../properties/value'
// NAVIGATION
import { getAdminMapHref } from '../../navigation/adminMapLink'
// DATA
import { siteTemplate } from './template'
import details from './editionDetails.json'
import legacy from './legacy.json'
// TYPES
import type { Language } from './language'
import type { D1Database } from '@cloudflare/workers-types'

// TOC • public edition discovery • listing projection • permanent links
type Edition = {
  siteCode: string
  micrositeTemplate: string | null
  id: string
  project: string
  layer: string | null
  title: string
  artworkRevisionId: string | null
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
  translatedTitle: string | null
  address: string | null
  venueName: string | null
  venueAddress: string | null
  linked: number
  fields: string
  readings: string
  times: string
}

// An explicit series convention prevents unrelated programmes in a project joining the archive.
const editions = `SELECT e.id,p.id project,NULL layer,
 CASE WHEN e.type='programme' AND e.id=p.code||'-'||substr(e.start,1,4) THEN p.code ELSE e.id END siteCode,
 CASE WHEN e.type='programme' THEN json_extract(e.content,'$.micrositeTemplate') END micrositeTemplate,
 coalesce(nullif(json_extract(e.content,'$.translations.'||?3||'.title'),''),json_extract(e.content,'$.translations.en.title')) title,
 coalesce(nullif(json_extract(e.content,'$.translations.'||?3||'.description'),''),nullif(json_extract(e.content,'$.translations.en.description'),''),(
 SELECT coalesce(nullif(local.description,''),i.description) FROM programmeLayer pl JOIN layer l ON l.id=pl.layerId
 JOIN layerI18n i ON i.layerId=l.id AND i.locale='en' LEFT JOIN layerI18n local ON local.layerId=l.id AND local.locale=?3 WHERE pl.programmeId=e.id
 AND l.projectId=p.id AND l.isPublished AND NOT l.isArchived ORDER BY l.rank,l.id LIMIT 1),'') intro,
 e.start,e.end,json_extract(e.content,'$.admission') admission,p.timeZone zone,
 CASE WHEN e.id=?1 THEN '' ELSE substr(e.start,1,4) END year,
 (SELECT group_concat(v.name,' · ') FROM eventLocation el JOIN eventVenue v ON v.id=el.locationId WHERE el.eventId=e.id) venue,json_extract(e.content,'$.artworkRevisionId') artworkRevisionId
 FROM eventPublic pub JOIN event e ON e.id=pub.id JOIN project p ON p.id=e.projectId
 JOIN organisation o ON o.id=p.organisationId AND NOT o.isArchived
 WHERE e.parentId IS NULL AND e.type IN ('programme','event')
 AND e.status='published' AND p.isPublished AND NOT p.isArchived AND e.scheduleId IS NULL
 AND json_extract(e.content,'$.purpose') IS NULL
 AND (?1 IS NULL OR e.id=?1 OR (p.code=?1 AND e.type='programme' AND e.id=p.code||'-'||substr(e.start,1,4)))
 AND (e.projectId!='hypeIndex001' OR EXISTS(SELECT 1 FROM eventClaimable WHERE id=e.id))
 UNION ALL
 SELECT '',p.id,l.id,p.code,json_extract(j.value,'$.micrositeTemplate'),coalesce(nullif(pi.name,''),i.name),coalesce(nullif(loc.description,''),li.description),json_extract(j.value,'$.date'),json_extract(j.value,'$.date'),
 NULL,p.timeZone,substr(json_extract(j.value,'$.date'),1,4),NULL,NULL
 FROM json_each(?2) j JOIN project p ON p.id=json_extract(j.value,'$.project')
 JOIN organisation o ON o.id=p.organisationId AND NOT o.isArchived
 JOIN projectI18n i ON i.projectId=p.id AND i.locale='en'
 JOIN layer l ON l.projectId=p.id AND l.id=json_extract(j.value,'$.layer')
 JOIN layerI18n li ON li.layerId=l.id AND li.locale='en'
 LEFT JOIN projectI18n pi ON pi.projectId=p.id AND pi.locale=?3
 LEFT JOIN layerI18n loc ON loc.layerId=l.id AND loc.locale=?3
 WHERE (?1 IS NULL OR p.code=?1) AND p.isPublished AND NOT p.isArchived AND l.isPublished AND NOT l.isArchived
 AND NOT EXISTS(SELECT 1 FROM event e LEFT JOIN programmeLayer pl ON pl.programmeId=e.id
 WHERE e.projectId=p.id AND (pl.layerId=l.id OR e.id=p.code||'-'||substr(json_extract(j.value,'$.date'),1,4)))
 ORDER BY start DESC`

// Claimed occurrences suppress the original start even when the replacement is hidden.
const listings = `WITH members AS (
 SELECT f.id,NULL time,NULL eventId FROM feature f WHERE f.layerId=?1 AND ?1 IS NOT NULL
 UNION ALL
 SELECT st.featureId,json_extract(j.value,'$.start'),NULL FROM programmeStop st
 JOIN eventSchedule s ON s.id=st.scheduleId JOIN json_each(s.content,'$.starts') j
 WHERE st.programmeId=?2 AND NOT coalesce(json_extract(j.value,'$.cancelled'),0)
 AND NOT EXISTS(SELECT 1 FROM event r WHERE r.scheduleId=s.id
 AND r.serviceDay=json_extract(j.value,'$.day') AND r.slotKey=json_extract(j.value,'$.key'))
 UNION ALL
 SELECT ef.featureId,r.start,r.id FROM event r JOIN eventPublic pub ON pub.id=r.id
 JOIN eventFeature ef ON ef.eventId=r.id
 WHERE ((r.scheduleId IS NULL AND (r.parentId=?2 OR r.id=?2)) OR EXISTS(
 SELECT 1 FROM programmeStop st WHERE st.scheduleId=r.scheduleId AND st.programmeId=?2 AND st.featureId=ef.featureId))
 )
 SELECT f.id,f.layerId,(SELECT code FROM project WHERE id=f.projectId) projectCode,CASE WHEN f.nameTemplate IS NULL THEN i.title ELSE i.baseName END title,
 CASE WHEN f.nameTemplate IS NULL THEN local.title ELSE local.baseName END translatedTitle,
 coalesce(nullif(local.displayAddress,''),i.displayAddress) address,fl.featureId IS NOT NULL linked,
 coalesce(nullif(fn.name,''),factsText.name) venueName,coalesce(nullif(pa.displayAddress,''),placeText.displayAddress) venueAddress,json_group_array(DISTINCT m.time) times,
 json_group_array(json_object('id',m.eventId,'start',m.time)) readings,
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
 (SELECT json_group_object(p.key,json_array(coalesce(vi.value,t.value,fp.value,CASE WHEN p.dataType='link' THEN fp.valueJson END),
  coalesce(nullif(lv.value,''),nullif(lt.value,''))))
 FROM featureProperty fp JOIN property p ON p.id=fp.propertyId AND p.projectId=f.projectId
 JOIN projectProperty pp ON pp.projectId=f.projectId AND pp.propertyId=p.id AND pp.isEnabled
 JOIN layerProperty lp ON lp.layerId=f.layerId AND lp.propertyId=p.id AND lp.isVisible
 LEFT JOIN featurePropertyI18n t ON t.featureId=f.id AND t.propertyId=p.id AND t.locale='en'
 LEFT JOIN propertyValue v ON v.id=fp.propertyValueId AND v.propertyId=p.id
 LEFT JOIN propertyValueI18n vi ON vi.propertyValueId=v.id AND vi.locale='en'
 LEFT JOIN propertyValueI18n lv ON lv.propertyValueId=v.id AND lv.locale=?4
 LEFT JOIN featurePropertyI18n lt ON lt.featureId=f.id AND lt.propertyId=p.id AND lt.locale=?4
 WHERE fp.featureId=f.id AND p.audience='public' AND p.key IN
 ('country','bookTitle','author','authorBio','synopsis','readerName','readerBio','performer','performerBio','host','publicationDate','awards','hardcover','bookazine','editionSources')) fields
 FROM members m JOIN feature f ON f.id=m.id JOIN layer l ON l.id=f.layerId AND l.projectId=f.projectId
 JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
 LEFT JOIN featureI18n local ON local.featureId=f.id AND local.locale=?4
 -- Use accepted revisions for the linked identity and the public event venue boundary.
 LEFT JOIN featureLocation fl ON fl.featureId=f.id
 LEFT JOIN eventVenue visible ON visible.id=fl.locationId
 LEFT JOIN locationRevision facts ON facts.id=fl.factsRevisionId AND facts.locationId=visible.id AND facts.origin='saanseoi'
 LEFT JOIN locationRevision place ON place.id=fl.locationRevisionId AND place.locationId=visible.id AND place.origin='saanseoi'
 LEFT JOIN locationRevisionI18n factsText ON factsText.revisionId=facts.id AND factsText.locale='en'
 LEFT JOIN locationRevisionI18n placeText ON placeText.revisionId=place.id AND placeText.locale='en'
 LEFT JOIN locationRevisionI18n fn ON fn.revisionId=facts.id AND fn.locale=?4
 LEFT JOIN locationRevisionI18n pa ON pa.revisionId=place.id AND pa.locale=?4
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

/** List one newest public edition per routable site using the same eligibility query.
 * @param db Public database
 * @param locale Requested content language
 * @returns Published site links, omitting ambiguous project collisions
 */
export async function directory(db: D1Database, locale: Language) {
  const { results } = await db
    .prepare(editions)
    .bind(null, JSON.stringify(legacy), locale)
    .all<Edition>()
  const sites = new Map<string, Edition | null>()
  for (const row of results) {
    if (!row.title || !/^[a-zA-Z0-9_-]{1,100}$/.test(row.siteCode)) continue
    const prior = sites.get(row.siteCode)
    if (prior === undefined) sites.set(row.siteCode, row)
    else if (prior?.project !== row.project) sites.set(row.siteCode, null)
    else if (!prior.year && row.year) sites.set(row.siteCode, row)
  }
  return [...sites.values()].filter((row): row is Edition => !!row)
}

/** Load just the published material for one route.
 * @param db Request binding
 * @param locale Requested public content language
 * @param path Validated code, optional year and listing
 * @returns Public view or null for every missing or ineligible route
 */
export async function programme(
  db: D1Database,
  path: string[],
  locale: Language = 'en',
) {
  const [code, segment, detail] = path
  const rows = (
    await db.prepare(editions).bind(code, JSON.stringify(legacy), locale).all<Edition>()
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
  // Historical credits and venue snapshots belong to the matching annual edition.
  const archive = legacy.find(
    l =>
      l.project === edition.project && edition.id === code + '-' + l.date.slice(0, 4),
  )
  // Explicit programme choices override the configured legacy edition default.
  const template = siteTemplate(edition.project, edition.id, edition.micrositeTemplate)
  // Check schema capability for databases awaiting the additive People migration.
  const blockedPhotos = new Set<string>()
  type Credit = NonNullable<ReturnType<typeof resolveAppearance>>
  const groups = new Map<string, Map<string, Credit[]>>()
  /** Keep explicit empty and unpublished lineups scoped to the assigned resource.
   * @param featureId Feature or empty for standalone event credits
   * @param eventId Reading or empty for edition defaults
   * @returns Ordered role assignments
   */
  function group(featureId: string, eventId = ''): Map<string, Credit[]> {
    const key = JSON.stringify([featureId, eventId])
    if (!groups.has(key)) groups.set(key, new Map())
    return groups.get(key)!
  }
  if (
    await db
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='personAppearance'",
      )
      .first()
  ) {
    // Pre-publication databases must fail closed for portrait discovery.
    const portraitGrants = await db
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='personImagePublication'",
      )
      .first()
    // Never select the private address or the additional gallery from the profile.
    const modern = await db
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type='view' AND name='currentAppearance'",
      )
      .first()
    const rows = await db
      .prepare(`SELECT a.edition,a.eventId,a.position,a.featureId,a.role,a.overrides,a.personId IS NULL unlinked,
      json_remove(p.profile,'$.email','$.images','$.review') profile,
      ${
        portraitGrants
          ? `EXISTS(SELECT 1 FROM personImagePublication pub JOIN imageRevision ir ON ir.id=pub.imageRevisionId
       JOIN image im ON im.id=ir.imageId AND NOT im.isArchived WHERE pub.personId=p.id AND pub.projectId=CASE
       WHEN json_extract(a.overrides,'$.portrait') IS NOT NULL THEN a.projectId ELSE p.projectId END
       AND pub.imageRevisionId=coalesce(json_extract(a.overrides,'$.portrait'),json_extract(p.profile,'$.portrait')))`
          : '0'
      } portraitApproved,
      (SELECT json_group_array(pin.imageRevisionId) FROM featureRevisionImage pin
       JOIN featureRevision r ON r.id=pin.featureRevisionId AND r.featureId=f.id
       JOIN featureImage fi ON fi.featureId=f.id AND fi.imageId=pin.imageId AND fi.isPublished
       JOIN image im ON im.id=fi.imageId AND NOT im.isArchived
       JOIN imageRevision ir ON ir.id=pin.imageRevisionId AND ir.imageId=im.id
       JOIN organisation org ON org.id=f.organisationId AND org.isPublished AND NOT org.isArchived
       JOIN json_each(r.content,'$.gallery.entries') j ON j.key=im.id
       WHERE pin.featureRevisionId=f.currentRevisionId AND json_extract(j.value,'$.imageRevisionId')=ir.id AND json_extract(j.value,'$.isPublished')=1) images
      FROM ${modern ? 'currentAppearance' : "(SELECT *,'' eventId,0 position FROM personAppearance)"} a LEFT JOIN feature f ON f.id=a.featureId AND f.projectId=a.projectId
      LEFT JOIN person p ON p.id=a.personId
      WHERE a.projectId=?1 AND (a.edition=?2 OR (a.edition='layer-'||?3 AND f.layerId=?3 AND EXISTS (
       SELECT 1 FROM programmeLayer pl WHERE pl.programmeId=?2 AND pl.layerId=?3)))
       AND ((f.isPublished AND NOT f.isDraft AND NOT f.isArchived) OR (a.featureId='' AND a.eventId!=''))
       ${
         modern
           ? `AND (a.featureId='' OR EXISTS(SELECT 1 FROM layerPeopleField l WHERE l.projectId=a.projectId AND l.layerId=f.layerId AND l.role=a.role))
       AND (a.eventId='' OR EXISTS(SELECT 1 FROM eventPublic pub JOIN event e ON e.id=pub.id
         WHERE e.id=a.eventId AND e.projectId=a.projectId AND coalesce(e.parentId,e.id)=?2
         AND (a.featureId='' OR EXISTS(SELECT 1 FROM eventFeature ef WHERE ef.eventId=e.id AND ef.featureId=a.featureId))))`
           : ''
       }
       ORDER BY a.edition=?2,a.position`)
      .bind(
        edition.project,
        edition.id || 'layer-' + edition.layer,
        archive?.layer ?? null,
      )
      .all<{
        eventId: string
        position: number | null
        featureId: string
        role: string
        portraitApproved: number
        unlinked: number
        profile: string | null
        overrides: string
        images: string
      }>()
    for (const row of rows.results) {
      // A reviewed ensemble can have a display credit without a Person identity.
      const source = profile.safeParse(
        row.unlinked &&
          edition.project === 'vGBvWfSZNELM' &&
          row.role === 'performer' &&
          ['elnBook00007', 'elnBook00011', 'eln2025Book013'].includes(row.featureId)
          ? {
              name: JSON.parse(row.overrides).name,
              bio: {},
              portrait: '',
              socials: {},
              published: true,
            }
          : JSON.parse(row.profile || 'null'),
      )
      const override = appearance.safeParse(JSON.parse(row.overrides))
      const resolved =
        source.success && override.success
          ? resolveAppearance(source.data, override.data)
          : null
      if (
        resolved &&
        !(
          row.portraitApproved &&
          source.success &&
          override.success &&
          (override.data.portrait ?? source.data.portrait) === resolved.portrait
        ) &&
        !JSON.parse(row.images).includes(resolved.portrait)
      )
        resolved.portrait = ''
      const roles = group(row.featureId, row.eventId)
      if (!row.position) roles.set(row.role, [])
      if (resolved) roles.get(row.role)?.push(resolved)
      if (
        !row.eventId &&
        (row.role === 'reader' || row.role === 'performer') &&
        (!resolved ||
          !override.success ||
          override.data.portrait !== undefined ||
          resolved.portrait)
      )
        blockedPhotos.add(row.featureId)
    }
  }
  const stops = (
    await db
      .prepare(listings)
      .bind(edition.layer, edition.id, edition.project, locale)
      .all<Row>()
  ).results.map(row => {
    // Keep English identity keys stable across translated titles and country labels.
    const fields: Record<string, [string, string]> = JSON.parse(row.fields)
    const p: Record<string, string> = Object.fromEntries(
      Object.entries(fields).map(([key, [original, translated]]) => [
        key,
        translated?.trim() || original,
      ]),
    )
    const originalTitle = fields.bookTitle?.[0] || row.title || 'Listing'
    const originalCountry = fields.country?.[0]
    const title = p.bookTitle || row.translatedTitle || originalTitle
    const roles = group(row.id)
    const people = peopleValues(roles)
    const first = (role: string) =>
      roles.has(role) ? (roles.get(role)?.[0] ?? null) : undefined
    const writer = first('author')
    const reading = edition.project === 'vGBvWfSZNELM' && roles.has('performer')
    const reader = first(reading ? 'performer' : 'reader')
    const performer = reading ? undefined : first('performer')
    const sources = displayLinkValue({ cardinality: 'many' }, p.editionSources, [
      locale,
      'en',
    ])
    const linkLocales = [
      locale === 'zh-hant' ? 'zhHant' : locale === 'zh-hans' ? 'zhHans' : 'en',
    ]
    const hardcover = displayLinkValue({ cardinality: 'one' }, p.hardcover, linkLocales)
    const bookazine = displayLinkValue({ cardinality: 'one' }, p.bookazine, linkLocales)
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
        row.cover && template === 'books'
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
      originalTitle,
      originalCountry,
      originalReader:
        reader === undefined
          ? fields.readerName?.[0] || fields.performer?.[0]
          : reader?.name.en,
      slug: slug(originalCountry || originalTitle) || 'listing',
      title,
      country: p.country,
      awards: listItems(p.awards),
      hardcover:
        hardcover.kind === 'links' &&
        /^https:\/\/hardcover\.app\/(books\/|search\?)/.test(
          hardcover.links[0]?.url ?? '',
        )
          ? hardcover.links[0]
          : undefined,
      bookazine:
        bookazine.kind === 'links' &&
        /^https:\/\/bookazine\.com\.hk\/products\/[a-z0-9-]+$/.test(
          bookazine.links[0]?.url ?? '',
        )
          ? bookazine.links[0]
          : undefined,
      publicationDate: p.publicationDate,
      host: p.host,
      sources: sources.kind === 'links' ? sources.links : [],
      people,
      readings: (JSON.parse(row.readings) as { id: string | null; start: string }[])
        .filter(r => r.start)
        .map(r => ({
          ...r,
          time:
            r.start.slice(0, 10) === edition.start.slice(0, 10)
              ? r.start.slice(11, 16)
              : r.start.replace('T', ' '),
          people: r.id
            ? peopleValues(
                new Map([...roles, ...group('', r.id), ...group(row.id, r.id)]),
              )
            : people,
        })),
      writer,
      readerCredit: reader,
      performer,
      author:
        writer === undefined
          ? p.author
          : people.author.rows
              .map(v => creditName(v, locale))
              .filter(Boolean)
              .join(', '),
      authorBio:
        writer === undefined ? p.authorBio : (writer?.bio[locale] ?? writer?.bio.en),
      synopsis: p.synopsis,
      reader:
        reader === undefined
          ? p.readerName || p.performer
          : people[reading ? 'performer' : 'reader'].rows
              .map(v => creditName(v, locale))
              .filter(Boolean)
              .join(', '),
      bio:
        reader === undefined
          ? p.readerBio || p.performerBio
          : (reader?.bio[locale] ?? reader?.bio.en),
      // Preserve the published historical address even after its layer becomes a programme.
      venue:
        edition.project !== 'vGBvWfSZNELM' || fallback || archive?.layer === row.layerId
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
  return {
    locale,
    edition,
    template,
    base,
    people: peopleValues(group('', edition.id)),
    years: annual.map(e => e.year),
    code,
    stops,
    selected,
  }
}
