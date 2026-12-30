// API
import {
  searchDraftAssociationLocations,
  searchTargetLocations,
} from '#lib/api/locationAssociation.remote.js'
import {
  searchDraftLocations,
  searchNearbyDraftLocations,
} from '#lib/api/draftLocation.remote.js'
// DOMAIN
import { searchBuildingNames } from './buildingSearch'
import { normalizeNameSearch } from '#lib/addresses/nameSearch.js'
import { locationDistance } from './searchPresentation'
// TYPES
import type { AssociationKind } from './association'
import type { DraftLocationSearchResult } from '#lib/bits/patterns/forms/featureLocation/draftLocationSearch.types.js'
import type { LocaleKey } from '#lib/types.js'

export type AssociationSearchInput = {
  kind: AssociationKind
  names: Record<string, string>
  coordinates: [number, number] | null
  projectId?: string
  locale: LocaleKey
  cached: DraftLocationSearchResult[]
}
export type AssociationSearchResult = {
  candidates: DraftLocationSearchResult[]
  incomplete: boolean
}

/** Extract only public communication fields for the pre-link preview.
 * @param facts Candidate facts returned by discovery.
 * @returns Display values without source evidence or association changes.
 */
export function previewContacts(
  facts: NonNullable<DraftLocationSearchResult['contacts']>,
): DraftLocationSearchResult['contacts'] {
  const { phoneNumber, emails, websites, socials, brands } = facts
  if (
    !brands?.length &&
    !phoneNumber?.length &&
    !emails?.length &&
    !websites?.length &&
    !Object.keys(socials ?? {}).length
  )
    return undefined
  return { phoneNumber, emails, websites, socials, brands }
}

/** Match partial localized names inside the original 100 metre circle; never infer identity.
 * @param input Requested kind, names and pin. @param rows Candidate records.
 * @returns Deduplicated suggestions, ordered by distance and stable identity.
 */
export function filterAssociationCandidates(
  input: AssociationSearchInput,
  rows: DraftLocationSearchResult[],
): DraftLocationSearchResult[] {
  if (!input.coordinates) return []
  const names = Object.values(input.names).map(normalizeNameSearch).filter(Boolean)
  const unique = new Map<string, DraftLocationSearchResult>()
  for (const row of rows) {
    if (
      row.kind !== input.kind ||
      (!row.source && !row.buildingSource && !row.identity) ||
      !row.address.coordinates
    )
      continue
    if (locationDistance(input.coordinates, row.address.coordinates) > 100) continue
    const matches = Object.values(row.names)
      .map(normalizeNameSearch)
      .some(name =>
        names.some(
          query => name.includes(query) || (query.includes(name) && name.length > 1),
        ),
      )
    if (names.length && !matches) continue
    const key = row.identity?.ssId
      ? `place:${row.identity.ssId}`
      : row.source
        ? `place:${row.source.ssId}`
        : row.buildingSource
          ? `building:${row.buildingSource.id}:${row.buildingSource.addressId ?? ''}`
          : `location:${row.identity?.locationId ?? row.id}`
    if (!unique.has(key) || row.identity) unique.set(key, row)
  }
  return [...unique.values()].sort(
    (a, b) =>
      locationDistance(input.coordinates!, a.address.coordinates!) -
        locationDistance(input.coordinates!, b.address.coordinates!) ||
      a.id.localeCompare(b.id),
  )
}

/** Bound each optional provider independently so slower sources cannot hide usable matches.
 * @param task Pending provider response. @returns Response or rejection on timeout.
 */
async function boundedLookup<T>(task: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      task,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('Association lookup timed out')),
          8000,
        )
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

/** Cross-reference existing Locations, Buildings and Places even when search filters hide them.
 * @param input Association lookup independent of initial discovery filters.
 * @returns Suggestions and explicit partial coverage; failures never become a complete no-match.
 */
