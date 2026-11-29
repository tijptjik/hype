// I18N
import { m } from '#lib/i18n.js'
import { adaptContentMap } from '#lib/i18n/contentRecords.js'
import { toLegacyContentLocaleKey } from '#lib/content-locales/model.js'
// TYPES
import type {
  CapabilityDefinitions,
  CapabilityI18nRoot,
  CapabilityKey,
} from '#lib/capabilities.types.js'
import type {
  ProjectCapabilities,
  ProjectRoleCapabilities,
} from '#lib/db/zod/schema/project.types.js'

export const CAPABILITY_KEYS = [
  'manageBakeries',
  'manageVolunteers',
  'manageDropOffs',
  'viewAnalytics',
  'assessFieldSessions',
] as const satisfies readonly CapabilityKey[]

export const CAPABILITY_I18N_BY_KEY: Record<CapabilityKey, CapabilityI18nRoot> = {
  assessFieldSessions: {
    en: 'Assess field sessions',
    zhHans: '评估实地调查',
    zhHant: '評估實地調查',
  },
  viewAnalytics: { en: 'View analytics', zhHans: '查看分析', zhHant: '查看分析' },
  manageBakeries: {
    en: m.admin__capability_manage_bakeries({}, { locale: 'en' }),
    zhHans: m.admin__capability_manage_bakeries({}, { locale: 'zh-hans' }),
    zhHant: m.admin__capability_manage_bakeries({}, { locale: 'zh-hant' }),
  },
  manageVolunteers: {
    en: m.admin__capability_manage_volunteers({}, { locale: 'en' }),
    zhHans: m.admin__capability_manage_volunteers({}, { locale: 'zh-hans' }),
    zhHant: m.admin__capability_manage_volunteers({}, { locale: 'zh-hant' }),
  },
  manageDropOffs: {
    en: m.admin__capability_manage_dropoffs({}, { locale: 'en' }),
    zhHans: m.admin__capability_manage_dropoffs({}, { locale: 'zh-hans' }),
    zhHant: m.admin__capability_manage_dropoffs({}, { locale: 'zh-hant' }),
  },
}

/** Store capability labels without leaking encoded remote-form keys into JSON.
 * @param definitions Capability definitions accepted by the organisation form.
 * @returns Definitions with canonical language tags and existing Chinese aliases.
 * @remarks Keeps existing Chinese keys stable; normalization collisions fail closed.
 */
export function capabilityDefinitionsToStorage(
  definitions: CapabilityDefinitions,
): CapabilityDefinitions {
  return Object.fromEntries(
    Object.entries(definitions).map(([key, definition]) => [
      key,
      definition?.i18n
        ? {
            ...definition,
            i18n: adaptContentMap(definition.i18n, toLegacyContentLocaleKey),
          }
        : definition,
    ]),
  )
}

export function isProjectCapabilityKey(value: string): value is CapabilityKey {
  return CAPABILITY_KEYS.includes(value as CapabilityKey)
}

export function getCapabilityLabel(
  key: CapabilityKey,
  locale: keyof CapabilityI18nRoot,
): string {
  const labels = CAPABILITY_I18N_BY_KEY[key]
  return labels[locale] ?? labels.en ?? key
}

export function getCapabilityKeysFromDefinitions(
  definitions: CapabilityDefinitions | null | undefined,
): CapabilityKey[] {
  if (!definitions || typeof definitions !== 'object') return []
  return CAPABILITY_KEYS.filter(key => definitions[key] != null)
}

/** Resolve flags and retain the field binding only for enabled project assessment.
 * @param value Stored or submitted project capability map. @returns Canonical project configuration.
 */
export function normalizeProjectCapabilities(value: unknown): ProjectCapabilities {
  const flags = normalizeProjectRoleCapabilities(value)
  const propertyId =
    value && typeof value === 'object' && 'assessmentPropertyId' in value
      ? value.assessmentPropertyId
      : undefined
  const annotationId =
    value && typeof value === 'object' && 'assessmentAnnotationPropertyId' in value
      ? value.assessmentAnnotationPropertyId
      : undefined
  return {
    ...flags,
    ...(flags.assessFieldSessions && typeof annotationId === 'string' && annotationId
      ? { assessmentAnnotationPropertyId: annotationId }
      : {}),
    ...(flags.assessFieldSessions && typeof propertyId === 'string' && propertyId
      ? { assessmentPropertyId: propertyId }
      : {}),
  }
}

/** Resolve only assignable flags from a membership or project capability map.
 * @param value Persisted or submitted capability flags. @returns Strict boolean grants.
 */
export function normalizeProjectRoleCapabilities(
  value: unknown,
): Required<ProjectRoleCapabilities> {
  const source =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {}
  return {
    viewAnalytics: source.viewAnalytics === true,
    assessFieldSessions: source.assessFieldSessions === true,
    manageBakeries: source.manageBakeries === true,
    manageVolunteers: source.manageVolunteers === true,
    manageDropOffs: source.manageDropOffs === true,
  }
}

/** Identify fields that can store an assessment without interpreting an option or a translation.
 * @param field Project catalogue definition. @returns Whether the field is a project-owned boolean toggle.
 */
export function isAssessmentProperty(field: {
  scope?: string | null
  dataType?: string | null
  component?: string | null
  isTranslatable?: boolean | null
  values?: readonly unknown[] | null
}): boolean {
  return (
    field.scope === 'project' &&
    field.dataType === 'boolean' &&
    field.component === 'ToggleField' &&
    field.isTranslatable === false &&
    !field.values?.length
  )
}

/** Identify a plain project text field suitable for an assessment annotation.
 * @param field Project catalogue definition. @returns Whether the field stores untranslatable free text.
 */
export function isAssessmentAnnotationProperty(field: {
  scope?: string | null
  type?: string | null
  dataType?: string | null
  isTranslatable?: boolean | null
  values?: readonly unknown[] | null
}): boolean {
  return (
    field.scope === 'project' &&
    field.type !== 'classifier' &&
    field.dataType === 'text' &&
    field.isTranslatable === false &&
    !field.values?.length
  )
}
