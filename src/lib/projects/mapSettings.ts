// VALIDATION
import { z } from 'zod'
// PROJECT SETTINGS
import {
  ContentLocaleSettingsPatchSchema,
  applyContentLocaleSettingsPatch,
  toContentLocaleSettingsForm,
  type ContentLocaleSettings,
} from '#lib/content-locales/settings.js'

export const DEFAULT_MARKER_SPACING = 12
export const MAX_MARKER_SPACING = 50
const spacing = z.number().int().min(0).max(MAX_MARKER_SPACING)
const patch = ContentLocaleSettingsPatchSchema.extend({
  markerSpacingPercent: spacing.optional(),
})

/** Project-only preferences share the authorized settings JSON transport. */
export const ProjectSettingsFormSchema = z.preprocess(value => {
  if (typeof value !== 'string') return value
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}, patch.optional())

/** Read a project draft without inserting defaults into unrelated edits.
 * @param value Remote form JSON or object.
 * @returns Editable settings only.
 */
export function readProjectSettings(value: unknown): z.output<typeof patch> {
  return ProjectSettingsFormSchema.safeParse(value).data ?? {}
}

/** Preserve existing preferences while allowing the marker control to round trip.
 * @param current Project settings from the authorized profile.
 * @returns Editable fields for the Project form.
 */
export function projectSettingsForm(
  current?: ContentLocaleSettings,
): z.output<typeof patch> {
  const percent = spacing.safeParse(current?.markerSpacingPercent)
  return {
    ...toContentLocaleSettingsForm(current),
    ...(percent.success ? { markerSpacingPercent: percent.data } : {}),
  }
}

/** Merge validated project preferences without replacing other JSON keys.
 * @param current Existing stored settings.
 * @param submitted Submitted project patch.
 * @returns Updated settings with explicit zero preserved.
 */
export function applyProjectSettings(
  current: ContentLocaleSettings | undefined,
  submitted?: z.output<typeof patch>,
): ContentLocaleSettings {
  const { markerSpacingPercent, ...locales } = patch.parse(submitted ?? {})
  const next = applyContentLocaleSettingsPatch(current, locales)
  if (markerSpacingPercent !== undefined)
    next.markerSpacingPercent = markerSpacingPercent
  return next
}
