// Some mobile browsers require a user gesture before delivering orientation events.
type OrientationAPI = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<PermissionState>
}

const rad = Math.PI / 180
const deadZone = 2.5
const fullLock = 27
const staleMs = 1800

function screenAngle() {
  return ((screen.orientation?.angle ?? window.orientation ?? 0) + 360) % 360
}

// Project gravity onto the screen's right edge. This also handles beta wrapping
// when the phone is held upright, and works in either landscape orientation.
export function wheelAngle(beta: number, gamma: number, angle: number) {
  const sideways = Math.sin(gamma * rad) * Math.cos(beta * rad)
  const down = Math.sin(beta * rad)
  const right = angle === 90 ? down : angle === 270 ? -down : angle === 180 ? -sideways : sideways
  return Math.asin(right) / rad
}

export function tiltInput(degrees: number) {
  const amount = (Math.abs(degrees) - deadZone) / (fullLock - deadZone)
  return amount <= 0 ? 0 : Math.sign(degrees) * Math.min(1, amount) ** 1.25
}

type TiltState = 'buttons' | 'prompt' | 'active'

export class TiltSteering {
  private enabled = false
  private granted = false
  private pending = false
  private angle = 0
  private neutral = 0
  private current = 0
  private last = -Infinity
  private state: TiltState = 'buttons'

  constructor(private onChange: (state: TiltState) => void) {}

  private show(state: TiltState) {
    if (state === this.state) return
    this.state = state
    this.onChange(state)
  }

  enable(enabled: boolean) {
    this.enabled = enabled
    this.last = -Infinity
    window.removeEventListener('deviceorientation', this.sample)
    const api: OrientationAPI | undefined = window.DeviceOrientationEvent
    if (!enabled || !window.isSecureContext || !api) {
      this.show('buttons')
    } else if (api.requestPermission && !this.granted) {
      this.show('prompt')
    } else {
      // Keep the arrows until we actually receive a valid pair of readings.
      this.show('buttons')
      window.addEventListener('deviceorientation', this.sample)
    }
  }

  async tap() {
    if (this.state === 'active') {
      this.neutral = this.current
      return 'Tilt centered'
    }
    if (this.state !== 'prompt' || this.pending) return
    this.pending = true
    try {
      const api: OrientationAPI = window.DeviceOrientationEvent
      this.granted = (await api.requestPermission!()) === 'granted'
    } catch {
      this.granted = false
    } finally {
      this.pending = false
    }
    if (!this.enabled) return
    if (!this.granted) return 'Motion access denied · Use the arrows'
    this.enable(true)
  }

  private sample = ({ beta, gamma }: DeviceOrientationEvent) => {
    if (beta == null || gamma == null || !Number.isFinite(beta) || !Number.isFinite(gamma)) {
      this.last = -Infinity
      this.show('buttons')
      return
    }
    const now = performance.now()
    const angle = screenAngle()
    this.current = wheelAngle(beta, gamma, angle)
    if (now - this.last > staleMs || angle !== this.angle) this.neutral = this.current
    this.last = now
    this.angle = angle
    this.show('active')
  }

  read() {
    if (this.state !== 'active') return 0
    if (performance.now() - this.last > staleMs || screenAngle() !== this.angle) {
      this.last = -Infinity
      this.show('buttons')
      return 0
    }
    // The same steering damping and sensitivity as the analogue stick apply in Simulation.
    return tiltInput(this.current - this.neutral)
  }
}
