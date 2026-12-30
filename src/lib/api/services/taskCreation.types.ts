// TYPES
import type { Id } from '#lib/types.js'
import type { UserContributedFeature } from '#lib/db/zod/schema/feature.types.js'

/* ----------------- */
// FEATURES : USER CONTRIBUTED
/* -------- */

// Base task creation data
export type BaseTaskData = {
  layerId: Id
  organisationId: Id
  projectId: Id
  contributorId: Id
}

export type NewFeatureTask = BaseTaskData & {
  type: 'newFeature'
  placeRef?: import('#lib/locations/placeReference.js').PlaceReference
  feature: UserContributedFeature
  taskId?: Id
  featureId?: Id
}
