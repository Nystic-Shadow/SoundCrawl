export class HttpError extends Error {
  readonly status: number
  readonly expose = true
  readonly retryAfter?: number
  readonly code?: string

  constructor(status: number, message: string, opts?: { retryAfter?: number; code?: string }) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.retryAfter = opts?.retryAfter
    this.code = opts?.code
  }
}

export class UpstreamError extends Error {
  readonly status?: number
  readonly retryable: boolean
  readonly retryAfter: number
  readonly host?: string

  constructor(
    message: string,
    opts: { status?: number; retryable?: boolean; retryAfter?: number; host?: string; cause?: unknown } = {},
  ) {
    super(message, opts.cause !== undefined ? { cause: opts.cause } : undefined)
    this.name = 'UpstreamError'
    this.status = opts.status
    this.retryable = opts.retryable ?? false
    this.retryAfter = opts.retryAfter ?? 0
    this.host = opts.host
  }
}

export function describeError(err: unknown): {
  status: number
  message: string
  retryAfter?: number
} {
  if (err instanceof HttpError) {
    return { status: err.status, message: err.message, retryAfter: err.retryAfter }
  }
  if (err instanceof UpstreamError) {
    if (err.status === 404) return { status: 404, message: 'Resource not found upstream' }
    if (err.status === 429) {
      return {
        status: 429,
        message: 'Upstream rate limit reached, try again shortly',
        retryAfter: err.retryAfter > 0 ? Math.ceil(err.retryAfter) : undefined,
      }
    }
    if (err.cause instanceof Error && (err.cause.name === 'TimeoutError' || err.cause.name === 'AbortError')) {
      return { status: 504, message: 'Upstream request timed out' }
    }
    return { status: 502, message: 'Upstream request failed' }
  }
  if (err instanceof Error) {
    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
      return { status: 504, message: 'Upstream request timed out' }
    }
    if (err.name === 'SyntaxError' || err.message === 'fetch failed') {
      return { status: 502, message: 'Upstream request failed' }
    }
  }
  return { status: 500, message: 'Internal server error' }
}
