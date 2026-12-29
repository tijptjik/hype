// TESTS
import { expect, it } from 'vitest'
// ADDRESS
import { emptyFeatureAddress } from '#lib/addresses/featureAddress.js'
import { setAddressExpression } from '#lib/addresses/addressExpressions.js'
import { restoreAddressText } from '#lib/addresses/revertedAddress.js'

it('restores the saved street number representation without dropping other edits', () => {
  const saved = emptyFeatureAddress()
  saved.overrides.en = { buildingNumberExpression: '10' }
  const changed = setAddressExpression(saved, 'en', 'buildingNumberExpression', '12')
  expect(restoreAddressText(changed, saved)).toEqual(changed)
  const other = setAddressExpression(changed, 'en', 'premisesName', 'Gallery')
  const reverted = setAddressExpression(other, 'en', 'buildingNumberExpression', '10')
  expect(restoreAddressText(reverted, saved)).toEqual(
    setAddressExpression(saved, 'en', 'premisesName', 'Gallery'),
  )
})

it('drops blank new hints but preserves a deliberate removal and a changed source', () => {
  const saved = emptyFeatureAddress()
  saved.accessHints = { en: 'Side entrance' }
  const draft = { ...saved, accessHints: { en: null, fr: null } }
  expect(restoreAddressText(draft, saved).accessHints).toEqual({ en: null })
  const moved = {
    ...draft,
    source: { ...draft.source, fallbackDisplay: { en: 'New' } },
  }
  expect(restoreAddressText(moved, saved)).toEqual(moved)
})
