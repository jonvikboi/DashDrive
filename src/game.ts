import { loadAssets } from './assets'
import { Simulation, PERIOD } from './sim'
import { ROUTES } from './route'
import { DriveView } from './render'
import { Sound } from './sound'
import { Controls } from './input'
import { el } from './interface'

import type { Ignition } from './loading'

export async function start(intro: Ignition) {
  const canvas = el<HTMLCanvasElement>('drive')
  const sim = new Simulation()
  const params = new URLSearchParams(location.search)
  const lamps = ['off', 'low', 'high'].indexOf(params.get('lights')?.toLowerCase() ?? '')
  if (lamps >= 0) sim.lights = lamps
  const weather = params.get('weather')
  if (weather === 'rain' || weather === 'storm') {
    sim.events.preview(0, weather === 'rain' ? 'Rain shower' : 'Thunderstorm')
  }
  const route = ROUTES.find(name => name === params.get('road'))
  sim.selectRoute(route ?? 'island')
  const preset = PERIOD.findIndex(name => name.toLowerCase() === params.get('sky')?.toLowerCase())
  if (preset !== -1) sim.setPeriod(preset)
  const sound = new Sound()
  intro.progress(0.18, 'Loading scenery')
  const { maps, models, deadpool, vehicles } = await loadAssets(fraction => {
    intro.progress(0.18 + fraction * 0.36, 'Loading scenery')
  })
  intro.progress(0.59, 'Building world')
  await intro.paint()
  const view = new DriveView(canvas, maps, models, deadpool, vehicles)
  intro.progress(0.855, 'Preparing the road')
  await view.ready
  intro.progress(0.96, 'Starting dashcam')
  await intro.paint()
  const controls = new Controls(sim, view, sound)
  const toy = ['off', 'raccoon', 'ghost', 'deadpool'].indexOf(params.get('toy')?.toLowerCase() ?? '')
  if (toy !== -1) {
    view.bobblehead = toy
    el<HTMLSelectElement>('bobblehead').value = String(toy)
  }
  const tick = 1 / 120
  let last = 0,
    lag = 0,
    painted = -Infinity
  function animate(now: number) {
    const dt = last === 0 ? 0 : Math.min(0.16, Math.max(0, (now - last) / 1000))
    last = now
    controls.map.tick(now)
    const input = controls.read()
    if (!controls.paused && !document.hidden) {
      lag += dt
      while (lag >= tick) {
        sim.step(tick, input)
        lag -= tick
      }
      if (dt) view.sample(dt)
    }
    controls.ui.update(controls.gamepad)
    sound.update(sim, controls.paused)
    if (controls.map.active ? controls.map.needsDraw : !controls.paused || now - painted > 240) {
      view.draw(sim)
      painted = now
    }
    requestAnimationFrame(animate)
  }
  document.addEventListener('visibilitychange', () => {
    last = 0
  })
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault()
    controls.pause(true)
    intro.error('Restoring graphics…')
  })
  canvas.addEventListener('webglcontextrestored', () => location.reload())
  // Render a complete frame before the dial reaches redline. Run the
  // simulation from the moment the shutter unlocks, including its travel.
  controls.ui.update()
  view.draw(sim)
  await intro.reveal(() => {
    last = performance.now()
    requestAnimationFrame(animate)
  })
  if (import.meta.env.DEV && location.search.includes('test')) {
    Object.assign(window, { sim, view, controls, sound })
  }
}
