import { serve } from '@hono/node-server'
import { createApp } from './app.js'
import { APP_NAME, APP_VERSION, loadEnvFile, parseConfig } from './config.js'
import { createLogger } from './logger.js'

loadEnvFile()
const config = parseConfig(process.env)
const logger = createLogger(config.logLevel)
const { app } = createApp({ config, logger })

const server = serve(
  {
    fetch: app.fetch,
    port: config.port,
    hostname: config.host,
  },
  (info) => {
    logger.info(`${APP_NAME} v${APP_VERSION} started`, {
      address: `http://${info.address}:${info.port}`,
      authMode: config.authEnabled ? 'private' : 'public',
      rateLimitGlobal: `${config.rateLimit.globalPoints}/${config.rateLimit.windowSeconds}s`,
      rateLimitPerIp: `${config.rateLimit.perIpPoints}/${config.rateLimit.perIpWindowSeconds}s`,
      trustProxy: config.trustProxy,
    })
  },
)

function shutdown(signal: string) {
  logger.info('Shutting down gracefully', { signal })
  server.close((err) => {
    if (err) {
      logger.error('Error while closing server', { error: err.message })
      process.exit(1)
    }
    process.exit(0)
  })
  setTimeout(() => process.exit(1), 5_000).unref()
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))

export default app
