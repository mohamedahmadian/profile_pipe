import './env'

import { Logger } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import helmet from 'helmet'
import { AppModule } from './app.module'
import { API_PREFIX } from './common/constants'

function allowedOrigins() {
  return (process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule)

  app.setGlobalPrefix(API_PREFIX)

  // The frontend is a separate project; files/images are embedded cross-origin in <img> tags.
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
  app.enableCors({
    origin: allowedOrigins(),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86400,
  })

  // Several instances / a reverse proxy: trust X-Forwarded-* only when explicitly enabled.
  if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1)

  app.enableShutdownHooks()

  const port = Number(process.env.PORT ?? 4000)
  await app.listen(port)
  new Logger('Bootstrap').log(`API listening on http://localhost:${port}/${API_PREFIX}`)
}

void bootstrap()
