export type RoadCell = { time: number; distance: number }
export type RoadPoint = { lat: number; lng: number }
export type RoadResult = {
  order: number[]
  seconds: number
  metres: number
  bookedSeconds: number
  legs: RoadCell[]
  geometry: RoadPoint[][]
  detourGeometry: RoadPoint[][]
  insertion: {
    index: number
    extraSeconds: number
    extraMetres: number
    inbound: RoadCell | null
    outbound: RoadCell | null
  } | null
}

export function routeCost(order: number[], matrix: RoadCell[][]): RoadCell {
  return order.slice(1).reduce(
    (total, next, i) => ({
      time: total.time + matrix[order[i]][next].time,
      distance: total.distance + matrix[order[i]][next].distance,
    }),
    { time: 0, distance: 0 },
  )
}

/** Reorder within contiguous flexible groups, never move locked appointments. */
export function roadOrder(fixed: boolean[], matrix: RoadCell[][]) {
  let order = fixed.map((_, i) => i)
  for (let pass = 0; pass < 10; pass++) {
    let improved = false
    for (let start = 0; start < fixed.length;) {
      if (fixed[start]) {
        start++
        continue
      }
      let end = start + 1
      while (end < fixed.length && !fixed[end]) end++
      for (let from = start; from < end; from++) {
        for (let to = start; to < end; to++) {
          if (from === to) continue
          const trial = [...order]
          const [stop] = trial.splice(from, 1)
          trial.splice(to, 0, stop)
          if (routeCost(trial, matrix).time < routeCost(order, matrix).time) {
            order = trial
            improved = true
          }
        }
      }
      start = end
    }
    if (!improved) break
  }
  return order
}

export function roadInsertion(
  order: number[],
  candidate: number,
  matrix: RoadCell[][],
) {
  if (!order.length) return null
  const original = routeCost(order, matrix)
  let best: RoadResult['insertion'] = null
  for (let index = 0; index <= order.length; index++) {
    const trial = [...order]
    trial.splice(index, 0, candidate)
    const cost = routeCost(trial, matrix)
    const result = {
      index,
      extraSeconds: cost.time - original.time,
      extraMetres: cost.distance - original.distance,
      inbound: index > 0 ? matrix[order[index - 1]][candidate] : null,
      outbound: index < order.length ? matrix[candidate][order[index]] : null,
    }
    if (
      !best ||
      result.extraSeconds < best.extraSeconds ||
      (result.extraSeconds === best.extraSeconds &&
        result.extraMetres < best.extraMetres)
    )
      best = result
  }
  return best
}
