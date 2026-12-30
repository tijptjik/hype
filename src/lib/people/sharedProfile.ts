// DOMAIN
import { profile, type Appearance, type Profile } from './model'

/** Project editable profile fields onto the inline controls without any inheritance layer.
 * @param source Shared profile snapshot. @returns Independent editable values.
 */
export function profileFields(source: Profile): Appearance {
  const { name, title, bio, portrait, socials, links, review, published } = source
  return structuredClone({
    name,
    title,
    bio,
    portrait,
    socials,
    links,
    review,
    published,
    localized: ['name', 'title', 'bio'],
  })
}

/** Serialize the full profile without appearance flags, hidden links or temporary upload data.
 * @param fields Edited values. @param email Private contact. @param images Selected gallery.
 * @returns Validated profile or field issues for the current draft.
 */
export function sharedProfile(fields: Appearance, email: string, images: string[]) {
  return profile.safeParse({
    name: fields.name ?? {},
    title: fields.title ?? {},
    bio: fields.bio ?? {},
    portrait: fields.portrait ?? '',
    socials: Object.fromEntries(
      Object.entries(fields.socials).filter(([, value]) => value !== null),
    ),
    published: fields.published,
    links: fields.links,
    review: fields.review,
    email: email.trim(),
    images,
  })
}
