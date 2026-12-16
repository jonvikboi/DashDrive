// Continuous phase engine and cabin mix. All oscillators run on the audio thread.
class Motor extends AudioWorkletProcessor {
  constructor() {
    super()
    this.p = {
      rpm: 0,
      load: 0,
      v: 0,
      bumps: 0,
      rain: 0,
      surf: 0,
      starter: 0,
      impact: 0,
      skid: 0,
      horn: 0,
      reply: 0,
      siren: 0,
      wipe: 0,
      pass: 0,
      pan: 0,
    }
    this.port.onmessage = e => (this.p = e.data)
    this.phase = this.whine = this.squeal = this.exhaust = this.firing = this.reply = 0
    this.wail = this.sweep = this.siren = 0
    this.gas = this.rpm = this.velocity = this.horn = this.skid = this.idle = 0
    this.low = this.band = this.rumble = this.high = 0
    this.surf = this.undertow = this.foam = 0
  }
  process(_, outputs) {
    const [l, r] = outputs[0],
      p = this.p
    const step = 6.28318530718 / sampleRate
    // The left window faces the breakers. A short hiss over the slower
    // backwash rises and falls with overlapping swell periods.
    const swell = 0.55 + 0.28 * Math.sin(1.184 * currentTime) + 0.17 * Math.sin(1.531 * currentTime + 1.8)
    const surf = (p.surf || 0) * (1 + 0.39 * p.rain)
    for (let i = 0; i < l.length; i++) {
      const t = currentTime + i / sampleRate
      const white = Math.random() * 2 - 1,
        stereo = Math.random() * 2 - 1
      this.low += 0.016 * (white - this.low)
      this.band += 0.24 * (white - this.band)
      this.rumble += 0.006 * (white - this.rumble)
      this.high += 0.36 * (stereo - this.high)
      this.surf += (surf - this.surf) * 0.00017
      this.undertow += 0.01 * (stereo - this.undertow)
      this.foam += 0.125 * (stereo - this.foam)
      this.gas += (p.load - this.gas) * 0.0013
      this.rpm += (p.rpm - this.rpm) * 0.0024
      this.velocity += (p.v - this.velocity) * 0.001
      this.skid += (p.skid - this.skid) * 0.00077
      this.horn += (p.horn - this.horn) * 0.003
      this.reply += (p.reply - this.reply) * 0.0026
      this.siren += (p.siren - this.siren) * 0.00054
      const rpm = this.rpm * (1 + 0.052 * this.low + 0.01 * Math.sin(14 * t))
      const vel = this.velocity / 60
      this.phase += (rpm / 120) * step
      const x = this.phase
      // A pair of offset cylinder banks with eight unevenly-amplified pulses.
      const fundamental = Math.sin(8 * x + 0.16 * Math.sin(x) + 0.08 * Math.sin(3 * x))
      const burble =
        0.38 * Math.sin(4 * x) + 0.26 * Math.sin(3 * x) + 0.19 * Math.sin(5 * x) + 0.16 * Math.sin(11 * x)
      const harmonics =
        0.57 * Math.sin(x * 16 + 0.23) + 0.33 * Math.sin(x * 24 + 0.6) + 0.15 * Math.sin(x * 32)
      this.firing += 0.18 * (fundamental + burble + harmonics * (0.42 + this.gas * 0.48) - this.firing)
      const raw = this.firing * (1.08 + this.gas * 1.86) + this.band * (0.43 + this.gas * 0.8)
      const pulses = raw / (1 + 0.76 * Math.abs(raw))
      this.exhaust += 0.088 * (pulses - this.exhaust)
      const idle = Math.min(1, rpm / 640)
      this.whine += step * (166 + rpm * 0.212 + vel * 313)
      const motor =
        (this.exhaust * 0.58 + pulses * 0.097 + Math.sin(this.whine) * this.gas * 0.019) *
        idle *
        (0.47 + this.gas * 0.75 + rpm * 0.000038)
      const road = (this.rumble * 1.29 + this.low * 0.68 + this.band * 0.178) * vel
      const wind = (this.low * 0.86 + this.band * 0.12) * vel * vel
      const rain = (this.band * 0.25 + white * 0.05 + this.low * 0.43) * p.rain
      const bumps = (p.bumps * vel + p.impact) * (this.low * 1.4 + this.rumble * 2.3 + this.band * 0.24)
      this.squeal += step * (835 + 146 * this.skid + 144 * vel + 48 * Math.sin(t * 18) + this.band * 105)
      const slide =
        this.skid * ((0.053 - 0.022 * p.rain) * Math.sin(this.squeal) + 0.25 * this.band + 0.28 * this.low)
      const horn =
        this.horn * (0.136 * Math.sin(t * 2539) + 0.151 * Math.sin(t * 3154) + 0.078 * Math.sin(t * 5078))
      const mechanical = p.starter * (0.13 * Math.sin(x * 74) + this.low * 0.67) + p.wipe * this.low * 0.29
      const passing = p.pass * (this.low * 1.24 + this.band * 0.32 + 0.126 * Math.sin(x * 3))
      let warning = 0
      if (this.siren > 0.0001) {
        this.sweep += step * 0.39
        this.wail += step * (831 - 298 * Math.cos(this.sweep))
        warning = this.siren * (0.1 * Math.sin(this.wail) + 0.022 * Math.sin(this.wail * 3))
      } else this.sweep = 0
      const mix = motor + road + wind + rain + bumps + slide + horn + mechanical + warning
      const space = this.high * (0.027 * vel + 0.065 * p.rain + 0.027 * p.pass)
      const echo =
        this.reply > 0.0001
          ? this.reply *
            (0.072 * Math.sin(t * 1125 + 0.9 * Math.sin(t * 7.1)) +
              0.055 * Math.sin(t * 1151) +
              0.052 * Math.sin(t * 1630) +
              0.023 * Math.sin(t * 2250) +
              0.08 * this.rumble)
          : 0
      const waves =
        this.surf *
        ((this.undertow * 0.36 + this.rumble * 0.27) * (0.41 + 0.78 * swell) +
          (0.017 + 0.108 * swell * swell) * (this.foam + 0.39 * this.band))
      l[i] = mix + space + passing * (0.92 - 0.44 * p.pan) + echo + waves
      r[i] = mix - space + passing * (0.92 + 0.38 * p.pan) + echo * 0.68 + waves * 0.54
    }
    return true
  }
}
registerProcessor('motor', Motor)
