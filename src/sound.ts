import type { Simulation } from './sim'
import { durations, strikeWave, trafficAudio } from './acoustics'
import { clamp } from './route'

export class Sound {
  private context?: AudioContext
  private node?: AudioWorkletNode
  private mix?: DynamicsCompressorNode
  private impacts = new Map<keyof typeof durations, AudioBuffer>()
  private volume?: GainNode
  private previousRelay = 0
  private relayAudio: AudioBuffer[] = []
  private lastShift = 1
  private lastHit = 0
  private wiper = false
  private lastThunder = 0
  private lastKey = false
  private cadence = 0
  private muted = false
  level = 0.36
  available = true
  get silent() {
    return this.muted || !this.level
  }
  set silent(v: boolean) {
    this.muted = v
    if (!v && !this.level) this.level = 0.36
  }
  async enable() {
    if (!this.available) return
    if (this.context) {
      if (this.context.state === 'suspended') await this.context.resume()
      return
    }
    try {
      const ctx = (this.context = new AudioContext({ latencyHint: 'interactive' }))
      await ctx.resume()
      await ctx.audioWorklet.addModule(new URL('./motor.js', import.meta.url))
      this.node = new AudioWorkletNode(ctx, 'motor', { numberOfOutputs: 1, outputChannelCount: [2] })
      this.volume = ctx.createGain()
      this.volume.gain.value = 0
      const compressor = (this.mix = ctx.createDynamicsCompressor())
      compressor.threshold.value = -13
      compressor.ratio.value = 4
      compressor.attack.value = 0.006
      compressor.release.value = 0.13
      this.node.connect(compressor).connect(this.volume).connect(ctx.destination)
    } catch (e) {
      this.available = false
      this.silent = true
      console.warn('Audio unavailable', e)
    }
  }
  private strike(kind: keyof typeof durations, gain: number, pan: number, at: number, pitch: number) {
    const ctx = this.context!
    let clip = this.impacts.get(kind)
    if (!clip) {
      clip = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * durations[kind]), ctx.sampleRate)
      strikeWave(kind, clip.getChannelData(0), ctx.sampleRate)
      this.impacts.set(kind, clip)
    }
    const source = ctx.createBufferSource(),
      amp = ctx.createGain(),
      stereo = ctx.createStereoPanner()
    source.buffer = clip
    source.playbackRate.value = pitch * (0.961 + Math.random() * 0.078)
    amp.gain.value = gain
    stereo.pan.value = pan
    source.connect(amp).connect(stereo).connect(this.mix!)
    source.start(at)
  }
  private road(s: Simulation) {
    const hits = s.suspension.hits
    if (!hits.length) return
    const first = hits[0].time
    const now = this.context!.currentTime
    for (const hit of hits) {
      if (s.time - hit.time > 0.2 || hit.force < 0.014) continue
      const stud = hit.kind === 'stud'
      const gain = stud ? 0.56 : hit.kind === 'bump' ? 0.84 : 0.7
      // Preserve axle timing when a low frame rate batches multiple hits.
      this.strike(
        hit.kind,
        gain * hit.force,
        hit.side * (stud ? 0.53 : 0.38),
        now + Math.max(0, hit.time - first),
        (hit.axle > 0 ? 1.026 : 0.921) * (0.89 + 0.21 * hit.force),
      )
    }
    hits.length = 0
  }
  private click(freq: number, length: number, gain: number, decay = 0.55, delay = 0) {
    const c = this.context!,
      at = c.currentTime + delay
    const osc = c.createOscillator(),
      amp = c.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(freq, at)
    osc.frequency.exponentialRampToValueAtTime(freq * decay, at + length)
    amp.gain.setValueAtTime(gain, at)
    amp.gain.exponentialRampToValueAtTime(0.0001, at + length)
    osc.connect(amp).connect(this.volume!)
    osc.start(at)
    osc.stop(at + length)
  }
  private relay(on: boolean) {
    const ctx = this.context!
    let sample = this.relayAudio[+on]
    if (!sample) {
      // The armature snaps onto a contact, bounces once, and excites the casing.
      sample = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.073), ctx.sampleRate)
      const data = sample.getChannelData(0)
      const pitch = on ? 1 : 0.782
      let noise = 0
      for (let j = 0; j < data.length; j++) {
        const time = j / ctx.sampleRate
        const t = time * pitch
        const after = Math.max(0, time - (on ? 0.0062 : 0.009))
        const bounce = time > after && after > 0 ? 0.48 * Math.exp(-860 * after) : 0
        noise += 0.54 * (Math.random() * 2 - 1 - noise)
        const snap = noise * (Math.exp(-680 * time) + bounce)
        const housing = Math.sin(2880 * t) + 0.6 * Math.sin(7140 * t) + 0.42 * Math.sin(12780 * t)
        data[j] = (snap * 0.58 + 0.103 * housing * Math.exp(-157 * time)) * (on ? 1 : 0.83)
      }
      this.relayAudio[+on] = sample
    }
    const contact = ctx.createBufferSource()
    contact.buffer = sample
    contact.connect(this.volume!)
    contact.start()
  }
  private thunder() {
    const ctx = this.context!
    const sample = ctx.createBuffer(2, ctx.sampleRate * 4, ctx.sampleRate)
    for (let i = 0; i < 2; i++) {
      const channel = sample.getChannelData(i)
      let low = 0,
        rumble = 0,
        crack = 0
      for (let j = 0; j < channel.length; j++) {
        const noise = Math.random() * 2 - 1,
          t = j / ctx.sampleRate
        low += (noise - low) * 0.024
        rumble += (low - rumble) * 0.014
        crack += (noise - crack) * 0.13
        const ripple = 0.73 + 0.14 * Math.sin(19 * t + i * 0.25) + 0.13 * Math.sin(42 * t)
        const envelope = Math.min(1, t * 133) * Math.exp(-1.22 * t) * ripple
        const echo = Math.exp(-8 * Math.abs(t - 0.56)) + 0.38 * Math.exp(-6 * Math.abs(t - 1.43))
        channel[j] =
          (rumble * 6 + low * 0.44 + crack * 0.49 * Math.exp(-8 * t)) * envelope + rumble * 1.91 * echo
      }
    }
    const thunder = ctx.createBufferSource()
    thunder.buffer = sample
    thunder.connect(this.volume!)
    thunder.start(ctx.currentTime + 0.46 + Math.random() * 1.24)
  }
  update(s: Simulation, paused: boolean) {
    const node = this.node,
      c = this.context
    if (!node || !c || !this.volume) {
      s.suspension.hits.length = 0
      return
    }
    const gain = paused || this.silent ? 0 : this.level
    this.volume.gain.setTargetAtTime(gain, c.currentTime, 0.028)
    const relay = s.blinking ? s.indicators : 0
    if (this.previousRelay !== relay) this.relay(!!relay)
    if (this.lastKey !== s.ignition && s.time > 0.2) {
      this.click(496, 0.083, 0.16, 0.24)
      this.click(90, 0.19, 0.56, 0.4, 0.04)
    }
    if (this.lastShift !== s.gear && s.ignition) {
      this.click(116, 0.11, 0.27, 0.35)
      this.click(370, 0.042, 0.048)
    }
    if (!gain) s.suspension.hits.length = 0
    else {
      if (s.impact > this.lastHit) this.strike('crash', 0.62 + 1.19 * s.shake, 0, c.currentTime, 0.99)
      this.road(s)
    }
    if (this.wiper !== s.wipe > 0.932) this.click(160, 0.07, 0.12, 0.44)
    if (this.lastThunder !== s.events.strikes) {
      this.thunder()
    }
    this.lastThunder = s.events.strikes
    this.wiper = s.wipe > 0.932
    this.lastKey = s.ignition
    this.lastHit = s.impact
    this.lastShift = s.gear
    this.previousRelay = relay
    if (c.currentTime - this.cadence < 0.016) return
    this.cadence = c.currentTime
    node.port.postMessage({
      signalLost: s.signalLost,
      rpm: s.rpm,
      load: s.engineLoad,
      nitro: s.nitro,
      v: Math.abs(s.speed),
      rain: s.events.rain,
      surf: s.frame.region.coast ** 2 * (1 - 0.64 * clamp(Math.abs(s.speed) / 40)),
      contact: s.chassis.traction,
      bumps: s.roughness * s.chassis.traction,
      starter: s.starter > 0 ? 1 : 0,
      impact: s.shake,
      skid:
        s.chassis.traction *
        clamp(s.skid + Math.max(0, Math.abs(s.sideG) - 0.75)) *
        clamp(Math.abs(s.speed) / 10),
      horn: +s.horn,
      reply: s.reply,
      siren: +s.police.siren,
      wipe: Math.sin(s.wipe * Math.PI),
      traffic: trafficAudio(s),
    })
  }
  pause() {
    if (this.volume && this.context) this.volume.gain.setTargetAtTime(0, this.context.currentTime, 0.015)
  }
}
