import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  floorplanExtractionSchema,
  floorplanBundle,
} from '../../../src/lib/indoor/floorplans/extraction'
import { auditFloor } from '../../../src/lib/indoor/floorplans/review'
import extraction from '../../../docs/maps/ura-kc-017/extractions/kai-king-mansion.json'
const parsed = floorplanExtractionSchema.parse(extraction)
const audit = parsed.floors.map(f => ({
  id: f.id,
  units: f.units.length,
  ...auditFloor(f),
}))
console.log(JSON.stringify(audit, null, 2))
const bundle = floorplanBundle(parsed)
console.log(
  JSON.stringify({
    levels: bundle.data.level_polygon.features.length,
    areas: bundle.data.unit_polygon.features.length,
    connections: bundle.data.connections.length,
  }),
)
if (process.env.DEV_RUNNER_ARTIFACTS)
  writeFileSync(
    join(process.env.DEV_RUNNER_ARTIFACTS, 'audit.json'),
    JSON.stringify(audit, null, 2),
  )
if (audit.some(f => f.issues.length)) process.exit(1)
