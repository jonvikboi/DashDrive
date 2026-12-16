import TerrainWorker from './scenery.worker.ts?worker&inline'
import type { Task, Reply } from './scenery.worker'
import type { Route } from './route'
import type { Tile } from './surface'

// One worker serves both the distant mesh strips and the nearshore depth
// map. Requests live in a small moving window, including a block behind
// the car for reverse. Neither a jump nor an unavailable worker can strand
// the camera in an unloaded world. The caller can build a missing block.
export class Scenery {
  private worker?: Worker
  private pending = new Map<number, Task & { ready?: Reply['data'] }>()
  private seq = 0
  constructor() {
    try {
      const w = new TerrainWorker()
      this.worker = w
      w.onmessage = ({ data }: MessageEvent<Reply>) => {
        const job = this.pending.get(data.id)
        if (job) job.ready = data.data
      }
      w.onerror = () => {
        w.terminate()
        this.worker = undefined
        this.pending.clear()
      }
    } catch {
      /* Synchronous fallback for browsers that disable workers. */
    }
  }
  trim(s: number, route: Route) {
    for (const [id, job] of this.pending) {
      const d = job.base - s
      if (job.route !== route || d < -1600 || d > 3072 || (job.kind === 'sea' && Math.abs(d) > 768))
        this.pending.delete(id)
    }
  }
  private find(kind: Task['kind'], base: number, route: Route) {
    for (const t of this.pending.values())
      if (t.base === base && t.kind === kind && t.route === route) return t
  }
  prepare(kind: Task['kind'], base: number, route: Route) {
    if (!this.worker || this.find(kind, base, route)) return
    const job = { id: ++this.seq, kind, base, route }
    this.pending.set(job.id, job)
    this.worker.postMessage(job)
  }
  take(kind: 'sea', base: number, route: Route): Uint8Array | undefined
  take(kind: 'land', base: number, route: Route): Tile | undefined
  take(kind: Task['kind'], base: number, route: Route) {
    const job = this.find(kind, base, route)
    if (job) this.pending.delete(job.id)
    return job?.ready
  }
}
