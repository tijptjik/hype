// TYPES
import type { AcceptedFeatureLocation } from '#lib/db/services/location.js'
import type { LocationReset } from './reset.js'

/** Interpret Use on the accepted Location as restoring its shared values.
 * @param accepted Current association and the editor's release permission.
 * @param identity Picker selection, including any explicit area change.
 * @returns Undefined for a replacement, null for an unchanged link, or a revision-bound reset.
 * @remarks The Feature title and operating period belong to the existing association.
 */
export function reselectLocation(
  accepted: Pick<
    AcceptedFeatureLocation,
    | 'version'
    | 'locationId'
    | 'areaIds'
    | 'overrideFields'
    | 'occupancyRevisionId'
    | 'addressRevisionId'
  > & { canRelease?: boolean },
  identity?: { locationId: string; areaIds?: string[] },
): LocationReset | null | undefined {
  if (
    identity?.locationId !== accepted.locationId ||
    (identity.areaIds &&
      JSON.stringify(identity.areaIds) !== JSON.stringify(accepted.areaIds ?? []))
  )
    return undefined
  if (!accepted.canRelease) return null

  // Reset only owned fields. Never copy the picker snapshot into a private correction.
  const owned = new Set(accepted.overrideFields)
  // The period owns the position for historical associations, even if older overrides remain.
  if (accepted.occupancyRevisionId || accepted.addressRevisionId) {
    owned.delete('location')
    owned.delete('geometry')
  }
  const reset: LocationReset = {
    expectedRevision: accepted.version,
    associationOnly: true,
    names: [],
    location: false,
    phoneNumber: owned.has('phoneNumber'),
  }
  let changed = reset.phoneNumber
  for (const field of [
    'location',
    'geometry',
    'emails',
    'socials',
    'websites',
    'brands',
    'accessibility',
  ] as const) {
    if (!owned.has(field)) continue
    changed = true
    reset[field === 'location' ? 'address' : field] = true
  }
  return changed ? reset : null
}
