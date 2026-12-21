import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { httpCompressionMiddleware } from './common/http-compression';
import { isPerfTelemetryEnabled, perfHttpMiddleware } from './common/perf-telemetry';

/** Loads root/local .env files in dev without overriding explicit environment variables. */
function loadLocalEnvFiles(): void {
  const candidates = [path.resolve(process.cwd(), '.env'), path.resolve(process.cwd(), '..', '.env')];
  for (const filePath of candidates) {
    if (!fs.existsSync(filePath)) continue;
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = val;
    }
  }
}

async function bootstrap() {
  loadLocalEnvFiles();
  const logger = new Logger('LemonBoardsBootstrap');
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  app.setGlobalPrefix('api');
  app.use(perfHttpMiddleware);
  app.use(httpCompressionMiddleware);
  if (isPerfTelemetryEnabled()) {
    logger.log('Perf telemetry enabled (GET /api/health/perf, POST /api/health/perf/reset)');
  }
  app.enableCors({
    origin: process.env.CORS_ORIGIN || '*',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    allowedHeaders:
      'Content-Type, Authorization, If-None-Match, x-api-key, x-admin-token, x-profile-id, x-profile-name, x-profile-type, x-workstation-user, x-mcp-client',
    exposedHeaders: 'ETag, X-Total-Count, X-Has-More',
  });
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Lemon Boards API')
    .setDescription(
      'Bounded pastel boards with pinned notes, characters, ПК-1/ПК-2/ПК-3 workstations, Media Hub player, todo progress and Lemon Seasons neurons.',
    )
    .setVersion('0.1.0')
    .build();
  const doc = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, doc);

  const port = Number(process.env.PORT || 3060);
  await app.listen(port, '0.0.0.0');
  logger.log(`Lemon Boards API listening on http://0.0.0.0:${port}/api`);
  logger.log(`Swagger UI: http://localhost:${port}/api/docs`);
  logger.log(`MCP JSON-RPC: http://localhost:${port}/api/mcp`);
}

void bootstrap();
