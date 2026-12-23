import './loading.css'
import gaugeFont from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url'
import DialWorker from './ignition.worker.ts?worker&inline'
import { Dial, type GaugeState } from './dial'

// Start the instrument first. The doors only unlock once the first drive
// frame and the final dial image are both ready.
export class Ignition {
  private root = document.getElementById('loading')!
  private canvas = document.getElementById('ignition') as HTMLCanvasElement
  private status = document.getElementById('status')!
  private worker?: Worker
  private dial?: Dial
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  private target = 0.15
  private failed = false
  private complete!: (image?: HTMLCanvasElement | ImageBitmap) => void
  private still = new Promise<HTMLCanvasElement | ImageBitmap | undefined>(resolve => {
    this.complete = resolve
  })
  private live = () => this.root.classList.add('live')

  constructor() {
    window.addEventListener('resize', this.update)
    if (!this.reduced && this.canvas.transferControlToOffscreen && typeof OffscreenCanvas !== 'undefined') {
      try {
        const worker = (this.worker = new DialWorker())
        worker.onerror = e => {
          e.preventDefault()
          this.local()
        }
        worker.onmessage = ({ data }: MessageEvent<'live' | 'failed' | ImageBitmap>) => {
          if (data === 'live') this.live()
          else if (data === 'failed') this.local()
          else this.complete(data)
        }
        const canvas = this.canvas.transferControlToOffscreen()
        worker.postMessage({ canvas, font: new URL(gaugeFont, document.baseURI).href }, [canvas])
        this.update()
        return
      } catch {
        /* Worker support and content security policies vary. */
      }
    }
    this.local()
  }
  private unlink() {
    if (this.worker) {
      this.worker.terminate()
      this.worker = undefined
      // A transferred canvas stays owned by its original worker. Replace
      // the placeholder before drawing locally or freeing backing stores.
      const next = this.canvas.cloneNode(false) as HTMLCanvasElement
      this.canvas.replaceWith(next)
      this.canvas = next
    }
  }
  private local() {
    this.unlink()
    if (this.failed) return
    try {
      this.dial = new Dial(this.canvas, this.live, () => this.complete(this.canvas))
      this.update()
      document.fonts.load('800 22px Inter').then(this.dial.refresh, () => {})
    } catch {
      // The text title and status still work if 2D drawing isn't available.
      this.dial = undefined
      this.root.classList.add('fallback')
      this.complete()
    }
  }
  private update = () => {
    const data: GaugeState = {
      w: Math.max(2, innerWidth),
      h: Math.max(1, innerHeight),
      ratio: devicePixelRatio,
      target: this.target,
      reduced: this.reduced,
    }
    if (this.worker) this.worker.postMessage(data)
    else this.dial?.set(data)
  }
  progress(n: number, title: string) {
    this.target = Math.max(n, this.target)
    if (this.status.textContent !== title) this.status.textContent = title
    this.update()
  }
  paint() {
    return new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
  }
  async reveal(beginDriving: () => void) {
    if (this.failed) return
    if (!this.reduced) {
      this.target = 1
      this.update()
    }
    const image = this.reduced ? undefined : await this.still
    if (this.failed) return
    // Let the engine run while the two panels are still latched. The
    // dial can take its time without accepting blind driving input.
    beginDriving()
    if (image) {
      const doors = [...this.root.querySelectorAll<HTMLElement>('.door')]
      const w = image.width / 2,
        h = image.height
      doors.forEach((door, index) => {
        const half = door.querySelector('canvas')!
        half.width = w
        half.height = h
        half.getContext('2d', { alpha: false })!.drawImage(image, index * w, 0, w, h, 0, 0, w, h)
      })
      if ('close' in image) image.close()
      this.root.classList.add('open')
      const movement = doors.map((door, i) => {
        const sign = i ? 1 : -1
        return door.animate(
          [
            { transform: 'translateX(0)', offset: 0 },
            { transform: 'translateX(' + sign * 1.35 + '%)', offset: 0.19 },
            {
              transform: 'translateX(' + sign * 1.35 + '%)',
              offset: 0.265,
              easing: 'cubic-bezier(.54,0,.18,1)',
            },
            { transform: 'translateX(' + sign * 112 + '%)', offset: 1 },
          ],
          { duration: 940, delay: 255, fill: 'both', easing: 'linear' },
        )
      })
      await Promise.allSettled(movement.map(a => a.finished))
      if (this.failed) return
      for (const effect of movement) effect.cancel()
    }
    if (this.failed) return
    this.root.className = 'done'
    this.status.textContent = 'Ready'
    this.release()
  }
  error(message: string) {
    this.failed = true
    this.complete()
    this.root.className = 'failed'
    this.status.textContent = message
    this.release()
  }
  private release() {
    window.removeEventListener('resize', this.update)
    this.unlink()
    this.dial?.dispose()
    this.dial = undefined
    for (const half of this.root.querySelectorAll('canvas')) half.width = 0
  }
}
