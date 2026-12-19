export const efforts = ['low', 'medium', 'high', 'xhigh', 'max'] as const
export type Effort = (typeof efforts)[number]
export const defaultEffort: Effort = 'medium'
export function isEffort(value: unknown): value is Effort {
  return efforts.some((e) => e === value)
}

export type AstraUsage = {
  model: string
  requested: Effort
  effort?: Effort
  input: number
  output: number
  total: number
  reasoning?: number
  cached?: number
  frames?: number
  audio?: boolean
  requests?: number
}

function count(n: unknown): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
}

// Only use API metadata. Never derive counts from captions, elapsed time or the selected level.
export function readUsage(value: unknown): AstraUsage | undefined {
  if (!value || typeof value !== 'object') return
  const u = value as Partial<AstraUsage>
  if (
    typeof u.model !== 'string' ||
    !/^gpt-[a-z0-9.-]{1,70}$/.test(u.model) ||
    !isEffort(u.requested) ||
    !count(u.input) ||
    !count(u.output) ||
    !count(u.total) ||
    u.total !== u.input + u.output
  )
    return
  const usage: AstraUsage = {
    model: u.model,
    requested: u.requested,
    input: u.input,
    output: u.output,
    total: u.total,
  }
  if (u.requests === 1 || u.requests === 4) usage.requests = u.requests
  if (isEffort(u.effort)) usage.effort = u.effort
  if (count(u.reasoning) && u.reasoning <= u.output) usage.reasoning = u.reasoning
  if (count(u.cached) && u.cached <= u.input) usage.cached = u.cached
  if (count(u.frames)) usage.frames = u.frames
  if (typeof u.audio === 'boolean') usage.audio = u.audio
  return usage
}
