import './style.css'
import { loadAssets } from './assets'
import { Simulation, PERIOD } from './sim'
import { ROUTES } from './route'
import { DriveView } from './render'
import { Sound } from './sound'
import { Controls } from './input'
import { el } from './interface'

async function start() {
  const canvas = el<HTMLCanvasElement>('drive')
  const sim = new Simulation()
  const params = new URLSearchParams(location.search)
  const weather = params.get('weather')
  if (weather === 'rain' || weather === 'storm') {
    sim.events.preview(0, weather === 'rain' ? 'Rain shower' : 'Thunderstorm')
  }
  const route = ROUTES.find(name => name === params.get('road'))
  if (route) sim.selectRoute(route)
  const preset = PERIOD.findIndex(name => name.toLowerCase() === params.get('sky')?.toLowerCase())
  if (preset !== -1) sim.setPeriod(preset)
  const sound = new Sound()
  const { maps, models, deadpool } = await loadAssets(fraction => {
    el('status').textContent = 'Loading scenery  ' + Math.round(fraction * 100) + '%'
  })
  const view = new DriveView(canvas, maps, models, deadpool)
  el('status').textContent = 'Preparing the road…'
  await view.ready
  const controls = new Controls(sim, view, sound)
  const toy = ['off', 'raccoon', 'ghost', 'deadpool'].indexOf(params.get('toy')?.toLowerCase() ?? '')
  if (toy !== -1) {
    view.bobblehead = toy
    el<HTMLSelectElement>('bobblehead').value = String(toy)
  }
  const tick = 1 / 120
  let last = 0,
    lag = 0,
    started = false,
    painted = -Infinity
  function animate(now: number) {
    const dt = last === 0 ? 0 : Math.min(0.16, Math.max(0, (now - last) / 1000))
    last = now
    const input = controls.read()
    if (!controls.paused && !document.hidden) {
      lag += dt
      while (lag >= tick) {
        sim.step(tick, input)
        lag -= tick
      }
      if (started) view.sample(dt)
    }
    controls.ui.update(controls.gamepad)
    sound.update(sim, controls.paused)
    if (!controls.paused || now - painted > 240) {
      view.draw(sim)
      painted = now
    }
    if (!started) {
      el('loading').classList.add('done')
      started = true
      last = 0
    }
    requestAnimationFrame(animate)
  }
  document.addEventListener('visibilitychange', () => {
    last = 0
  })
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault()
    controls.pause(true)
    el('status').textContent = 'Restoring graphics…'
    el('loading').classList.remove('done')
  })
  canvas.addEventListener('webglcontextrestored', () => location.reload())
  if (import.meta.env.DEV && location.search.includes('test')) {
    Object.assign(window, { sim, view, controls, sound })
  }
  requestAnimationFrame(animate)
}
start().catch(err => {
  console.error(err)
  el('status').textContent = String(err).includes('WebGL')
    ? 'WebGL 2 is unavailable. Enable graphics acceleration and reload the page.'
    : 'Unable to load the drive. Check that all local game files are available and reload.'
})
