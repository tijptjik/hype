import { planRegistration } from './planGeography'
import orientations from '../../../../src/lib/indoor/planOrientations.json'
// DOMAIN
import {
  value,
  type IndoorData,
  type IndoorFeature,
} from '../../../../src/lib/indoor/model'
import { connectionAnchor } from '../../../../src/lib/indoor/connectionEditor'
import type { MapPoint } from '../../../../src/lib/fieldResearch/recorder'

/** Resolve a north vector in the same coordinates as the published drawing.
 * @param data Release data. @param floor Displayed floor. @param hash Immutable release ID.
 * @param calibration Reviewed admin calibration for this exact release and model.
 * @returns A vector in plan coordinates, or null for an unregistered scan.
 */
export function planNorth(
  data: IndoorData,
  floor: IndoorFeature,
  hash: string,
  calibration?:
    | import('../../../../src/lib/indoor/planCalibration').PlanCalibration
    | null,
): MapPoint | null {
  if (data.coordinateSpace !== 'image-pixels') return [0, 1]
  const angle =
    calibration?.rotation ??
    planRegistration(hash)?.rotation ??
    floor.properties.north_clockwise_degrees ??
    (orientations as Record<string, { rotation: number }>)[hash]?.rotation
  if (typeof angle === 'number' && Number.isFinite(angle)) {
    const radians = (angle * Math.PI) / 180
    return [Math.sin(radians), -Math.cos(radians)]
  }
  // The original seven Kai King levels share the unrotated Lands Department footprint.
  // This predates per-floor orientation metadata; later edits must supply their own orientation.
  if (hash === '5ae52efc4a6b82fcf74b797120df5e718e77c932d6725b55ccc6c1c097806a85')
    return [0, -1]
  return null
}

/** Find labelled exterior portals, or a reviewed street entrance on a single-frontage ground floor.
 * @param data Published map. @param floor Displayed floor. @param street Single known street name.
 * @returns Drawing coordinates and labels for exterior callouts.
 */
export function entranceLabels(
  data: IndoorData,
  floor: IndoorFeature,
  street: string,
): { label: string; point: MapPoint }[] {
  const id = floor.properties.level_id
  const portals = (data.connections ?? []).flatMap(link => {
    if (!link.enabled) return []
    const exterior =
      link.fromLevel === id
        ? link.toExterior
        : link.toLevel === id
          ? link.fromExterior
          : null
    return exterior ? [exterior] : []
  })
  if (portals.length) return portals
  if (
    !street ||
    !/^(G\/?F|ground(?: floor)?)$/i.test(value(floor.properties, 'level_name_en'))
  )
    return []
  return data.unit_polygon.features
    .filter(room => {
      const name = value(room.properties, 'unit_name_en')
      const evidence = value(room.properties, 'source_evidence')
      return (
        room.properties.level_id === id &&
        /entrance/i.test(name) &&
        !/rear|flat [a-z]\b/i.test(name) &&
        /street (entrance|frontage)|entrance (stair )?from street/i.test(
          name + ' ' + evidence,
        )
      )
    })
    .map(room => ({ label: street, point: connectionAnchor(room) }))
}
