// VALIDATION
import { z } from 'zod'
import {
  AutomaticTranslationsSchema,
  TranslationProvenanceSchema,
} from '../i18n/automaticSchema'
// DOMAIN
import { normalizeContentLocale } from '../content-locales/model'
import { LinkUrl } from '../properties/value'

const text = z.record(
  z.string().refine(tag => !!normalizeContentLocale(tag)),
  z.string().max(20000),
)
const image = z
  .string()
  .max(100)
  .regex(/^[a-zA-Z0-9_-]*$/)
export const socialKeys = [
  'website',
  'professionalProfile',
  'instagram',
  'facebook',
  'linkedin',
  'mastodon',
  'bluesky',
] as const
const social = z.enum(socialKeys)
export const role = z.enum(['author', 'reader', 'performer'])
const profileExtras = {
  review: z
    .record(
      z.string().refine(tag => !!normalizeContentLocale(tag)),
      z.strictObject({
        autoTranslated: AutomaticTranslationsSchema.optional(),
        translationProvenance: TranslationProvenanceSchema.optional(),
        nameGen: z.boolean().optional(),
        descriptionGen: z.boolean().optional(),
        titleGen: z.boolean().optional(),
      }),
    )
    .optional(),
  links: z.array(LinkUrl).max(32).optional(),
}
export const profile = z.strictObject({
  ...profileExtras,
  name: text.refine(
    names => Object.values(names).some(v => v.trim()),
    'A name is required',
  ),
  title: text.default({}),
  email: z.union([z.email().max(254), z.literal('')]).default(''),
  images: z
    .array(image.min(1))
    .max(24)
    .refine(items => new Set(items).size === items.length)
    .default([]),
  bio: text,
  portrait: image,
  socials: z.partialRecord(social, LinkUrl),
  published: z.boolean(),
})
export const appearance = z.strictObject({
  upload: z
    .string()
    .max(550000)
    .regex(/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/)
    .optional(),
  ...profileExtras,
  hiddenLinks: z.array(LinkUrl).max(32).optional(),
  localized: z.array(z.enum(['name', 'title', 'bio'])).optional(),
  name: text.nullish(),
  title: text.nullish(),
  bio: text.nullish(),
  portrait: image.nullish(),
  socials: z.partialRecord(social, LinkUrl.nullable()),
  published: z.boolean(),
})
export type Profile = z.infer<typeof profile>
export type Appearance = z.infer<typeof appearance>
export type Role = z.infer<typeof role>

/** Resolve only intentionally published appearance fields. Null hides, absent inherits.
 * @param person Stored profile
 * @param credit Appearance settings
 * @returns Display data with no unpublished fallback
 */
export function resolveAppearance(person: Profile, credit: Appearance) {
  if (!person.published || !credit.published) return null
  const merged = { ...person, ...credit }
  return {
    title: translations(person, credit, 'title'),
    name: translations(person, credit, 'name'),
    bio: translations(person, credit, 'bio'),
    portrait: merged.portrait ?? '',
    socials: [
      ...socialKeys.flatMap(key => {
        const url = Object.hasOwn(credit.socials, key)
          ? credit.socials[key]
          : person.socials[key]
        return url ? [{ key, url }] : []
      }),
      ...(person.links ?? [])
        .filter(
          url => !credit.hiddenLinks?.includes(url) && !credit.links?.includes(url),
        )
        .map(url => ({ key: 'website' as const, url })),
      ...(credit.links ?? []).map(url => ({ key: 'website' as const, url })),
    ],
  }
}

export const fieldKey = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,47}$/)
  .refine(key => !['constructor', 'prototype'].includes(key))
export const members = z
  .array(
    z.strictObject({ personId: z.string().min(1).nullable(), overrides: appearance }),
  )
  .max(40)
export type Member = z.infer<typeof members>[number]
export type LocalField = 'name' | 'title' | 'bio'

/** List explicit changes, including languages suppressed by a legacy replacement map.
 * @param person Shared profile. @param patch Appearance settings. @param field Localized value.
 * @returns Affected storage tags, including intentionally blank values.
 */
export function overriddenLocales(
  person: Profile,
  patch: Appearance,
  field: LocalField,
): string[] {
  const value = patch[field]
  if (value === undefined) return []
  return [
    ...new Set([
      ...Object.keys(value ?? {}),
      ...(value !== null && patch.localized?.includes(field)
        ? []
        : Object.keys(person[field])),
    ]),
  ]
}

