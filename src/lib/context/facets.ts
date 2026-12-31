// TYPES

/* ----------------- */
// NAVIGATION :: FACETS
/* -------- */

const Facets = [
  'core',
  'physical',
  'relationships',
  'interior',
  'exterior',
  'capabilities',
  'messaging',
  'users',
  'location',
  'events',
  'updates',
  'images',
  'fields',
  'layers',
  'features',
  'policies',
  'advanced',
  'share',
] as const

export type FacetType = (typeof Facets)[number]
