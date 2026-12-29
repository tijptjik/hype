// AUTOMATIC TRANSLATIONS
import { automaticTranslationColumns } from './automaticTranslation'
import type { MarkerStyleCode } from '#lib/features/markerStyle.js'
import type { ProjectLocationPolicy } from '#lib/locations/model.js'
import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { nanoid } from 'nanoid'
// SCHEMA
import { organisation } from './organisation'
import { cardStyle } from './cardStyle'
import type { CardStyleCode } from '#lib/features/cardStyle.js'
import { image } from './image'
import { user } from './user'
// ENUM
import { ProjectRoleType, supportedLocales } from '../../enums'
import type { ProjectLicense } from '#lib/db/zod/schema/projectLicense.types.js'
import type {
  ProjectCapabilities,
  ProjectRoleCapabilities,
} from '../zod/schema/project.types'
import { createDefaultProjectLicense } from '#lib/db/services/licence.js'

/* ============================================================================
 * PROJECT MANAGEMENT
 * ============================================================================
 * Tables for managing projects, their properties, and maintainers
 */

/**
 * Core project table
 * @remarks
 * Stores project information and metadata
 * - Basic info (code, image)
 * - Organization reference
 * - Publication status
 * - Archive status
 */
export const project = sqliteTable('project', {
  timeZone: text('timeZone').notNull().default('Asia/Hong_Kong'),
  // Ordered content defaults; missing keys inherit without changing boolean flags.
  settings: text('settings', { mode: 'json' })
    .$type<import('#lib/content-locales/settings.js').ContentLocaleSettings>()
    .notNull()
    .default({}),
  // Extensible project preferences and publication policies; absent keys inherit defaults.
  flags: text('flags', { mode: 'json' })
    .$type<import('#lib/projects/flags.js').ProjectFlags>()
    .notNull()
    .default({}),
  locationPolicy: text('locationPolicy', {
    mode: 'json',
  }).$type<ProjectLocationPolicy>(),
  locationPolicyRevision: integer('locationPolicyRevision').notNull().default(0),
  id: text('id')
    .primaryKey()
    .$defaultFn(() => nanoid(12)),
  organisationId: text('organisationId')
    .notNull()
    .references(() => organisation.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
  // Replace the project name with localised All only beside its organisation.
  useAllInOrgContext: integer('useAllInOrgContext', { mode: 'boolean' })
    .notNull()
    .default(false),
  // Public identifier
  code: text('code').unique().notNull(),
  imageId: text('imageId').references(() => image.id, {
    onDelete: 'set null',
    onUpdate: 'cascade',
  }),
  // Null inherits the application default (Conditional), including older API clients.
  cardStyleCode: text('cardStyleCode')
    .$type<CardStyleCode>()
    .references(() => cardStyle.code),
  // Null inherits the user's marker preference; layers may override it.
  markerStyleCode: text('markerStyleCode').$type<MarkerStyleCode>(),
  // Project-level capability availability map.
  // True capability flags are assignable; assessment bindings identify project-owned fields.
  capabilities: text('capabilities', {
    mode: 'json',
  })
    .$type<ProjectCapabilities>()
    .notNull()
    .default({
      manageBakeries: false,
      manageVolunteers: false,
      manageDropOffs: false,
    } as ProjectCapabilities),
  // Project-level copyright / reuse policy and attribution settings.
  // Stored as JSON so Drizzle serializes/deserializes the license matrix consistently.
  license: text('license', {
    mode: 'json',
  })
    .$type<ProjectLicense>()
    .notNull()
    .default(createDefaultProjectLicense()),
  // Accessible to the public in the app
  isPublished: integer('isPublished', { mode: 'boolean' }).notNull().default(false),
  localIsPublished: integer('localIsPublished', { mode: 'boolean' }),
  publishedAt: text('publishedAt'),
  publisherId: text('publisherId').references(() => user.id, {
    onDelete: 'set null',
    onUpdate: 'cascade',
  }),
  // False : Project may be shown in the Admin Panel
  // True : Project is considered deleted
  isArchived: integer('isArchived', { mode: 'boolean' }).notNull().default(false),
  localIsArchived: integer('localIsArchived', { mode: 'boolean' }),
  createdAt: text('createdAt')
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`)
    .notNull(),
  modifiedAt: text('modifiedAt')
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`)
    .$onUpdate(() => new Date().toISOString())
    .notNull(),
})

/**
 * Project translations
 * @remarks
 * Stores multilingual content for projects
 */
export const projectI18n = sqliteTable(
  'projectI18n',
  {
    ...automaticTranslationColumns(),
    projectId: text('projectId')
      .notNull()
      .references(() => project.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    locale: text('locale', {
      enum: supportedLocales as [string, ...string[]],
    }).notNull(),
    // Full Name in {locale}
    name: text('name').notNull(),
    nameGen: integer('nameGen', { mode: 'boolean' }).notNull().default(true),
    // Short Name  in {locale}, used in navigation
    nameShort: text('nameShort').notNull(),
    nameShortGen: integer('nameShortGen', { mode: 'boolean' }).notNull().default(true),
    // Description in {locale}
    description: text('description'),
    descriptionGen: integer('descriptionGen', { mode: 'boolean' })
      .notNull()
      .default(true),
  },
  table => [primaryKey({ columns: [table.projectId, table.locale] })],
)

/**
 * Project role assignments
 * @remarks
 * Links users to projects with maintainer roles
 * - capabilities: JSON object mapping capability types to boolean values
 *   Allows for fine-grained permission control beyond the base role
 */

export const projectRole = sqliteTable(
  'projectRole',
  {
    projectId: text('projectId')
      .notNull()
      .references(() => project.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    userId: text('userId')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    role: text('role', {
      enum: Object.values(ProjectRoleType) as [string, ...string[]],
    })
      .notNull()
      .default(ProjectRoleType.user),
    // JSON object for fine-grained capability control: { capabilityType: boolean }
    capabilities: text('capabilities', {
      mode: 'json',
    }).$type<ProjectRoleCapabilities>(),
  },
  table => [primaryKey({ columns: [table.projectId, table.userId] })],
)
