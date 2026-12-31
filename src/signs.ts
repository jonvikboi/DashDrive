import { hash, road, type Route } from './route'

// The top row of the atlas starts with the three ordinary traffic signs.
export const cols = 4
export const rows = 3
const panels = [
  ['HITCHHIKERS', 'MAY VANISH'],
  ['DEER KNOW', 'YOUR NAME'],
  ["DON'T HONK", 'IT ANSWERS'],
  ['DO NOT', 'FEED THE FOG'],
  ['TREES MOVE', 'IF YOU BLINK'],
  ['LAST EXIT', 'YESTERDAY'],
  ['CHECK YOUR', 'BACK SEAT'],
  ['UFO PARKING', 'NEXT LEFT'],
]
export const oddSignCount = panels.length
export const hornSign = 2
export const HUMPS = 3 + panels.length

// Stable locations survive streaming and reversing. Prefer the outer shoulder
// of the approaching bend so that the beams rake across the face.
export function signStation(s: number) {
  const group = Math.round((s - 92) / 448)
  return 92 + group * 448 + (group ? 2 * Math.floor(hash(group + 241) * 82 - 41) : 0)
}
export function roadsideSign(s: number, route: Route = 'trip') {
  const group = Math.round((s - 92) / 448)
  const anchor = signStation(s)
  const curve = road(anchor - 11, route).curve
  const side = curve < -0.001 ? 1 : -1
  return { s: anchor, side, index: ((group % panels.length) + panels.length) % panels.length }
}

const ink = '#090e10'
const yellow = '#ffbf19'
function symbol(g: CanvasRenderingContext2D, index: number) {
  // Hand-drawn pictograms share the cut-vinyl look of the warning diamonds.
  const fill = (p: string, color = ink) => {
    g.fillStyle = color
    g.fill(new Path2D(p), 'evenodd')
  }
  const stroke = (p: string, w: number, color = ink) => {
    g.lineWidth = w
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.strokeStyle = color
    g.stroke(new Path2D(p))
  }
  const dot = (x: number, y: number, r: number, color = ink) => {
    g.fillStyle = color
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  switch (index) {
    case 0:
      fill('M-63 47Q-53 27 -51 -12C-50 -86 42 -74 38 -15L39 10Q42 35 51 52L19 38L3 59L-16 39L-40 56L-39 35Z')
      dot(-21, -18, 8, yellow)
      dot(11, -18, 8, yellow)
      fill('M20 9L50 11L55 -7L64 -28Q73 -32 72 -21L70 -12L88 -11Q95 -9 87 14Q85 22 74 23L27 26Z')
      break
    case 1:
      for (const side of [-1, 1]) {
        g.save()
        g.scale(side, 1)
        stroke('M9 6L21 -14L47 -26L60 -47M26 -18L22 -48L13 -64M23 -42L33 -59M48 -27L45 -51', 9)
        fill('M12 4Q25 -13 54 -6Q42 13 21 17Z')
        g.restore()
      }
      fill('M-27 6L0 -3L27 6L11 60L0 68L-11 60Z')
      dot(-11, 17, 5, yellow)
      dot(11, 17, 5, yellow)
      break
    case 7:
      fill('M-43 -16A45 42 0 0 1 43 -16Q95 -7 88 7Q40 33 -32 25Q-123 6 -75 -9Z')
      for (const x of [-55, -20, 20, 55]) dot(x, 2, 6, yellow)
      stroke('M-28 37L-40 54 M0 39V72 M28 37L40 54', 9)
      break
    case 3:
      fill('M-71 21C-102 -12 -56 -28 -44 -21C-40 -69 25 -75 31 -25C59 -37 91 -7 68 21Z')
      fill('M-38 -17L-5 -6Q-32 9 -38 -17M38 -17L5 -6Q32 9 38 -17', yellow)
      stroke('M-48 34H16M31 34H48M-25 50H31M-12 66H8', 8)
      break
    case 4:
      fill('M0 -82L-39 -26H-19L-55 9H-31L-65 37H51L26 9H44L14 -26H33Z')
      stroke('M-9 33L-24 54L-41 47M7 34L25 58L35 58', 11)
      dot(-13, -3, 6, yellow)
      dot(7, -3, 6, yellow)
      break
    case 5:
      fill('M-48 40V-13A48 47 0 0 1 48 -13V40L29 58H-34Z')
      stroke('M-30 -15H29L7 -38M29 -15L7 8', 11, yellow)
      stroke('M-20 26H20M-13 41H13', 6, yellow)
      break
    case 6:
      fill('M-69 -27H69Q82 -27 80 -5L72 23Q69 30 57 30H-57Q-74 30 -74 18L-80 -14Q-81 -27 -69 -27Z')
      stroke('M0 -49V-26', 12)
      fill('M-49 -9L-8 -1Q-34 20 -49 -9 M49 -9L8 -1Q34 20 49 -9', yellow)
      break
    case 2:
      fill('M-79 -13H-47L-10 -46V46L-47 13H-79Z')
      stroke('M7 -19Q28 0 7 19M26 -34Q63 0 26 34M44 -45Q91 0 44 45', 10)
      break
  }
}

export function drawOddSigns(g: CanvasRenderingContext2D) {
  panels.forEach(([first, second], i) => {
    const k = i + 3
    g.save()
    g.translate((k % cols) * 512 + 256, Math.floor(k / cols) * 512 + 152)
    g.save()
    g.rotate(Math.PI / 4)
    g.beginPath()
    g.roundRect(-105, -105, 210, 210, 13)
    g.fillStyle = yellow
    g.fill()
    g.beginPath()
    g.roundRect(-97, -97, 194, 194, 9)
    g.strokeStyle = ink
    g.lineWidth = 6
    g.stroke()
    g.restore()
    g.save()
    g.scale(1.13, 1.13)
    symbol(g, i)
    g.restore()
    g.fillStyle = yellow
    g.beginPath()
    g.roundRect(-251, 155, 502, 199, 17)
    g.fill()
    g.lineWidth = 7
    g.strokeStyle = ink
    g.beginPath()
    g.roundRect(-241, 165, 482, 179, 11)
    g.stroke()
    g.fillStyle = ink
    g.font = '900 85px Arial, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (const [j, t] of [first, second].entries()) {
      g.save()
      g.translate(0, 218 + j * 79)
      g.scale(Math.min(1.11, 449 / g.measureText(t).width), 1)
      g.lineWidth = 2
      g.strokeText(t, 0, 0)
      g.fillText(t, 0, 0)
      g.restore()
    }
    g.restore()
  })
  // The final atlas cell holds a standard hump warning silhouette.
  g.save()
  g.translate((HUMPS % cols) * 512 + 256, Math.floor(HUMPS / cols) * 512 + 254)
  g.save()
  g.rotate(Math.PI / 4)
  g.fillStyle = yellow
  g.beginPath()
  g.roundRect(-177, -177, 354, 354, 21)
  g.fill()
  g.lineWidth = 10
  g.strokeStyle = ink
  g.beginPath()
  g.roundRect(-163, -163, 326, 326, 15)
  g.stroke()
  g.restore()
  g.fillStyle = ink
  g.fill(new Path2D('M-148 38H-120C-87 38 -79 -59 0 -59C79 -59 87 38 120 38H148V65H-148Z'))
  g.restore()
}
