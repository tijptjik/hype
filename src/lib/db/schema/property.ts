// AUTOMATIC TRANSLATIONS
import { automaticTranslationColumns } from './automaticTranslation'
import {
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { nanoid } from 'nanoid'
// SCHEMA
import { hub } from './hub'
import { organisation } from './organisation'
import { project } from './project'
// ENUM
import {
  FieldDiscriminator,
  PropertyComponentType,
  PropertyScope,
  supportedLocales,
} from '../../enums'

/* ============================================================================
 * PROPERTY MANAGEMENT
 * ============================================================================
 * Tables for managing properties and their values
 */

/**
 * Core property table
 * @remarks
 * Stores property definitions and metadata
 * - Property type (classifier/specifier/display)
 * - Component type for UI rendering
 * - Min/max values for numeric properties
 */
export const property = sqliteTable(
  'property',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => nanoid(12)),
    organisationId: text('organisationId').references(() => organisation.id, {
      onDelete: 'cascade',
      onUpdate: 'cascade',
    }),
    hubId: text('hubId').references(() => hub.id, {
      onDelete: 'cascade',
      onUpdate: 'cascade',
    }),
    projectId: text('projectId').references(() => project.id, {
      onDelete: 'cascade',
      onUpdate: 'cascade',
    }),
    scope: text('scope', {
      enum: Object.values(PropertyScope) as [string, ...string[]],
    })
      .notNull()
      .default(PropertyScope.project),
    type: text('type', {
      enum: Object.values(FieldDiscriminator) as [string, ...string[]],
    })
      .notNull()
      .default(FieldDiscriminator.classifier),
    key: text('key').notNull(),
    dataType: text('dataType', {
      enum: [
        'text',
        'list',
        'number',
        'date',
        'boolean',
        'link',
        'dateRange',
        'timeRange',
      ],
    })
      .notNull()
      .default('text'),
    dateResolution: text('dateResolution', { enum: ['decade', 'year', 'month', 'day'] })
      .notNull()
      .default('day'),
    timeMaxHour: integer('timeMaxHour').$type<24 | 36>().notNull().default(24),
    // SelectField classifiers use many for multiple option IDs; legacy selections remain valid.
    cardinality: text('cardinality', { enum: ['one', 'many'] })
      .notNull()
      .default('one'),
    presentation: text('presentation', {
      enum: ['text', 'labelledLinks', 'numberedReferences'],
    })
      .notNull()
      .default('text'),
    audience: text('audience', { enum: ['public', 'internal'] })
      .notNull()
      .default('public'),
    component: text('component', {
      enum: Object.values(PropertyComponentType) as [string, ...string[]],
    })
      .notNull()
      .default(PropertyComponentType.SelectField),
    min: integer('min'),
    max: integer('max'),
    isTranslatable: integer('isTranslatable', { mode: 'boolean' })
      .notNull()
      .default(true),
    isUserContributable: integer('isUserContributable', { mode: 'boolean' })
      .notNull()
      .default(true),
    isDefaultEnabled: integer('isDefaultEnabled', { mode: 'boolean' })
      .notNull()
      .default(false),
    createdAt: text('createdAt')
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`)
      .notNull(),
    modifiedAt: text('modifiedAt')
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`)
      .$onUpdate(() => new Date().toISOString())
      .notNull(),
  },
  table => [
    uniqueIndex('property_scope_projectId_key_idx').on(
      table.scope,
      table.projectId,
      table.key,
    ),
    uniqueIndex('property_scope_organisationId_key_idx').on(
      table.scope,
      table.organisationId,
      table.key,
    ),
    uniqueIndex('property_scope_hubId_key_idx').on(table.scope, table.hubId, table.key),
  ],
)

/**
 * Project property assignments
 * @remarks
 * Links projects to global properties they have opted into.
 * `rank` controls the display order of assigned global properties within the project.
 */
export const projectProperty = sqliteTable(
  'projectProperty',
  {
    projectId: text('projectId')
      .notNull()
      .references(() => project.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    propertyId: text('propertyId')
      .notNull()
      .references(() => property.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    // isEnabled and isDefaultEnabled are used to control the display of the property, but
    // only for hub and organisational properties, not project properties. For those, we
    // use the isEnabled and isDefaultEnabled columns in projectProperty. This allows for
    // users to configure defaults (which are defined here) and project-specific overrides.
    isEnabled: integer('isEnabled', { mode: 'boolean' }).notNull().default(true),
    isDefaultEnabled: integer('isDefaultEnabled', { mode: 'boolean' })
      .notNull()
      .default(false),
    rank: integer('rank').notNull().default(0),
  },
  table => [primaryKey({ columns: [table.projectId, table.propertyId] })],
)

/**
 * Hub property assignments
 * @remarks
 * Links hubs to their scoped properties and persists rank order across all
 * property components/types.
 */
export const hubProperty = sqliteTable(
  'hubProperty',
  {
    hubId: text('hubId')
      .notNull()
      .references(() => hub.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    propertyId: text('propertyId')
      .notNull()
      .references(() => property.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    rank: integer('rank').notNull().default(0),
  },
  table => [primaryKey({ columns: [table.hubId, table.propertyId] })],
)

/**
 * Organisation property assignments
 * @remarks
 * Links organisations to their scoped properties and persists rank order across
 * all property components/types.
 */
export const organisationProperty = sqliteTable(
  'organisationProperty',
  {
    organisationId: text('organisationId')
      .notNull()
      .references(() => organisation.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    propertyId: text('propertyId')
      .notNull()
      .references(() => property.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    rank: integer('rank').notNull().default(0),
  },
  table => [primaryKey({ columns: [table.organisationId, table.propertyId] })],
)

/**
 * Property translations
 * @remarks
 * Stores multilingual content for properties
 */
export const propertyI18n = sqliteTable(
  'propertyI18n',
  {
    ...automaticTranslationColumns(),
    propertyId: text('propertyId')
      .notNull()
      .references(() => property.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    locale: text('locale', {
      enum: supportedLocales as [string, ...string[]],
    }).notNull(),
    // Label in {locale}
    label: text('label').notNull(),
    labelGen: integer('labelGen', { mode: 'boolean' }).notNull().default(true),
    // Placeholder in {locale}
    placeholder: text('placeholder').default('Type here'),
    placeholderGen: integer('placeholderGen', { mode: 'boolean' })
      .notNull()
      .default(true),
  },
  table => [uniqueIndex('property_i18n_identity').on(table.propertyId, table.locale)],
)

/**
 * Property value definitions
 * @remarks
 * Stores possible values for properties
 */
export const propertyValue = sqliteTable('propertyValue', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => nanoid(12)),
  propertyId: text('propertyId')
    .notNull()
    .references(() => property.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
  // Priority in the rank order of the property values - lower numbers are shown first
  rank: integer('rank').notNull().default(0),
  // Canonical value for non-translatable classifier values.
  value: text('value'),
  // Stable glyph identifier shared by every translation of this option.
  icon: text('icon'),
})

/**
 * Property value translations
 * @remarks
 * Stores multilingual content for property values
 */
export const propertyValueI18n = sqliteTable(
  'propertyValueI18n',
  {
    ...automaticTranslationColumns(),
    propertyValueId: text('propertyValueId')
      .notNull()
      .references(() => propertyValue.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    locale: text('locale', {
      enum: supportedLocales as [string, ...string[]],
    }).notNull(),
    // Value in {locale}
    value: text('value').notNull(),
    valueGen: integer('valueGen', { mode: 'boolean' }).notNull().default(false),
  },
  table => [primaryKey({ columns: [table.propertyValueId, table.locale] })],
)
