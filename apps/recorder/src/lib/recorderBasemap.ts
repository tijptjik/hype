import { simplifiedChinese } from '../../../../src/lib/addresses/simplifiedChinese'
// MAP
import {
  addProtocol,
  type ExpressionSpecification,
  type Map as StreetMap,
  type StyleSpecification,
} from 'maplibre-gl'
import { buildEtchStyle } from '../../../../src/lib/map/styles/definitions/etch'
import { buildBreadlineLightStyle } from '../../../../src/lib/map/styles/definitions/breadlineLight'
import { streetNameKeys } from './planGeography'
import type { RecorderLanguage } from './preferences.svelte'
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
/** Refresh script corrections for road names in the visible Hong Kong tiles.
 * @param map Loaded street map. @returns Nothing.
 * @remarks Some tiles duplicate Traditional names into the Simplified slot.
 */
export function updateSimplifiedRoads(map: StreetMap): void {
  const previous = map.getGlobalState().simplifiedRoads ?? {}
  const labels: Record<string, string> = {}
  const keys = streetNameKeys('zh-Hans')
  for (const { properties } of map.querySourceFeatures('hongkong-latest', {
    sourceLayer: 'roads',
  })) {
    const raw = keys
      .map(key => properties[key])
      .find(value => typeof value === 'string' && value.trim())
    if (raw && !Object.hasOwn(labels, raw))
      labels[raw] = previous[raw] ?? simplifiedChinese(raw)
  }
  if (
    Object.keys(labels).length !== Object.keys(previous).length ||
    Object.keys(labels).some(key => !Object.hasOwn(previous, key))
  )
    map.setGlobalStateProperty('simplifiedRoads', labels)
}

/** @param dark Device theme. @param language Selected label language. @returns Etch or Day Runner, using Recorder's native tile transport. */
export function recorderBasemap(
  dark: boolean,
  language: RecorderLanguage = 'en',
): StyleSpecification {
  const locale =
    language === 'zh-Hant' ? 'zhHant' : language === 'zh-Hans' ? 'zhHans' : 'en'
  const style = dark
    ? buildEtchStyle('dark', { locale })
    : buildBreadlineLightStyle({ locale })
  if (language === 'zh-Hans')
    style.state = { ...style.state, simplifiedRoads: { default: {} } }
  if (language !== 'en') {
    for (const layer of style.layers) {
      if (
        layer.type === 'symbol' &&
        (layer.id === 'streets' || layer.id.startsWith('roads_labels_'))
      ) {
        const name: ExpressionSpecification = [
          'coalesce',
          ...streetNameKeys(language).map((key): ['get', string] => ['get', key]),
          '',
        ]
        layer.layout = {
          ...layer.layout,
          'text-field':
            language === 'zh-Hans'
              ? [
                  'coalesce',
                  [
                    'get',
                    ['to-string', name],
                    ['object', ['global-state', 'simplifiedRoads']],
                  ],
                  name,
                ]
              : name,
        }
      }
    }
  }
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
