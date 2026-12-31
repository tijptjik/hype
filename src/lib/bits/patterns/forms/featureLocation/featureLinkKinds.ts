// Keep retained link types readable while limiting new Feature associations.
const hiddenKinds = new Set([
  'water_feature',
  'coastal_feature',
  'landform',
  'structure',
  'street',
  'thoroughfare',
])

/** Filter choices after expanding broad matching policies.
 * @param kind Location matching type or taxonomy class.
 * @returns Whether the Feature editor offers this choice.
 */
export function isFeatureLinkKind(kind: string): boolean {
  return !hiddenKinds.has(kind)
}
