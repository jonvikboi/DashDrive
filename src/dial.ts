import { Panel } from './instrument'
import { SWEEP_AT } from './launch'

export type GaugeState = { w: number; h: number; ratio: number; target: number; reduced: boolean }

// Shared by the worker and the main-thread fallback. Only real loading
// milestones advance the needle. Ease approaching each mark, then run
// the last few km/h up to the stop once the first frame is ready.
export class Dial {
  private panel: Panel
  private frame = 0
  private actual = 0
  private elapsed = 0
  private started = performance.now()
  private previous = this.started
  private state?: GaugeState
  private dirty = true
  constructor(
    canvas: HTMLCanvasElement | OffscreenCanvas,
    private live: () => void,
    private finish: () => void,
  ) {
    this.panel = new Panel(canvas)
  }
  set(state: GaugeState) {
    const last = this.state
    this.dirty ||= !last || state.w !== last.w || state.h !== last.h || state.ratio !== last.ratio
    this.state = state
    if (!last) this.draw(this.started)
    else if (state.reduced) {
      cancelAnimationFrame(this.frame)
      this.frame = requestAnimationFrame(this.draw)
    }
  }
  refresh = () => {
    this.panel.invalidateDial()
    if (this.state?.reduced) this.draw(performance.now())
  }
  private draw = (now: number) => {
    const { target, w, h, ratio, reduced } = this.state!
    // Loading a dense scene can cost a few frames. Bound the visual step
    // to keep the jump and gauge rise visible even on a slow first visit.
    const before = this.elapsed
    const maxStep = before < SWEEP_AT ? 1 / 30 : 0.064
    this.elapsed += Math.min(maxStep, Math.max(0, (now - this.previous) * 0.001))
    this.previous = now
    const dt = Math.max(0, this.elapsed - Math.max(before, SWEEP_AT))
    if (this.dirty) {
      this.panel.resize(w, h, ratio)
      this.dirty = false
    }
    if (reduced) this.actual = target
    else if (target === 1) this.actual = Math.min(1, this.actual + dt * 0.71)
    else this.actual += Math.min(0.52 * dt, (target - this.actual) * (1 - Math.exp(-2.1 * dt)))
    const p = this.actual
    const label =
      p >= 1
        ? 'Ready'
        : p < 0.14
          ? 'Starting engine'
          : p < 0.54
            ? 'Loading scenery'
            : p < 0.71
              ? 'Building world'
              : p < 0.88
                ? 'Preparing the road'
                : 'Starting dashcam'
    this.panel.draw(this.elapsed, p, label, reduced)
    if (now === this.started) this.live()
    if (p >= 1) this.finish()
    else if (!reduced) this.frame = requestAnimationFrame(this.draw)
  }
  dispose() {
    cancelAnimationFrame(this.frame)
    this.state = undefined
    this.panel.dispose()
  }
}
