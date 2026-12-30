// TYPES
import type { UserRoleDisco } from '#lib/types.js'

type ManagedProject = { id: string; organisationId: string }

/** Resolve the organisations whose restricted profiles this actor may maintain.
 * @param roles Authenticated roles, independent of person identities
 * @param projects Active projects already authorized for management
 * @returns Custodians with an explicit owner or project management relationship.
 * @remarks A scoped hub administrator alone cannot override a closed policy.
 */
export function custodianAccess(
  roles: UserRoleDisco[],
  projects: ManagedProject[],
): Set<string> {
  const organisations = new Set<string>()
  for (const role of roles) {
    if (role.type === 'organisation' && role.role === 'owner')
      organisations.add(role.organisationId)
    if (
      role.type === 'project' &&
      (role.role === 'owner' || role.role === 'maintainer')
    ) {
      const project = projects.find(p => p.id === role.projectId)
      if (project) organisations.add(project.organisationId)
    }
  }
  return organisations
}

/** Decide global edit rights separately from assignment and private profile access.
 * @param actor Server-resolved authority
 * @param policy Live custody and organisation setting
 * @returns Whether the actor may change this profile
 */
export function canEditPerson(
  actor: { platform: boolean; manages: boolean; custodians: Set<string> },
  policy: { organisationId: string; openEdit: number },
): boolean {
  return (
    actor.platform ||
    actor.custodians.has(policy.organisationId) ||
    (actor.manages && policy.openEdit === 1)
  )
}
