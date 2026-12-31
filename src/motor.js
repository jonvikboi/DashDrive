// Continuous phase engine and cabin mix. All oscillators run on the audio thread.
class Motor extends AudioWorkletProcessor {
  constructor() {
    super()
    this.p = {
      rpm: 0,
      load: 0,
      v: 0,
      bumps: 0,
      contact: 1,
      rain: 0,
      surf: 0,
      starter: 0,
      impact: 0,
      skid: 0,
      horn: 0,
      reply: 0,
      siren: 0,
      wipe: 0,
      traffic: [],
    }
    this.port.onmessage = e => {
      this.p = e.data
      // Reassign only on control messages, never allocate in the sample loop.
      for (const v of this.voices) v.car = undefined
      for (const car of this.p.traffic) {
        const v = this.voices.find(v => v.id === car.id)
        if (v) v.car = car
      }
      for (const car of this.p.traffic) {
        if (this.voices.some(v => v.car === car)) continue
        const v = this.voices.find(v => !v.car && v.siren < 0.0001) ?? this.voices.find(v => !v.car)
        if (!v) break
        v.id = car.id
        v.car = car
        v.cycle = (car.id * 0.347) % 1
        v.ambulance = car.ambulance
        v.pan = car.pan
        v.doppler = car.doppler
      }
    }
    this.phase = this.whine = this.squeal = this.exhaust = this.firing = this.reply = 0
    this.wail = this.sweep = this.siren = 0
    this.contact = 1
    this.nitro = this.valve = this.turbine = 0
    this.gas = this.rpm = this.velocity = this.horn = this.skid = this.idle = 0
    this.low = this.band = this.rumble = this.high = this.staticMix = 0
    this.surf = this.undertow = this.foam = 0
    // Two different propagation delays through the exhaust and bulkhead.
    this.pipe = new Float32Array(Math.round(0.00438 * sampleRate))
    this.cabin = new Float32Array(Math.round(0.00791 * sampleRate))
    this.outlet = this.reflection = this.lowPass = this.overrun = 0
    this.voices = Array.from({ length: 6 }, () => ({
      phase: 0,
      hornPhase: 0,
      alarmPhase: 0,
      cycle: 0,
      siren: 0,
      clarity: 0,
      doppler: 1,
      id: 0,
      air: 0,
      power: 0,
      horn: 0,
      pan: 0,
      tone: 80,
      hz: 400,
      low: 0,
      band: 0,
    }))
  }
  passing(l, r, step) {
    for (let j = 0; j < this.voices.length; j++) {
      const v = this.voices[j],
        car = v.car
      const siren = car?.siren ?? 0
      if (!car && v.air + v.power + v.horn + v.siren < 0.0001) continue
      const low = car?.diesel
      const tone = car?.tone ?? v.tone,
        hz = car?.hz ?? v.hz
      const air = car?.air ?? 0,
        power = car?.power ?? 0,
        horn = car?.horn ?? 0,
        pan = car?.pan ?? v.pan
      if (air + power + horn + siren + v.air + v.power + v.horn + v.siren < 0.00015) continue
      // Track each engine independently of our tachometer. Smooth position,
      // throttle and the horn contact between messages from the render loop.
      for (let i = 0; i < l.length; i++) {
        v.pan += 0.003 * (pan - v.pan)
        v.tone += 0.002 * (tone - v.tone)
        v.hz += 0.004 * (hz - v.hz)
        v.power += 0.0018 * (power - v.power)
        v.air += 0.0019 * (air - v.air)
        v.horn += (horn > v.horn ? 0.004 : 0.0013) * (horn - v.horn)
        const noise = Math.random() * 2 - 1
        v.low += 0.029 * (noise - v.low)
        v.band += 0.29 * (noise - v.band)
        v.phase += step * v.tone * (1 + 0.015 * v.low)
        const a = v.phase
        const knock = Math.sin(a) + 0.44 * Math.sin(a * 2 + 0.38) + 0.27 * Math.sin(a * 3)
        const rumble =
          (knock * (low ? 0.71 : 0.52) + Math.sin(a * 0.5) * (low ? 0.39 : 0.16) + v.band * 0.32) * v.power
        let signal = 0
        if (v.horn > 0.0001) {
          v.hornPhase += step * v.hz * (1 + v.low * 0.014)
          const h = v.hornPhase
          // A pair of mismatched diaphragms and the rasp at the start of a honk.
          signal =
            v.horn *
            (0.344 * Math.sin(h) +
              0.285 * Math.sin(h * 1.254) +
              0.106 * Math.sin(h * 2 + 0.8) +
              0.089 * Math.sin(h * 2.508) +
              0.059 * Math.sin(h * 3) +
              v.band * 0.061)
        }
        if (siren || v.siren > 0.00005) {
          v.siren += ((0.00087 * 48000) / sampleRate) * (siren - v.siren)
          v.doppler += 0.0016 * ((car?.doppler ?? v.doppler) - v.doppler)
          v.clarity += 0.001 * ((car?.clarity ?? 0) - v.clarity)
          // Shift both the cadence and carrier. The ambulance uses two horns
          // with a brief changeover. The cruiser alternates wail and yelp.
          const t = v.cycle
          const quick = !v.ambulance && t >= 2.8
          let hz,
            envelope = 1
          if (v.ambulance) {
            const note = t < 0.48 ? t : t - 0.48
            hz = t < 0.48 ? 750 : 554
            envelope = 0.7 + 0.3 * Math.min(1, note * 65, (0.48 - note) * 65)
          } else {
            const phase = quick ? (t - 2.8) * 3.125 : t / 2.8
            hz = quick ? 1050 - 387 * Math.cos(phase * 6.2831853) : 1000 - 337 * Math.cos(phase * 6.2831853)
          }
          v.cycle += v.doppler / sampleRate
          const period = v.ambulance ? 0.96 : 4.4
          if (v.cycle >= period) v.cycle -= period
          v.alarmPhase += step * hz * v.doppler
          const h = v.alarmPhase
          const harmonics =
            0.33 * Math.sin(h * 2 + 0.27) + 0.24 * Math.sin(h * 3) + 0.08 * Math.sin(h * 5 + 0.41)
          signal += v.siren * envelope * (0.15 * Math.sin(h) + (0.018 + 0.142 * v.clarity) * harmonics)
        }
        const sound = rumble + signal + v.air * (v.low * 0.91 + v.band * 0.315)
        l[i] += sound * (0.94 - 0.46 * v.pan)
        r[i] += sound * (0.94 + 0.46 * v.pan)
      }
    }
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
      this.contact += ((p.contact ?? 1) - this.contact) * 0.0016
      this.skid += (p.skid - this.skid) * 0.00077
      this.horn += (p.horn - this.horn) * 0.003
      this.reply += (p.reply - this.reply) * 0.0026
      this.siren += (p.siren - this.siren) * 0.00054
      const rpm = this.rpm * (1 + 0.014 * this.low + (0.013 - 0.011 * this.gas) * Math.sin(14 * t))
      const vel = this.velocity / 60
      this.phase += (rpm / 120) * step
      const x = this.phase
      // Cross-plane V8. Uneven bank firing, induction harmonics and a short
      // reflected pressure pulse give the exhaust body as the throttle opens.
      const firing = Math.sin(8 * x + 0.105 * Math.sin(x) + 0.044 * Math.sin(3 * x))
      const bank =
        0.49 * Math.sin(4 * x) +
        0.38 * Math.sin(3 * x + 0.17) +
        0.26 * Math.sin(5 * x) +
        0.18 * Math.sin(7 * x)
      const induction =
        0.43 * Math.sin(16 * x + 0.31) + 0.24 * Math.sin(24 * x + 0.75) + 0.139 * Math.sin(32 * x)
      const idle = Math.min(1, rpm / 640)
      const load = this.gas
      const valve =
        (0.57 + 0.31 * load) * firing + bank * (0.65 + 0.26 * load) + induction * (0.14 + 0.68 * load)
      this.overrun += 0.00026 * (load - this.overrun)
      const lift = Math.max(0, this.overrun - load) * Math.min(1, rpm / 3400)
      const flow = this.band * (0.18 + load * 0.32 + lift * 1.18) * (0.69 + 0.32 * firing)
      const fire = (valve + flow) * (0.98 + load * 1.59)
      this.firing += 0.235 * (fire - this.firing)
      const reflected = this.pipe[this.outlet],
        pressure = this.firing + 0.47 * reflected
      const pulses = pressure / (1 + 0.69 * Math.abs(pressure))
      this.pipe[this.outlet] = pulses
      this.outlet = (this.outlet + 1) % this.pipe.length
      this.exhaust += (0.065 + 0.054 * load) * (pulses - this.exhaust)
      this.lowPass += 0.027 * (this.exhaust - this.lowPass)
      const wall = this.cabin[this.reflection]
      this.cabin[this.reflection] = this.exhaust + 0.28 * wall
      this.reflection = (this.reflection + 1) % this.cabin.length
      const block = 0.415 * this.exhaust + 0.114 * wall + 0.184 * this.lowPass + 0.079 * pulses
      this.whine += step * (148 + rpm * 0.204 + vel * 307)
      const motor =
        (block * (0.54 + 0.61 * load + rpm * 0.000033) +
          0.018 * Math.sin(this.whine) * load +
          lift * bank * 0.086) *
        idle
      const road =
        (this.rumble * 1.19 + this.low * 0.71 + this.band * (0.156 + 0.155 * p.rain)) * vel * this.contact
      const wind = (this.low * 0.86 + this.band * 0.12) * vel * vel
      const rain = (this.band * 0.25 + white * 0.05 + this.low * 0.43) * p.rain
      const bumps = (p.bumps * vel + p.impact) * (this.low * 1.4 + this.rumble * 2.3 + this.band * 0.24)
      this.squeal += step * (835 + 146 * this.skid + 144 * vel + 48 * Math.sin(t * 18) + this.band * 105)
      const slide =
        this.skid * ((0.053 - 0.022 * p.rain) * Math.sin(this.squeal) + 0.25 * this.band + 0.28 * this.low)
      const horn =
        this.horn *
        (0.137 * Math.sin(t * 2539) +
          0.148 * Math.sin(t * 3154) +
          0.064 * Math.sin(t * 5078) +
          0.052 * Math.sin(t * 6308) +
          0.037 * Math.sin(t * 7617) +
          0.043 * this.band)
      const mechanical = p.starter * (0.097 * Math.sin(x * 74) + this.low * 0.67) + p.wipe * this.low * 0.29
      let warning = 0
      if (this.siren > 0.0001) {
        this.sweep += step * 0.39
        this.wail += step * (831 - 298 * Math.cos(this.sweep))
        warning = this.siren * (0.1 * Math.sin(this.wail) + 0.022 * Math.sin(this.wail * 3))
      } else this.sweep = 0
      // A short valve transient feeds a continuous induction rush. Smooth
      // the control blocks here so the hiss stays clean at low frame rates.
      const boost = p.nitro ?? 0
      this.nitro += (boost - this.nitro) * 0.0012
      this.valve += (boost - this.valve) * 0.00012
      let rush = 0
      if (this.valve > 0.0003 || this.nitro > 0.0003) {
        this.turbine += step * (335 + this.valve * 620 + rpm * 0.029)
        rush =
          this.nitro *
          (this.low * 0.64 + 0.24 * this.band + 0.084 * (white - this.band) + 0.026 * Math.sin(this.turbine))
        rush += Math.abs(this.nitro - this.valve) * (0.53 * this.high + 0.27 * white)
      }
      const mix = motor + road + wind + rain + bumps + slide + horn + mechanical + warning + rush
      const space = this.high * (0.027 * vel + 0.065 * p.rain)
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
      l[i] = mix + space + echo + waves
      r[i] = mix - space + echo * 0.68 + waves * 0.54
    }
    this.passing(l, r, step)
    // Brief, level-limited tuner hiss with a short ramp to avoid a click.
    const dropout = this.p.signalLost ? 1 : 0
    if (dropout || this.staticMix > 0.0001) {
      for (let i = 0; i < l.length; i++) {
        this.staticMix += (dropout - this.staticMix) * (dropout ? 0.008 : 0.0028)
        const hiss = 0.073 * (Math.random() * 2 - 1)
        const gain = 1 - 0.82 * this.staticMix
        l[i] = l[i] * gain + this.staticMix * hiss
        r[i] = r[i] * gain + this.staticMix * (0.81 * hiss + 0.024 * (Math.random() * 2 - 1))
      }
    }
    return true
  }
}
registerProcessor('motor', Motor)
