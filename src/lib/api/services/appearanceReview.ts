// SVELTE
import { error } from '@sveltejs/kit'
// SERVICES
import { validateTranslationRows } from '#lib/db/services/automaticTranslation.js'
import { contentFormKey, contentStorageTag } from '#lib/i18n/contentRecords.js'
import {
  profile,
  members,
  translations,
  type Appearance,
  type Profile,
  type PeopleEdit,
} from '#lib/people/model.js'
// TYPES
import type { access } from './peopleAccess'

/** Verify review decisions against this assignment and its live source languages.
 * @param db Authorized project database. @param projectId Project scope.
 * @param featureId Feature scope. @param edits Submitted roles.
 * @param actorId Authenticated editor. @param secret Translation key.
 * @returns Normalizes receipts in place before the version-guarded save.
 */
export async function reviewPeople(
  db: Awaited<ReturnType<typeof access>>['db'],
  projectId: string,
  featureId: string,
  edits: PeopleEdit[],
  actorId: string,
  secret?: string,
): Promise<void> {
  for (const edit of edits) {
    if (!edit.members.some(m => m.overrides.review)) continue
    const raw = await db
      .prepare(
        "SELECT members FROM currentLineup WHERE projectId=? AND featureId=? AND edition=? AND role=? AND eventId=''",
      )
      .bind(projectId, featureId, edit.edition, edit.role)
      .first<string>('members')
    const prior = members.parse(JSON.parse(raw ?? '[]'))
    for (const { personId, overrides } of edit.members) {
      if (!overrides.review) continue
      const stored = await db
        .prepare(
          "SELECT profile FROM person WHERE (projectId=? OR json_extract(profile,'$.published')=1) AND id=?",
        )
        .bind(projectId, personId)
        .first<string>('profile')
      if (!stored) error(409, 'Person unavailable')
      const person = profile.parse(JSON.parse(stored))
      const old = prior.find(r => r.personId === personId)?.overrides
      await reviewText(person, overrides, old, actorId, secret)
    }
  }
}

/** Verify profile or assignment translation provenance against its own previous revision.
 * @param person Source for inherited values. @param overrides Submitted values.
 * @param old Previous values. @param actorId Authorized editor. @param secret Receipt key.
 * @returns Updates verified metadata in place.
 */
export async function reviewText(
  person: Profile,
  overrides: Appearance,
  old: Appearance | undefined,
  actorId: string,
  secret?: string,
): Promise<void> {
  if (!overrides.review) return
  const names = translations(person, overrides, 'name'),
    titles = translations(person, overrides, 'title'),
    bios = translations(person, overrides, 'bio')
  const tags = new Set([
    ...Object.keys(names),
    ...Object.keys(titles),
    ...Object.keys(bios),
    ...Object.keys(overrides.review),
  ])
  const rows = Object.fromEntries(
    [...tags].map(tag => [
      tag,
      {
        ...overrides.review?.[tag],
        name: names[tag],
        title: titles[tag],
        description: bios[tag],
      },
    ]),
  )
  const previous = new Map(
    Object.entries(old?.review ?? {}).map(([tag, meta]) => [
      contentFormKey(tag),
      {
        ...meta,
        name: old?.name?.[tag],
        title: old?.title?.[tag],
        description: old?.bio?.[tag],
      },
    ]),
  )
  // Drop old metadata for reset fields while retaining matching immutable acceptances.
  for (const [tag, meta] of Object.entries(overrides.review)) {
    if (
      tag !== contentStorageTag(tag) ||
      [
        ...Object.keys(meta.autoTranslated ?? {}),
        ...Object.keys(meta.translationProvenance ?? {}),
      ].some(k => !['name', 'title', 'description'].includes(k))
    )
      error(400, 'Invalid translation field')
    const before = previous.get(contentFormKey(tag))
    for (const key of ['name', 'title', 'description'] as const) {
      if (!meta.autoTranslated?.[key]) delete before?.autoTranslated?.[key]
      if (!meta.translationProvenance?.[key])
        delete before?.translationProvenance?.[key]
    }
  }
  await validateTranslationRows('feature', rows, previous, actorId, secret)
  const checked: Appearance['review'] = {}
  for (const tag of Object.keys(overrides.review)) {
    const row = rows[tag]
    const { autoTranslated, translationProvenance, nameGen, titleGen, descriptionGen } =
      row
    if (translationProvenance)
      for (const key of ['name', 'title', 'description'] as const) {
        if (
          translationProvenance[key] &&
          translationProvenance[key].acceptedValue !== row[key]
        )
          delete translationProvenance[key]
      }
    checked[tag] = {
      autoTranslated: autoTranslated ?? undefined,
      translationProvenance: translationProvenance ?? undefined,
      nameGen,
      titleGen,
      descriptionGen,
    }
  }
  overrides.review = checked
}
