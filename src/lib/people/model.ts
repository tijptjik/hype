// VALIDATION
import { z } from 'zod'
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
export const profile = z.strictObject({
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
    title: merged.title ?? {},
    name: merged.name ?? {},
    bio: merged.bio ?? {},
    portrait: merged.portrait ?? '',
    socials: socialKeys.flatMap(key => {
      const url = Object.hasOwn(credit.socials, key)
        ? credit.socials[key]
        : person.socials[key]
      return url ? [{ key, url }] : []
    }),
  }
}