/** Identify overrides represented by the currently visible profile fields.
 * @param patch Appearance settings. @param person Shared values for legacy replacements.
 * @param locales Visible storage tags. @returns Whether to mark the person disclosure.
 */
export function hasAppearanceOverrides(
  patch: Appearance,
  person: Profile,
  locales: readonly string[],
): boolean {
  const names = translations(person, patch, 'name')
  return (
    patch.portrait !== undefined ||
    !!patch.links?.length ||
    !!patch.hiddenLinks?.length ||
    socialKeys.some(key => patch.socials[key] !== undefined) ||
    (['name', 'title', 'bio'] as const).some(field =>
      overriddenLocales(person, patch, field).some(
        tag => locales.includes(tag) && (field !== 'title' || !!names[tag]),
      ),
    )
  )
}

/** Legacy appearance maps replaced all languages. Keep those semantics until individually reset.
 * @param person Shared translations
 * @param credit Sparse edits
 * @param field Localized attribute
 * @returns Display translations
 */
export function translations(
  person: Profile,
  credit: Appearance,
  field: LocalField,
): Record<string, string> {
  const patch = credit[field]
  if (patch === undefined) return person[field]
  if (patch === null) return {}
  return credit.localized?.includes(field) ? { ...person[field], ...patch } : patch
}

/** Edit a single language, retaining explicit blanks for hidden translations.
 * @param person Shared values
 * @param credit Mutable appearance draft
 * @param field Attribute
 * @param locale Storage tag
 * @param value Undefined resets inheritance
 * @returns Nothing
 */
export function editTranslation(
  person: Profile,
  credit: Appearance,
  field: LocalField,
  locale: string,
  value?: string,
): void {
  const review = credit.review?.[locale]
  if (review) {
    const key = field === 'bio' ? 'description' : field
    delete review[`${key}Gen`]
    for (const kind of ['autoTranslated', 'translationProvenance'] as const) {
      delete review[kind]?.[key]
      if (!Object.keys(review[kind] ?? {}).length) delete review[kind]
    }
    if (!Object.values(review).some(value => value !== undefined))
      delete credit.review?.[locale]
    if (!Object.keys(credit.review ?? {}).length) delete credit.review
  }
  const patch = credit[field]
  const next: Record<string, string> = { ...patch }
  if (patch !== undefined && !credit.localized?.includes(field)) {
    for (const key of Object.keys(person[field])) next[key] ??= ''
  }
  if (value === undefined || value === person[field][locale]) delete next[locale]
  else next[locale] = value
  const localized = (credit.localized ?? []).filter(key => key !== field)
  if (Object.keys(next).length) {
    credit[field] = next
    localized.push(field)
  } else delete credit[field]
  if (localized.length) credit.localized = localized
  else delete credit.localized
}

export type PublicCredit = NonNullable<ReturnType<typeof resolveAppearance>>
type DisplayPerson = PublicCredit & { image: string }
export type PeopleValues = Record<
  string,
  Partial<DisplayPerson> & { rows: DisplayPerson[] }
>

/** Expose the first appearance and all ordered rows after publication and image checks.
 * @param roles Resolved credits by permanent key
 * @returns Structured template fields, preserving empty roles
 */
export function peopleValues(roles: ReadonlyMap<string, PublicCredit[]>): PeopleValues {
  const result: PeopleValues = {}
  for (const [role, values] of roles) {
    const rows = values.map(value => ({ ...value, image: value.portrait }))
    result[role] = { ...rows[0], rows }
  }
  return result
}

export const featurePeopleEdits = z
  .array(
    z.strictObject({
      edition: z.string().min(1).max(160),
      role: fieldKey,
      version: z.int().nonnegative(),
      members: members.refine(
        rows => new Set(rows.map(r => r.personId)).size === rows.length,
        'Duplicate person',
      ),
    }),
  )
  .min(1)
  .max(48)
  .refine(
    rows =>
      new Set(rows.map(r => JSON.stringify([r.edition, r.role]))).size === rows.length,
    'Duplicate role',
  )
export type PeopleEdit = z.infer<typeof featurePeopleEdits>[number]
export const peoplePacket = z
  .string()
  .max(2000000)
  .transform((value, ctx) => {
    try {
      const result = featurePeopleEdits.safeParse(JSON.parse(value))
      if (result.success) return result.data
      ctx.addIssue({
        code: 'custom',
        message: 'Check People assignments, links and field lengths.',
      })
      return z.NEVER
    } catch {
      ctx.addIssue({ code: 'custom', message: 'Invalid People draft' })
      return z.NEVER
    }
  })
