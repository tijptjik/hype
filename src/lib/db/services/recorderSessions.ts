// SVELTEKIT
import { error } from '@sveltejs/kit'
// DRIZZLE
import { sql, type SQL } from 'drizzle-orm'
// SERVICES
import { hasResourceLogoStorage } from './resourceLogoSnapshot'
// DOMAIN
import { researchConfigurationVersion } from '#lib/fieldResearch/configuration.js'
import {
  researchProjectAccess,
  researchProjectReadAccess,
} from '#lib/fieldResearch/access.js'
import {
  facilityCategory,
  facilitySymbol,
  facilitySymbols,
} from '#lib/indoor/facilities.js'
import {
  emptyFeatureAddress,
  getAddressDisplay,
  getAddressPresentationLocale,
  type FeatureAddress,
} from '#lib/addresses/featureAddress.js'
import { unnamedRecorderBuilding } from '#lib/fieldResearch/recorder.js'
import { recorderIdentifierTags } from '#lib/fieldResearch/recorderIdentifier.js'
import { researchStreetAddresses } from '#lib/fieldResearch/locationStreets.js'
import { linkedAddressLabels } from './buildingAddressLinks'
import { locationFacilityNames } from '#lib/locations/facilityNames.js'
import { locationReadFields } from './locationReadProjection'
// TYPES
import type { Database } from '#lib/types.js'
import type {
  RecorderLocation,
  RecorderRecord,
  RecorderPlace,
  RecorderMap,
  MapPoint,
  RecorderOption,
  RecorderSession,
} from '#lib/fieldResearch/recorder.js'

// TABLE OF CONTENTS
// 1. Session visibility and ordering
// 2. Assigned Locations and their known ancestors
// 3. Record list and capture

type Actor = Parameters<typeof researchProjectAccess>[0]
type Context = Actor & { db: Database }

/** Limit every mobile operation to visible sessions in the contributor's project scope.
 * @param actor Request identity and current roles. @returns SQL predicate for session alias s.
 */
function visible(actor: Actor) {
  return sql`s.isArchived=0 AND ${researchProjectReadAccess(actor, sql`s.projectId`)}`
}

/** List shared sessions in activity order with a stable tie breaker.
 * @param ctx Request database and identity. @returns Internal session names and capture state.
 */
export async function listRecorderSessions(ctx: Context): Promise<RecorderSession[]> {
  const projectImage = (await hasResourceLogoStorage(ctx.db))
    ? sql`(SELECT h.imageRevisionId FROM project p JOIN image i ON i.id=p.imageId AND i.isArchived=0 JOIN resourceLogoImageHead h ON h.imageId=i.id WHERE p.id=s.projectId)`
    : sql`NULL`
  const rows = await ctx.db.all<
    RecorderOption & {
      projectImageRevision: string | null
      canContribute: number
      updatedAt: string
      completed: number
      version: number
      configured: number
      defaultLayerId: string | null
      choices: string
    }
  >(
    sql`SELECT s.id,s.name,${projectImage} projectImageRevision,${researchProjectAccess(ctx, sql`s.projectId`)} canContribute,s.updatedAt,s.status='completed' completed,s.configurationVersion version,s.layerId defaultLayerId,
      (s.configuration IS NOT NULL AND s.code IS NOT NULL) configured,
      (SELECT json_group_array(json_object('id',l.id,'name',coalesce((SELECT name FROM layerI18n WHERE layerId=l.id ORDER BY locale='en' DESC LIMIT 1),l.id)))
       FROM fieldResearchSessionLayer sl JOIN layer l ON l.id=sl.layerId AND l.projectId=s.projectId AND l.organisationId=s.organisationId AND l.isArchived=0 AND l.historicalSourceLayerId IS NULL WHERE sl.sessionId=s.id) choices
      FROM fieldResearchSession s WHERE ${visible(ctx)} ORDER BY s.updatedAt DESC,s.id`,
  )
  return rows.map(({ version, configured, choices, ...row }) => {
    const layers: RecorderOption[] = JSON.parse(choices)
    let captureIssue: string | null = null
    if (version !== researchConfigurationVersion)
      captureIssue =
        'Update this session to the current schema in Field Sessions before recording.'
    else if (!configured || !layers.length)
      captureIssue = 'Configure the session and a recording layer in Field Sessions.'
    return {
      ...row,
      canContribute: Boolean(row.canContribute),
      layers,
      completed: Boolean(row.completed),
      captureIssue,
    }
  })
}

