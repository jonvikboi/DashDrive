import type { Arrival } from './oncoming'
import { clearance, fleet, isResponder, separation } from './fleet'
import { clamp, RAIL, smooth } from './route'

const shoulder = (v: Arrival) => RAIL - 0.1 - fleet[v.shape].width * 0.5
const answering = (v: Arrival) => isResponder(v.shape) && v.crashAge === undefined

// Positive gap means the emergency vehicle has yet to reach this driver.
// Hold the gap open until the rear bumper has cleared, even on a long semi.
function approach(gap: number, span: number) {
  return smooth(-span - 13, -span - 4, gap) * (1 - smooth(span + 46, span + 85, gap))
}

export function giveWay(
  v: Arrival,
  flow: Arrival[],
  opposite: Arrival[] | undefined,
  incoming: boolean,
  dt: number,
  lane = v.lane,
  blocked = 0,
) {
  const side = incoming ? 1 : -1
  const responder = answering(v)
  let edge = 0,
    pass = 0
  for (const other of flow) {
    if (other === v || other.crashAge !== undefined || responder === answering(other)) continue
    const gap = (responder ? 1 : -1) * side * (v.s - other.s)
    const amount = approach(gap, separation(v.shape, other.shape))
    if (responder) {
      // Both vehicles share their half of the road, using the paved shoulder.
      const inside = shoulder(other) - clearance(v.shape, other.shape) - 0.14
      pass = Math.max(pass, amount * (Math.abs(v.lane) - inside))
    } else edge = Math.max(edge, amount)
  }
  let facing = 0
  if (opposite && !responder) {
    for (const unit of opposite)
      if (answering(unit))
        facing = Math.max(facing, approach(side * (v.s - unit.s), separation(v.shape, unit.shape)))
  }
  // Leave the patrol car's occupied shoulder clear during roadside assistance.
  const pull = Math.max(edge, facing)
  const goal =
    side *
    Math.min(shoulder(v), side * lane + (pull * (shoulder(v) - Math.abs(v.lane)) - pass) * (1 - blocked))
  const before = v.lateral
  const rate = clamp((goal - before) * 3.3, -1.72, 1.72)
  v.lateral += rate * dt
  v.laneSpeed = rate
  if (!pull && !pass && Math.abs(goal - v.lateral) < 0.001) v.lateral = goal
  return Math.min(1 - 0.69 * edge, 1 - 0.07 * facing)
}

// A siren is not permission to drive through the car in front. Only
// disregard it once both bodies actually fit side by side.
export function leaderOf(flow: Arrival[], index: number, step: number) {
  const v = flow[index]
  for (let i = index + step; flow[i]; i += step) {
    const other = flow[i]
    if (Math.abs(other.lateral - v.lateral) < clearance(other.shape, v.shape) + 0.055) return other
  }
}
