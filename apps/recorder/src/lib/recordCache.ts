// API
import { recorderOrigin } from './hype'
// TYPES
import type {
  RecorderLocation,
  RecorderRecord,
} from '../../../../src/lib/fieldResearch/recorder'
import type { RecorderEditor } from '../../../../src/lib/fieldResearch/recorderEditor'

export type SessionIndex = { places: RecorderLocation[]; records: RecorderRecord[] }
const prefix = 'hype-recorder-records-v1/' + recorderOrigin + '/'

/** Select snapshots belonging to the verified account, retaining them while signed out.
 * @param id Verified contributor, or null on sign-out.
 * @returns A cache bound to this account for the lifetime of its workspace.
 */
export async function openRecordCache(id: string | null): Promise<RecordCache> {
  const name = id ? prefix + encodeURIComponent(id) : null
  let disk: Cache | undefined
  try {
    if (name) {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== name) await caches.delete(key)
    }
    if (name) disk = await caches.open(name)
  } catch {
    // Storage pressure or a disabled WebView cache still allows in-memory revisits.
  }
  return new RecordCache(disk)
}

/** Isolate acknowledged server data from the editable objects used by the UI. */
export class RecordCache {
  private entries = new Map<string, string | null>()
  private writing = Promise.resolve()

  constructor(private disk?: Cache) {}

  private key(session: string, record?: string): string {
    const base = '/recorder-cache/' + encodeURIComponent(session)
    return record === undefined ? base : base + '/' + encodeURIComponent(record)
  }

  private async read<T>(key: string): Promise<T | undefined> {
    try {
      if (!this.entries.has(key)) {
        const response = await this.disk?.match(key)
        const text = response && (await response.text())
        if (text && !this.entries.has(key)) this.entries.set(key, text)
      }
      const text = this.entries.get(key)
      return text ? JSON.parse(text) : undefined
    } catch {
      return undefined
    }
  }

  private write(key: string, value: SessionIndex | RecorderEditor | null): void {
    const text = value && JSON.stringify(value)
    const alreadyRead = this.entries.has(key)
    if (this.entries.get(key) === text) return
    this.entries.set(key, text)
    const disk = this.disk
    if (!disk) return
    // Serialize writes so a slow put cannot resurrect an older value after a deletion.
    this.writing = this.writing
      .then(async () => {
        if (this.entries.get(key) !== text) return
        if (text === null) {
          await disk.delete(key)
          return
        }
        if (!alreadyRead) {
          const previous = await disk.match(key)
          if (previous && (await previous.text()) === text) return
        }
        await disk.put(key, new Response(text))
      })
      .catch(() => {
        // A cache write failure must not interrupt the current visit.
      })
  }

  /** @param session Session removed from the contributor's scope. @returns Nothing. */
  forgetSession(session: string): void {
    const key = this.key(session)
    this.saveIndex(session, null)
    for (const entry of this.entries.keys()) {
      if (entry.startsWith(key + '/')) this.write(entry, null)
    }
    const disk = this.disk
    if (!disk) return
    this.writing = this.writing
      .then(async () => {
        for (const request of await disk.keys()) {
          if (new URL(request.url).pathname.startsWith(key + '/'))
            await disk.delete(request)
        }
      })
      .catch(() => {
        // The authorized session catalogue still controls access when storage is unavailable.
      })
  }

  /** @param session Authorized session ID. @returns Previously confirmed index, when available. */
  readIndex(session: string): Promise<SessionIndex | undefined> {
    return this.read(this.key(session))
  }

  /** @param session Authorized session ID. @param index Confirmed records and places, or null for eviction. @returns Nothing. */
  saveIndex(session: string, index: SessionIndex | null): void {
    this.write(this.key(session), index)
  }

  /** @param session Authorized session ID. @param id Record ID. @returns A detached editor snapshot, when available. */
  readEditor(session: string, id: string): Promise<RecorderEditor | undefined> {
    return this.read(this.key(session, id))
  }

  /** @param session Authorized session ID. @param id Requested record ID. @param editor Confirmed editor or null for eviction. @returns Nothing. */
  saveEditor(session: string, id: string, editor: RecorderEditor | null): void {
    if (!editor || editor.id === id) this.write(this.key(session, id), editor)
  }
}

/** @param cause Remote query failure. @returns Whether cached data is no longer available to this contributor. */
export function accessLost(cause: unknown): boolean {
  return (
    !!cause &&
    typeof cause === 'object' &&
    'status' in cause &&
    (cause.status === 401 || cause.status === 403 || cause.status === 404)
  )
}

/** Keep unchanged rows and array references while adopting the server's ordering and membership.
 * @param previous Displayed rows. @param latest Authoritative rows.
 * @returns Reconciled rows, including complete changes from older servers without revision stamps.
 */
export function reconcileRows<T extends { id: string }>(
  previous: T[],
  latest: T[],
): T[] {
  const byId = new Map(previous.map(row => [row.id, row]))
  const rows = latest.map(row => {
    const old = byId.get(row.id)
    return old && JSON.stringify(old) === JSON.stringify(row) ? old : row
  })
  return rows.length === previous.length && rows.every((row, i) => row === previous[i])
    ? previous
    : rows
}
