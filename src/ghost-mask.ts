import * as T from 'three'
import { random } from './route'

// Ink on the curved face of the mask. The rear panel shares the same knit,
// without the print. This canvas also supplies the embedded GLB texture.
export function maskFabric() {
  const tile = document.createElement('canvas')
  tile.width = 2048
  tile.height = 896
  const g = tile.getContext('2d')!
  const rng = random(28542)
  const fill = (path: string, color: string) => {
    g.fillStyle = color
    g.fill(new Path2D(path))
  }
  const stroke = (path: string, color: string, size: number) => {
    g.strokeStyle = color
    g.lineWidth = size
    g.stroke(new Path2D(path))
  }
  const fleck = (x: number, y: number, s: number, color: string) => {
    g.save()
    g.translate(x, y)
    g.rotate(rng() * Math.PI * 2)
    g.scale(s, s * (0.58 + rng() * 0.54))
    g.fillStyle = color
    g.beginPath()
    for (let j = 0; j <= 9; j++) {
      const a = (j * Math.PI) / 4.5,
        r = 0.5 + 0.67 * rng()
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    g.closePath()
    g.fill()
    g.restore()
  }
  const navy = '#343e50'
  g.fillStyle = navy
  g.fillRect(0, 0, tile.width, tile.height)
  for (const side of [-1, 1]) {
    g.save()
    g.translate(512, 0)
    g.scale(side * 0.727, 1)
    fill(
      'M-1 463 Q137 416 361 511 L345 608 L287 649 L257 681 L233 686 L207 767 L159 792 L116 818 L-1 833 Z',
      '#e0e7e8',
    )
    fill('M136 747 L234 702 L271 653 L303 654 L262 726 L182 786 Z', '#bbc1c3')
    stroke(
      'M0 533 Q43 529 127 619 L210 655 L272 631 M-1 564 Q51 560 115 643 L176 659 L203 725 L100 765',
      '#848d96',
      3.9,
    )
    stroke(
      'M184 640 L240 665 L219 702 L202 752 L179 755 M263 648 L274 607 L311 563 M300 577 L339 608',
      '#394353',
      9,
    )
    fill('M0 559 L13 559 L51 661 L31 649 L8 609 L0 609 Z', navy)
    stroke('M0 743 Q118 750 190 707', '#303341', 13)
    for (let k = 0; k < 5; k++) {
      const x = 2 + k * 35
      const top = 731 - 0.00146 * x * x
      const bottom = 773 - 0.00075 * x * x
      g.save()
      g.translate(x, top)
      g.rotate(-x * 0.0022)
      g.fillStyle = '#f6f4ec'
      g.strokeStyle = '#414557'
      g.lineWidth = 3.8
      g.beginPath()
      g.roundRect(0, -3, 34, 37 - 1.3 * k, 8)
      g.fill()
      g.stroke()
      g.translate(0, bottom - top - 8)
      g.beginPath()
      g.roundRect(0, 0, 33, 42 - 1.2 * k, 7)
      g.fill()
      g.stroke()
      g.restore()
    }
    stroke('M0 312 C182 302 320 196 457 334 L512 420', '#242c3a', 7)
    stroke('M0 307 C182 297 320 191 457 330 L512 415', '#546074', 4)
    stroke('M4 4 L3 303', '#475266', 5)
    g.restore()
  }
  g.fillStyle = '#313747'
  g.fillRect(509, 572, 6, 104)
  // Subtle ribbing, dry-brushed dust and paint chips, fixed to the vinyl.
  for (let x = 0; x < 2048; x += 16) {
    const pos = x + 2 * rng()
    g.fillStyle = 'rgba(18,25,36,.21)'
    g.fillRect(pos, 0, 3, 896)
    g.fillStyle = 'rgba(178,192,209,.095)'
    g.fillRect(pos + 4, 0, 3, 896)
  }
  for (let y = 0; y < 896; y += 7) {
    g.fillStyle = 'rgba(16,22,32,.055)'
    g.fillRect(0, y, 2048, 1.5)
  }
  for (let i = 0; i < 1135; i++) {
    const x = rng() * 2048,
      y = rng() * 895
    if (x > 268 && x < 756 && y > 435 && y < 819) continue
    const s = 1.2 + Math.pow(rng(), 5) * 10
    fleck(x, y, s, rng() > 0.36 ? 'rgba(197,171,141,.51)' : 'rgba(214,202,179,.33)')
    if (s > 9)
      for (let j = 0; j < 6; j++)
        fleck(x + 68 * (rng() - 0.5), y + 68 * (rng() - 0.5), rng() * 3, 'rgba(218,206,190,.6)')
  }
  return new T.CanvasTexture(tile)
}
