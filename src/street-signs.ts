import { CanvasTexture } from 'three'
import { landmarks } from './island'

// Each panel takes a single atlas cell. A narrow painted border keeps the
// mip levels clean in a moving dashcam, even on a low-resolution screen.
export const LIMIT_50 = 9,
  LIMIT_80 = 10,
  BUS_STOP = 11,
  TIMETABLE = 12,
  PARKING = 13,
  TRAIL = 14,
  DETOUR = 15
export function streetSigns() {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 1024
  const g = canvas.getContext('2d')!
  const white = '#f7f7eb',
    blue = '#15577e',
    ink = '#0c1012'
  function rect(x: number, y: number, w: number, h: number, r: number, color: string) {
    g.fillStyle = color
    g.beginPath()
    g.roundRect(x, y, w, h, r)
    g.fill()
  }
  function text(value: string, x: number, y: number, size: number, maxWidth: number, color = white) {
    g.fillStyle = color
    g.font = 'bold ' + size + 'px Arial,sans-serif'
    g.textBaseline = 'middle'
    g.textAlign = 'center'
    g.fillText(value, x, y, maxWidth)
  }
  for (let i = 0; i < 16; i++) {
    g.setTransform(1, 0, 0, 1, (i % 4) * 512, Math.floor(i / 4) * 256)
    rect(0, 0, 512, 256, 0, ink)
    rect(5, 5, 502, 246, 13, white)
    if (i < landmarks.length) {
      rect(14, 14, 484, 228, 10, '#075449')
      rect(35, 34, 103, 59, 8, white)
      text('M' + (i + 1), 86, 66, 45, 83, '#084a3d')
      text('MERIDIAN', 305, 67, 39, 295, '#d8eedf')
      rect(34, 109, 444, 4, 2, '#cae9db')
      text(landmarks[i].name, 256, 174, 78, 446)
    } else if (i === LIMIT_50 || i === LIMIT_80) {
      g.scale(2, 1)
      rect(11, 11, 234, 234, 12, ink)
      rect(16, 16, 224, 224, 9, white)
      text('SPEED LIMIT', 128, 52, 31, 200, ink)
      text(i === LIMIT_50 ? '50' : '80', 128, 135, 129, 190, ink)
      text('km/h', 128, 213, 29, 155, ink)
    } else if (i === BUS_STOP) {
      rect(14, 14, 484, 228, 10, blue)
      rect(44, 44, 152, 144, 22, white)
      rect(54, 62, 132, 68, 7, blue)
      for (const x of [69, 155]) {
        rect(x, 167, 25, 37, 7, white)
        rect(x, 147, 19, 19, 9, blue)
      }
      text('BUS', 342, 102, 95, 196)
      text('LINE  01', 342, 181, 44, 213)
    } else if (i === TIMETABLE) {
      rect(12, 12, 488, 45, 6, blue)
      text('MERIDIAN TRANSIT', 256, 36, 31, 430)
      for (let j = 0; j < 5; j++) {
        const y = 72 + j * 34
        rect(32, y, 91, 15, 3, j === 1 ? '#d47026' : blue)
        rect(135, y, 200 - j * 7, 9, 1, '#879fa6')
        text('0' + (j + 5) + '   30', 413, y + 6, 21, 120, ink)
      }
    } else if (i === PARKING) {
      rect(14, 14, 484, 228, 10, blue)
      text('P', 256, 137, 224, 325)
    } else if (i === TRAIL) {
      rect(14, 14, 484, 228, 10, '#69442a')
      text('UNPAVED', 256, 80, 72, 428)
      text('TRAIL', 256, 172, 84, 377)
    } else {
      rect(10, 10, 492, 236, 6, '#f19c2b')
      text('ROAD WORK', 256, 80, 72, 432, ink)
      text('SLOW', 256, 170, 93, 407, ink)
    }
  }
  const t = new CanvasTexture(canvas)
  t.anisotropy = 4
  return t
}