export async function searchAssociationCandidates(
  input: AssociationSearchInput,
): Promise<AssociationSearchResult> {
  if (!input.coordinates || input.kind === 'address')
    return { candidates: [], incomplete: !input.coordinates }
  const jobs: Promise<{
    candidates: DraftLocationSearchResult[]
    incomplete: boolean
  }>[] = []
  if (input.projectId)
    jobs.push(
      Promise.resolve(
        searchDraftAssociationLocations({
          projectId: input.projectId,
          kind: input.kind,
          coordinates: input.coordinates,
        }),
      ).then(found => ({
        candidates: found.rows.map(row => ({
          id: `location:${row.locationId}`,
          kind: row.kind,
          recordMode: row.recordMode,
          names: row.facts.names,
          contacts: previewContacts(row.facts),
          identity: {
            locationId: row.locationId,
            revisionId: row.revisionId,
            ...(row.ssId ? { ssId: row.ssId } : {}),
          },
          address: {
            version: 1,
            source: row.facts.location.address,
            coordinates: row.facts.location.geometry.coordinates,
            matchStatus: row.facts.location.address.status,
            overrides: {},
          },
        })),
        incomplete: found.limited,
      })),
    )
  const queries = [
    ...new Set(
      Object.values(input.names)
        .map(name => name.trim())
        .filter(Boolean),
    ),
  ]
  if (input.kind === 'building')
    for (const query of queries) {
      let limited = false
      // Short partial names must not fan out over the entire building detail catalogue.
      jobs.push(
        searchBuildingNames(query, input.locale, () => true, {
          coordinates: input.coordinates,
          maxDistance: 100,
          candidateLimit: 50,
          onLimited: () => {
            limited = true
          },
        }).then(candidates => ({ candidates, incomplete: limited })),
      )
    }
  if (input.kind === 'establishment') {
    // Nearby discovery prevents a common name elsewhere from exhausting the text result cap.
    const requests = [
      searchNearbyDraftLocations({ coordinates: input.coordinates, radius: 100 }),
      ...queries.map(q =>
        searchDraftLocations({
          q,
          locale:
            input.locale === 'zhHant'
              ? 'zh-hant'
              : input.locale === 'zhHans'
                ? 'zh-hans'
                : 'en',
        }),
      ),
    ]
    for (const request of requests)
      jobs.push(
        Promise.resolve(request).then(found => ({
          candidates: found.rows.map(row => ({
            id: `place:${row.id}`,
            kind: 'establishment' as const,
            names: row.facts.names,
            contacts: previewContacts(row.facts),
            source: { ssId: row.id, resourceReleaseId: row.resourceReleaseId },
            address: {
              version: 1 as const,
              source: row.facts.location.address,
              coordinates: row.facts.location.geometry.coordinates,
              matchStatus: row.facts.location.address.status,
              overrides: {},
            },
          })),
          incomplete: found.partial || found.limited,
        })),
      )
  }
  // Venue name searches can target another site. Keep ordinary proximity matching unchanged.
  const venueQuery =
    input.kind === 'establishment' && input.projectId && queries[0]
      ? Promise.resolve(
          searchTargetLocations({
            projectId: input.projectId,
            kind: 'establishment',
            q: queries[0],
          }),
        ).catch(() => null)
      : null
  const [results, venues] = await Promise.all([
    Promise.allSettled(jobs.map(task => boundedLookup(task))),
    venueQuery ? boundedLookup(venueQuery).catch(() => null) : null,
  ])
  const nested: DraftLocationSearchResult[] =
    venues?.data.flatMap(row =>
      row.areas.length && row.facts && row.revisionId
        ? [
            {
              id: `location:${row.id}`,
              kind: 'establishment' as const,
              names: row.facts.names,
              contacts: previewContacts(row.facts),
              areas: row.areas,
              identity: {
                locationId: row.id,
                revisionId: row.revisionId,
                ...(row.ssId ? { ssId: row.ssId } : {}),
              },
              address: {
                version: 1 as const,
                source: row.facts.location.address,
                coordinates: row.facts.location.geometry.coordinates,
                matchStatus: row.facts.location.address.status,
                overrides: {},
              },
            },
          ]
        : [],
    ) ?? []
  return {
    candidates: [
      ...nested,
      ...filterAssociationCandidates(input, [
        ...input.cached,
        ...results.flatMap(result =>
          result.status === 'fulfilled' ? result.value.candidates : [],
        ),
      ]).filter(
        row =>
          !nested.some(
            venue =>
              venue.id === row.id ||
              (venue.identity?.ssId && venue.identity.ssId === row.source?.ssId),
          ),
      ),
    ],
    incomplete:
      (venueQuery !== null && venues === null) ||
      !jobs.length ||
      results.some(result => result.status === 'rejected' || result.value.incomplete),
  }
}
