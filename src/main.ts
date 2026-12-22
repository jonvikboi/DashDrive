import './style.css'
import { Ignition } from './loading'

const intro = new Ignition()
import('./game')
  .then(({ start }) => start(intro))
  .catch(err => {
    console.error(err)
    intro.error(
      String(err).includes('WebGL')
        ? 'WebGL 2 is unavailable. Enable graphics acceleration and reload the page.'
        : 'Unable to load the drive. Check that all local game files are available and reload.',
    )
  })
