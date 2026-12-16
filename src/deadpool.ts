import * as T from 'three'

export type Deadpool = {
  body: T.BufferGeometry
  head: T.BufferGeometry
  pivots: T.Vector3[]
  map: T.Texture
}

// The prepared GLB is in metres. Put it in the dashboard camera's units
// while preserving the pivot and the original paint of the imported toy.
export function deadpoolFigure(scene: T.Group): Deadpool {
  const scale = 2.71 / 0.135
  const base = scene.getObjectByName('Deadpool_Base') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  const head = scene.getObjectByName('Deadpool_Mask') as T.Mesh
  const pivots = ['Deadpool_Head', 'Spring_L', 'Spring_R'].map(name =>
    scene.getObjectByName(name)!.position.clone().multiplyScalar(scale),
  )
  const map = base.material.map!
  // Cabin lighting operates on the recorded shades of the paint.
  map.colorSpace = T.NoColorSpace
  function piece(geometry: T.BufferGeometry) {
    geometry.scale(scale, scale, scale)
    const uv = geometry.getAttribute('uv')
    const weights = geometry.getAttribute('skinWeight')
    const joints = geometry.getAttribute('skinIndex')
    const ink = new T.BufferAttribute(new Float32Array(uv.count * 4), 4)
    for (let i = 0; i < uv.count; i++)
      ink.setXYZW(i, uv.getX(i), uv.getY(i), weights?.getY(i) ?? 0, 2 + Math.max(1, joints?.getY(i) ?? 0))
    geometry.setAttribute('ink', ink)
    geometry.deleteAttribute('uv')
    geometry.deleteAttribute('skinIndex')
    geometry.deleteAttribute('skinWeight')
    return geometry
  }
  return { body: piece(base.geometry), head: piece(head.geometry), pivots, map }
}
