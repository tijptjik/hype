// TESTS
import { expect, it } from 'vitest'
// DOMAIN
import { canEditPerson, custodianAccess } from '#lib/people/policy.js'
import {
  applyOrganisationSettingsPatch,
  toOrganisationSettingsForm,
} from '#lib/organisations/settings.js'
// TYPES
import type { UserRoleDisco } from '#lib/types.js'

const projects = [
  { id: 'first', organisationId: 'home' },
  { id: 'second', organisationId: 'away' },
]
const locked = { organisationId: 'home', openEdit: 0 }
const open = { ...locked, openEdit: 1 }

it('allows project editors globally by default and limits locked edits to custodians', () => {
  for (const role of ['owner', 'maintainer']) {
    for (const projectId of ['first', 'second']) {
      const roles = [{ type: 'project', projectId, role }] as UserRoleDisco[]
      const actor = {
        manages: true,
        platform: false,
        custodians: custodianAccess(roles, projects),
      }
      expect(canEditPerson(actor, open)).toBe(true)
      expect(canEditPerson(actor, locked)).toBe(projectId === 'first')
    }
  }
})

it('keeps scoped administrators, translators and organisation owners distinct', () => {
  const roles = [
    { type: 'project', projectId: 'first', role: 'translator' },
    { type: 'organisation', organisationId: 'away', role: 'owner' },
  ] as UserRoleDisco[]
  const actor = {
    manages: false,
    platform: false,
    custodians: custodianAccess(roles, projects),
  }
  expect(canEditPerson(actor, open)).toBe(false)
  expect(canEditPerson({ ...actor, manages: true }, locked)).toBe(false)
  expect(canEditPerson({ ...actor, platform: true }, locked)).toBe(true)
  expect(canEditPerson(actor, { ...locked, organisationId: 'away' })).toBe(true)
})

it('retains an explicit lock across unrelated organisation revisions', () => {
  const settings = applyOrganisationSettingsPatch(undefined, {
    permitPeopleEdit: false,
  })
  const updated = applyOrganisationSettingsPatch(settings, {
    multilingualContent: true,
  })
  expect(toOrganisationSettingsForm(updated).permitPeopleEdit).toBe(false)
  expect(
    applyOrganisationSettingsPatch(updated, { permitPeopleEdit: true }),
  ).toMatchObject({
    permitPeopleEdit: true,
    multilingualContent: true,
  })
})
