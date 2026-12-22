import { Dial, type GaugeState } from './dial'

// The graphics driver can hold the main thread up for several seconds on
// a cold shader cache. Keep the dial ticking independently in that interval.
export type Launch = { canvas: OffscreenCanvas; font: string }
let dial: Dial
self.onmessage = ({ data }: MessageEvent<Launch | GaugeState>) => {
  if (!('canvas' in data)) {
    dial.set(data)
    return
  }
  const { canvas, font } = data
  dial = new Dial(
    canvas,
    () => self.postMessage('live'),
    () => {
      // Transfer one still at redline. The compositor can then move the two
      // leaves independently of the WebGL and canvas drawing threads.
      createImageBitmap(canvas)
        .then(bitmap => self.postMessage(bitmap, { transfer: [bitmap] }))
        .catch(() => self.postMessage('failed'))
    },
  )
  const { fonts } = self as typeof self & { fonts?: FontFaceSet }
  if (typeof FontFace !== 'undefined' && fonts) {
    const face = new FontFace('Inter', 'url("' + font + '")', { weight: '100 900' })
    fonts.add(face)
    face.load().then(dial.refresh, () => {})
  }
}
