import haze from './shaders/haze.glsl?raw'
import light from './shaders/light.glsl?raw'
import sky from './shaders/sky.frag?raw'
import ocean from './shaders/ocean.frag?raw'

// Share one horizon across the terrain, sea and sky passes. The sky stays
// visible through the last few percent of a distant rock's silhouette.
export const lighting = haze + light
export const skyFrag = haze + sky
export const waterFS = haze + ocean
