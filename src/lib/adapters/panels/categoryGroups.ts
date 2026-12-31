// TYPES
import type { getGroupedClassifierProperties } from '#lib/client/services/property.js'
import type { Property } from '#lib/db/zod/schema/property.types.js'

type LayerGroup = Awaited<ReturnType<typeof getGroupedClassifierProperties>>[number]
type CategoryGroup = {
  key: string
  hierarchy: LayerGroup['hierarchy']
  properties: Property[]
  targets: Map<string, string[]>
}

/**
 * Place each definition at the narrowest shared level, keeping its exact layer targets.
 * @param layers - Visible definitions in project rank order for each selected layer.
 * @returns Ordered presentation groups with separate identities for unrelated properties.
 */
export function categoryGroups(layers: LayerGroup[]): CategoryGroup[] {
  const owners = new Map<string, LayerGroup[]>()
  for (const layer of layers) {
    for (const property of layer.properties) {
      const rows = owners.get(property.id) ?? []
      rows.push(layer)
      owners.set(property.id, rows)
    }
  }
  const result = new Map<string, CategoryGroup>()
  for (const layer of layers) {
    const { hierarchy, organisationId, projectId } = layer
    for (const property of layer.properties) {
      const rows = owners.get(property.id)!
      if (rows[0] !== layer) continue
      const shared = rows.length > 1
      const acrossProjects = rows.some(row => row.projectId !== projectId)
      const acrossOrganisations = rows.some(
        row => row.organisationId !== organisationId,
      )
      const common =
        layers.length > 1 && (property.scope === 'hub' || acrossOrganisations)
      const key = common
        ? 'hub'
        : acrossProjects
          ? 'org:' + organisationId
          : shared
            ? 'project:' + projectId
            : 'layer:' + hierarchy.layerId
      let group = result.get(key)
      if (!group) {
        group = {
          key,
          hierarchy:
            layers.length === 1
              ? hierarchy
              : {
                  layerId: hierarchy.layerId,
                  organisation: common ? 'HYPE' : layer.organisationName,
                  project: common || acrossProjects ? null : hierarchy.project,
                  layer: common || shared ? null : hierarchy.layer,
                },
          properties: [],
          targets: new Map(),
        }
        result.set(key, group)
      }
      group.properties.push(property)
      group.targets.set(
        property.id,
        rows.map(row => row.hierarchy.layerId),
      )
    }
  }

  // Keep common controls first, then parent controls before their children.
  const label = (value: string | null) => value ?? ''
  return [...result.values()].sort(
    (a, b) =>
      Number(b.key === 'hub') - Number(a.key === 'hub') ||
      label(a.hierarchy.organisation).localeCompare(label(b.hierarchy.organisation)) ||
      label(a.hierarchy.project).localeCompare(label(b.hierarchy.project)) ||
      label(a.hierarchy.layer).localeCompare(label(b.hierarchy.layer)),
  )
}
