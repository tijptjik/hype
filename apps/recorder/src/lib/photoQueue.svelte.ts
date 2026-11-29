// API
import { recorderOrigin, uploadRecorderPhoto } from './hype'
// TYPES
import type { PendingPhoto } from './recordDraft'
import type { RecorderEditor } from '../../../../src/lib/fieldResearch/recorderEditor'

type Upload = PendingPhoto & { recordId: string; order: number }

/** A persistent queue for one signed-in account and server. */
export class PhotoQueue {
  jobs = $state.raw<Upload[]>([])
  failed = $state.raw<string[]>([])
  completed = $state(0)
  lastResult = $state.raw<RecorderEditor | null>(null)
  storageError = $state(false)
  private db?: Promise<IDBDatabase>
  private running = false
  private controller = new AbortController()

  private accountId: string

  constructor(accountId: string) {
    this.accountId = accountId
  }

  private open(): Promise<IDBDatabase> {
    if (this.db) return this.db
    this.db = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(
        'recorder-photos/' + recorderOrigin + '/' + this.accountId,
        1,
      )
      request.onupgradeneeded = () =>
        request.result.createObjectStore('photos', { keyPath: 'id' })
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    }).catch(error => {
      this.db = undefined
      throw error
    })
    return this.db
  }

  private async write(change: (store: IDBObjectStore) => void): Promise<void> {
    const db = await this.open()
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('photos', 'readwrite')
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error)
      try {
        change(transaction.objectStore('photos'))
      } catch (error) {
        transaction.abort()
        reject(error)
      }
    })
  }

  async restore(): Promise<void> {
    try {
      const db = await this.open()
      const stored = await new Promise<Upload[]>((resolve, reject) => {
        const read = db.transaction('photos').objectStore('photos').getAll()
        read.onsuccess = () => resolve(read.result)
        read.onerror = () => reject(read.error)
      })
      if (this.controller.signal.aborted) return
      this.jobs = stored.sort((a, b) => a.order - b.order)
      this.storageError = false
      this.retry()
    } catch {
      this.storageError = true
    }
  }

  async enqueue(recordId: string, photos: PendingPhoto[]): Promise<void> {
    if (!photos.length) return
    const start = Math.max(Date.now(), (this.jobs.at(-1)?.order ?? 0) + 1)
    const added = photos.map((photo, index) => ({
      ...photo,
      recordId,
      order: start + index,
    }))
    await this.write(store => {
      for (const job of added) store.put(job)
    })
    const ids = new Set(added.map(job => job.id))
    this.jobs = [...this.jobs.filter(job => !ids.has(job.id)), ...added]
    void this.drain()
  }

  retry(): void {
    this.failed = []
    void this.drain()
  }

  close(): void {
    this.controller.abort()
    void this.db?.then(db => db.close()).catch(() => {})
  }

  private async drain(): Promise<void> {
    if (this.running || this.controller.signal.aborted) return
    this.running = true
    try {
      for (;;) {
        const blocked = new Set(
          this.jobs
            .filter(job => this.failed.includes(job.id))
            .map(job => job.recordId),
        )
        const next = this.jobs.find(job => !blocked.has(job.recordId))
        if (!next || this.controller.signal.aborted) break
        try {
          const result = await uploadRecorderPhoto(
            next.recordId,
            next,
            this.controller.signal,
          )
          // Keep the stable upload ID on disk until the server acknowledges the gallery revision.
          await this.write(store => store.delete(next.id))
          this.lastResult = result
          this.jobs = this.jobs.filter(job => job.id !== next.id)
          this.completed++
        } catch {
          if (this.controller.signal.aborted) break
          this.failed = [...this.failed, next.id]
        }
      }
    } finally {
      this.running = false
      if (!this.jobs.length) this.completed = 0
    }
  }
}