/** Resolve the organisation for a direct mobile session request.
 * @param ctx Request scope. @param id Session ID. @param includeArchived Allow super-admin archive review. @returns Authorised organisation ID.
 */
async function sessionOrganisation(
  ctx: Context,
  id: string,
  includeArchived = false,
): Promise<string> {
  const row = await ctx.db.get<{ organisationId: string }>(
    sql`SELECT s.organisationId FROM fieldResearchSession s WHERE s.id=${id} AND (s.isArchived=0 OR ${includeArchived && ctx.user.superAdmin ? 1 : 0}) AND ${researchProjectReadAccess(ctx, sql`s.projectId`)}`,
  )
  if (!row) error(403, 'Session unavailable')
  return row.organisationId
}

type LinkedRecorderAddress = {
  label: string | null
  i18n: Record<string, { formattedAddress?: string; streetName?: string }> | null
}

/** Choose a readable address and derive its street and number ordering from the same label.
 * @param source Effective location address. @param linked Current reviewed address labels in priority order.
 * @param kind Location type. @param names Retained names to exclude from address-only subtitles.
 * @returns Display address and natural ordering key, both empty when no address is recorded.
 */
function placeAddress(
  source: FeatureAddress['source'] | undefined,
  links: LinkedRecorderAddress[],
  kind: RecorderPlace['kind'],
  names: Record<string, string>,
): Pick<
  RecorderPlace,
  'address' | 'addressSortKey' | 'streetName' | 'localizedAddresses'
> {
  const value = emptyFeatureAddress()
  const normalizedNames = Object.values(names).map(name => name.trim().toLowerCase())
  const linked = links.map(link => link.label)
  const localizedAddresses: NonNullable<RecorderPlace['localizedAddresses']> = {}
  let address = ''
  if (source) {
    value.source = { ...value.source, ...source }
    const content = source.canonical?.content ?? source.authored
    for (const [locale, tag] of [
      ['en', 'en'],
      ['zhHant', 'zh-hant'],
      ['zhHans', 'zh-hans'],
    ] as const) {
      // Some imported buildings retain a numbered street only in the original formatted label.
      const candidate = (
        getAddressDisplay(value, locale, [], kind) ||
        (source.displayOverrides?.[tag] ?? content?.i18n[tag]?.formattedAddress)
      )?.trim()
      if (candidate && !normalizedNames.includes(candidate.toLowerCase())) {
        address ||= candidate
        if (locale !== 'en') {
          const street = getAddressPresentationLocale(value, locale).streetName
          localizedAddresses[tag] = {
            address: candidate,
            streetName: typeof street === 'string' ? street : undefined,
          }
        }
      }
    }
  }
  // Use reviewed frontages in display order when the location has no label for this script.
  const primary = links.find(link => link.label?.trim())
  for (const tag of ['zh-hant', 'zh-hans'] as const) {
    if (source?.displayOverrides?.[tag] === '') {
      delete localizedAddresses[tag]
      continue
    }
    const translated = primary?.i18n?.[tag]
    if (!localizedAddresses[tag] && translated?.formattedAddress?.trim())
      localizedAddresses[tag] = {
        address: translated.formattedAddress.trim(),
        streetName: translated.streetName,
      }
    const label = localizedAddresses[tag]
    if (label && links.some(link => link.i18n?.[tag]?.streetName !== label.streetName))
      delete label.streetName
  }
  address ||= linked.find(label => label?.trim())?.trim() ?? ''
  const [first] = researchStreetAddresses(address)
  const frontage = [...new Set([address, ...linked])].flatMap(label =>
    label?.trim() ? researchStreetAddresses(label) : [],
  )
  return {
    address,
    localizedAddresses,
    streetName:
      first.street && frontage.every(item => item.street === first.street)
        ? first.street
        : undefined,
    addressSortKey: first.street
      ? [first.street, first.number].join(' ').trim()
      : address,
  }
}

