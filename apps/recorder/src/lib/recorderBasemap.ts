// MAP
import { addProtocol, type StyleSpecification } from 'maplibre-gl'
import { buildEtchStyle } from '../../../../src/lib/map/styles/definitions/etch'
import { buildBreadlineLightStyle } from '../../../../src/lib/map/styles/definitions/breadlineLight'
import { readRecorderTile } from './recorderTileCache'
export const recorderStreetAttribution =
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a> · SaanSeoi'

let registered = false
/** Register the shared first-party vector transport once for street and schematic views.
 * @returns Nothing. @remarks Each map owns request cancellation; closing a schematic cannot abort a different map's requests.
 */
export function installRecorderBasemap(): void {
  if (registered) return
  registered = true
  addProtocol('recorder-vector', async (request, abort) => {
    const url = request.url.replace('recorder-vector://', 'https://')
    if (new URL(url).pathname.endsWith('.json')) {
      const data = await readRecorderTile(url, abort.signal, bytes => {
        const json = JSON.parse(new TextDecoder().decode(bytes))
        json.tiles = json.tiles.map((tile: string) =>
          tile.replace('https://', 'recorder-vector://'),
        )
        return json
      })
      return { data }
    }
    const data = await readRecorderTile(url, abort.signal, bytes => bytes)
    return { data }
  })
}
/** @param dark Device theme. @returns Etch or Day Runner, using Recorder's native tile transport. */
export function recorderBasemap(dark: boolean): StyleSpecification {
  const style = dark ? buildEtchStyle('dark') : buildBreadlineLightStyle()
  style.sources['hongkong-latest'] = {
    type: 'vector',
    url: 'recorder-vector://tiles.saanseoi.hk/hongkong-latest.json',
    attribution: recorderStreetAttribution,
  }
  for (const source of Object.values(style.sources)) {
    if (source.type === 'geojson') source.attribution = recorderStreetAttribution
  }
  return style
}
