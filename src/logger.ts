export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

const WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
}

export interface Logger {
  debug(msg: string, meta?: Record<string, unknown>): void
  info(msg: string, meta?: Record<string, unknown>): void
  warn(msg: string, meta?: Record<string, unknown>): void
  error(msg: string, meta?: Record<string, unknown>): void
}

export function createLogger(level: LogLevel = 'info'): Logger {
  const threshold = WEIGHT[level]
  const write = (lvl: LogLevel, msg: string, meta?: Record<string, unknown>) => {
    if (WEIGHT[lvl] < threshold) return
    const entry = JSON.stringify({
      ts: new Date().toISOString(),
      level: lvl,
      msg,
      ...meta,
    })
    if (lvl === 'error' || lvl === 'warn') console.error(entry)
    else console.log(entry)
  }
  return {
    debug: (msg, meta) => write('debug', msg, meta),
    info: (msg, meta) => write('info', msg, meta),
    warn: (msg, meta) => write('warn', msg, meta),
    error: (msg, meta) => write('error', msg, meta),
  }
}