/** Project assigned Locations and their unambiguous, readable building and premises context.
 * @param ctx Request scope. @param id Session ID. @param includeArchived Allow super-admin archive review. @returns Only assignments as selectable search results.
 * @remarks Walk asserted containment through nested parts and merged identities; UNION terminates cycles.
 */
export async function listRecorderLocations(
  ctx: Context,
  id: string,
  includeArchived = false,
): Promise<RecorderLocation[]> {
  const org = await sessionOrganisation(ctx, id, includeArchived)
  const fields = await locationReadFields(
    ctx.db,
    sql`l.id`,
    sql`r.facts`,
    sql`${org}`,
    sql`r.id`,
  )
  type Row = {
    origin: string
    id: string
    kind: RecorderLocation['kind']
    names: string
    category: string | null
  }
  // Resolve only redirect chains when expanding incoming edges, keeping the common child-ID lookup indexed.
  const rows = await ctx.db.all<Row>(sql`WITH RECURSIVE
    redirects(alias,id) AS (
      SELECT id,redirectTargetId FROM location WHERE redirectTargetId IS NOT NULL
      UNION SELECT d.alias,l.redirectTargetId FROM redirects d JOIN location l ON l.id=d.id WHERE l.redirectTargetId IS NOT NULL
    ), aliases(alias,id) AS (
      SELECT d.alias,d.id FROM redirects d JOIN location l ON l.id=d.id WHERE l.state!='redirect'
    ), picked(id) AS (
      SELECT DISTINCT coalesce(a.id,sl.locationId) FROM fieldResearchSessionLocation sl
      LEFT JOIN aliases a ON a.alias=sl.locationId WHERE sl.sessionId=${id}
    ), ancestry(origin,id,kind) AS (
      SELECT l.id,l.id,l.matchingType FROM picked JOIN location l ON l.id=picked.id
      WHERE l.matchingType IN ('building_part','building','premises') AND l.state!='redirect'
        AND (l.state!='manual' OR l.ownerOrganisationId=${org})
      UNION
      SELECT c.origin,p.id,p.matchingType FROM ancestry c
      JOIN locationMembershipHead m ON m.childLocationId IN (SELECT c.id UNION ALL SELECT alias FROM aliases WHERE id=c.id)
      LEFT JOIN aliases a ON a.alias=m.parentLocationId JOIN location p ON p.id=coalesce(a.id,m.parentLocationId)
      WHERE m.assertionState='asserted' AND m.membershipState='current'
        AND (m.effectiveFrom IS NULL OR m.effectiveFrom<=date('now')) AND (m.effectiveTo IS NULL OR m.effectiveTo>date('now'))
        AND (m.scopeOrganisationId=${org} OR (m.scopeOrganisationId IS NULL AND NOT EXISTS (
          SELECT 1 FROM locationMembershipHead scoped WHERE scoped.relationshipId=m.relationshipId AND scoped.scopeOrganisationId=${org}
        ))) AND p.state!='redirect' AND (p.ownerOrganisationId IS NULL OR p.ownerOrganisationId=${org})
        AND ((c.kind='building_part' AND p.matchingType IN ('building_part','building','premises')) OR (c.kind='building' AND p.matchingType='premises'))
    ), labels AS MATERIALIZED (
      SELECT l.id,${fields.names} names,json_extract(r.rawSource,'$.record.rawSource.properties.unit_category') category
      FROM (SELECT DISTINCT id FROM ancestry) reached JOIN location l ON l.id=reached.id
      LEFT JOIN locationRevision r ON r.id=(SELECT current.id FROM locationRevision current WHERE current.locationId=l.id
        AND (l.state!='linked' OR current.origin='saanseoi') ORDER BY current.version DESC LIMIT 1)
    )
    SELECT a.origin,a.id,a.kind,labels.names,labels.category FROM ancestry a JOIN labels ON labels.id=a.id`)
  const groups = new Map<string, Row[]>()
  for (const row of rows) {
    const group = groups.get(row.origin)
    if (group) group.push(row)
    else groups.set(row.origin, [row])
  }
  // Bind the reachable identity set once. Geometry and translated labels use independent D1 budgets.
  const reached = JSON.stringify([...new Set(rows.map(row => row.id))])
  const assets = await ctx.db.all<{
    id: string
    position: string | null
    linked: string
    assetId: string | null
    sourceModelId: string | null
  }>(sql`SELECT l.id,${fields.location} position,
    ${linkedAddressLabels(sql`l.id`, org, true)} linked,e.assetId,e.sourceModelId
    FROM json_each(${reached}) ids JOIN location l ON l.id=ids.value
    LEFT JOIN locationExteriorModel e ON e.locationId=l.id
    LEFT JOIN locationRevisionContent r ON r.id=(SELECT current.id FROM locationRevision current WHERE current.locationId=l.id
      AND (l.state!='linked' OR current.origin='saanseoi') ORDER BY current.version DESC LIMIT 1)`)
  const assetsById = new Map(
    assets.map(row => {
      const position: {
        geometry?: { coordinates: MapPoint }
        address?: FeatureAddress['source']
      } | null = JSON.parse(row.position ?? 'null')
      return [
        row.id,
        {
          position,
          linked: JSON.parse(row.linked) as LinkedRecorderAddress[],
          exteriorUrl:
            row.assetId && row.sourceModelId
              ? `/api/location-exterior/${encodeURIComponent(row.id)}/${row.assetId}/${row.sourceModelId}.gltf`
              : null,
        },
      ] as const
    }),
  )
  const links = await ctx.db.all<
    Omit<RecorderMap, 'calibration'> & {
      locationId: string
      calibrationJson: string | null
    }
  >(sql`WITH reached(id) AS (SELECT value FROM json_each(${reached})),
    links(locationId,mapId,unitId) AS (
      SELECT l.locationId,l.mapId,NULL FROM locationPremisesMap l JOIN reached r ON r.id=l.locationId
      UNION ALL SELECT u.locationId,u.mapId,u.unitId FROM premisesMapUnit u JOIN reached r ON r.id=u.locationId
    ) SELECT links.locationId,m.id,m.name,m.publishedHash hash,links.unitId,
      (SELECT c.calibration FROM locationPlanCalibration c
       JOIN locationPremisesMap owner ON owner.locationId=c.locationId AND owner.mapId=c.mapId
       LEFT JOIN locationExteriorModel exterior ON exterior.locationId=c.locationId
       WHERE c.mapId=m.id AND c.hash=m.publishedHash AND c.assetId=COALESCE(exterior.assetId,'')
       AND c.locationId IN (SELECT id FROM reached)
       ORDER BY c.savedAt DESC,c.revision DESC LIMIT 1) calibrationJson FROM links JOIN premisesMap m ON m.id=links.mapId WHERE m.publishedHash IS NOT NULL ORDER BY m.name,m.id,links.unitId`)
  const maps = new Map<string, RecorderMap[]>()
  for (const { locationId, calibrationJson, ...map } of links) {
    const group = maps.get(locationId) ?? []
    group.push({
      ...map,
      calibration: calibrationJson ? JSON.parse(calibrationJson) : null,
    })
    maps.set(locationId, group)
  }
  /** Choose a readable retained label in any available language.
   * @param row Projected location. @returns Identity and display name.
   */
  function option(row: Row): RecorderPlace {
    const names = locationFacilityNames(row.kind, JSON.parse(row.names ?? '{}'))
    const asset = assetsById.get(row.id)
    const name = [names.en, ...Object.values(names)]
      .map(value => value?.trim())
      .find(value => value && value !== row.id)
    return {
      id: row.id,
      kind: row.kind,
      names,
      ...placeAddress(asset?.position?.address, asset?.linked ?? [], row.kind, names),
      point: asset?.position?.geometry?.coordinates ?? null,
      exteriorUrl: asset?.exteriorUrl ?? null,
      maps: maps.get(row.id) ?? [],
      name: name || (row.kind === 'building' ? unnamedRecorderBuilding : row.id),
    }
  }
  return rows
    .filter(row => row.origin === row.id)
    .map(self => {
      const group = groups.get(self.id) ?? []
      const location = option(self)
      const parent = (kind: Row['kind']) => {
        const matches = group.filter(row => row.id !== self.id && row.kind === kind)
        return matches.length === 1 ? option(matches[0]) : null
      }
      const category = facilityCategory(
        self.category === 'lift' ? 'elevator' : (self.category ?? ''),
        location.name,
      )
      const building = parent('building')
      const displayOverrides = assetsById.get(self.id)?.position?.address
        ?.displayOverrides
      // Mobile selectors can show an assigned part's containing address without duplicating its building facts.
      const inheritAddress =
        self.kind === 'building_part' &&
        !location.address &&
        building?.address &&
        !Object.values(displayOverrides ?? {}).includes('')
      return {
        ...location,
        ...(inheritAddress
          ? {
              address: building.address,
              streetName: building.streetName,
              addressSortKey: building.addressSortKey,
              localizedAddresses: building.localizedAddresses,
            }
          : {}),
        kind: self.kind,
        premises: parent('premises'),
        building,
        iconPath:
          self.kind === 'building_part' && Object.hasOwn(facilitySymbols, category)
            ? facilitySymbol(category, location.name).path
            : null,
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
}

/** Retain the original device identifier when a linked Feature is renamed. */
const originalTitle = sql`(SELECT json_extract(v.content,'$.translations.en.title.value') FROM featureRevision v
  WHERE v.featureId=f.id AND v.previousRevisionId IS NULL ORDER BY v.rowid LIMIT 1)`

export const recorderCaptureTitle = sql`coalesce(r.captureTitle,${originalTitle})`

/** Select the identifier expression supported by this database during rollout.
 * @param db Session database. @returns SQL for the original or separately stored identifier.
 */
export async function captureTitleExpression(db: Database): Promise<SQL> {
  const column = await db.get(
    sql`SELECT 1 FROM pragma_table_info('fieldResearchRecord') WHERE name='captureTitle'`,
  )
  return column ? recorderCaptureTitle : originalTitle
}

/** @param captureTitle Identifier expression supported by the database.
 * @returns Shared card fields for the scoped receipt, Feature, session and layer.
 */
const cardIdentity = (captureTitle: SQL): SQL => sql`s.code,
      coalesce(json_extract(sl.overrides,'$.titleTemplate'),json_extract(s.configuration,'$.titleTemplate')) titleTemplate,
      ${captureTitle} captureTitle`

/** @param captureTitle Capture identifier. @returns Card identity and the first visible photo. */
export const recorderCardFields = (
  captureTitle: SQL,
): SQL => sql`${cardIdentity(captureTitle)},
      (SELECT p.imageRevisionId FROM featureRevisionImage p JOIN image i ON i.id=p.imageId AND i.isArchived=0
       WHERE p.featureRevisionId=f.currentRevisionId ORDER BY (p.intent='canonical') DESC,p.position LIMIT 1) thumbnailRevision`

/** Read all captures for an authorised session in creation order.
 * @param ctx Request scope. @param id Session ID. @returns Record identities, oldest first.
 */
export async function listRecorderRecords(
  ctx: Context,
  id: string,
  includeArchived = false,
): Promise<RecorderRecord[]> {
  await sessionOrganisation(ctx, id)
  // During the archive rollout, older databases contain only active receipts.
  const columns = await ctx.db.all<{ name: string }>(
    sql`PRAGMA table_info(fieldResearchRecord)`,
  )
  const active = columns.some(column => column.name === 'archivedAt')
    ? includeArchived
      ? sql`AND (r.archivedAt IS NULL OR ${researchProjectAccess(ctx, sql`s.projectId`)})`
      : sql`AND r.archivedAt IS NULL`
    : sql``
  // Include the guarded revision for actions and all visible gallery photos, with the card cover first.
  const rows = await ctx.db.all<
    Omit<
      RecorderRecord,
      | 'pin'
      | 'identifierTags'
      | 'actionRevision'
      | 'photoRevisions'
      | 'thumbnailRevision'
    > & {
      gallery: string
      actionRevisionId: string | null
      revisionVersion: number

      pin: string | null
      code: string | null
      captureTitle: string | null
      titleTemplate: string | null
    }
  >(sql`
    SELECT CASE WHEN ${researchProjectAccess(ctx, sql`s.projectId`)} AND s.status!='completed' AND f.isPublished=0 AND f.isArchived=0
        AND f.projectId=s.projectId AND f.organisationId=s.organisationId
        AND l.projectId=s.projectId AND l.isArchived=0 AND sl.sessionId IS NOT NULL
        AND EXISTS(SELECT 1 FROM project p JOIN organisation o ON o.id=s.organisationId
          WHERE p.id=s.projectId AND p.isArchived=0 AND o.isArchived=0)
        AND rev.id IS NOT NULL AND (json_extract(rev.content,'$.placement.location') IS NULL
          OR json_extract(rev.content,'$.placement.location.associationVersion') GLOB 'recorder:*')
        AND NOT EXISTS(SELECT 1 FROM featureIdentityOperationMember i WHERE i.featureId=f.id AND i.role='input'
          AND NOT EXISTS(SELECT 1 FROM featureIdentityOperationMember o WHERE o.operationId=i.operationId AND o.featureId=f.id AND o.role='output'))
      THEN f.currentRevisionId END actionRevisionId, f.revisionVersion,
      r.id,r.featureId,f.modifiedAt updatedAt,r.spatialRealm,r.locationId,r.pin,${columns.some(c => c.name === 'archivedAt') ? sql`r.archivedAt IS NOT NULL` : sql`0`} archived,${cardIdentity(columns.some(c => c.name === 'captureTitle') ? recorderCaptureTitle : originalTitle)},
      (SELECT json_group_array(imageRevisionId) FROM (
        SELECT p.imageRevisionId FROM featureRevisionImage p JOIN image i ON i.id=p.imageId AND i.isArchived=0
        WHERE p.featureRevisionId=f.currentRevisionId ORDER BY (p.intent='canonical') DESC,p.position,p.imageId
      )) gallery,
      (SELECT i.title FROM featureI18n i WHERE i.featureId=f.id ORDER BY i.locale='en' DESC LIMIT 1) title,
      (SELECT i.description FROM featureI18n i WHERE i.featureId=f.id ORDER BY i.locale='en' DESC LIMIT 1) description
    FROM fieldResearchRecord r JOIN fieldResearchSession s ON s.id=r.sessionId
    LEFT JOIN feature f ON f.id=r.featureId
    LEFT JOIN featureRevision rev ON rev.id=f.currentRevisionId AND rev.featureId=f.id
    LEFT JOIN layer l ON l.id=f.layerId
    LEFT JOIN fieldResearchSessionLayer sl ON sl.sessionId=s.id AND sl.layerId=coalesce(l.historicalSourceLayerId,l.id)
    WHERE r.sessionId=${id} ${active} ORDER BY r.rowid`)
  return rows.map(
    ({
      code,
      titleTemplate,
      captureTitle,
      actionRevisionId,
      revisionVersion,
      gallery,
      ...row
    }) => {
      const photoRevisions: string[] = JSON.parse(gallery)
      return {
        ...row,
        thumbnailRevision: photoRevisions[0] ?? null,
        photoRevisions,
        actionRevision: actionRevisionId
          ? { revisionId: actionRevisionId, version: revisionVersion }
          : null,
        archived: Boolean(row.archived),
        pin: row.pin ? JSON.parse(row.pin) : null,
        identifierTags: recorderIdentifierTags(
          captureTitle ?? row.title,
          code,
          titleTemplate,
        ),
      }
    },
  )
}
