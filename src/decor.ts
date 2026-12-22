export const DECOR = ['Off', 'Christmas', 'Halloween'] as const
export type Decor = 0 | 1 | 2

export function decoration(value: unknown): Decor {
  if (value === 1 || value === 'christmas') return 1
  if (value === 2 || value === 'halloween') return 2
  return 0
}
