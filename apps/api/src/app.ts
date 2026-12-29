import 'reflect-metadata';
import { type DynamicModule, Module } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { toNodeHandler } from 'better-auth/node';
import { AccessController } from './access/access.controller.js';
import { AccessGuard } from './access/access.guard.js';
import { AccessService } from './access/access.service.js';
import { Database } from './db/database.js';
import { ENV, type Env } from './env.js';
import { HealthController } from './health.controller.js';

@Module({})
class AppModule {
  static with(env: Env): DynamicModule {
    return {
      module: AppModule,
      controllers: [HealthController, AccessController],
      providers: [
        { provide: ENV, useValue: env },
        Database,
        AccessService,
        { provide: APP_GUARD, useClass: AccessGuard },
      ],
    };
  }
}

export async function createApp(env: Env): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.with(env), {
    logger: ['error', 'warn'],
    // Better Auth reads the raw request, so nothing may parse the body before it.
    bodyParser: false,
  });
  app.disable('x-powered-by');
  app.setGlobalPrefix('api');
  app.use('/api/auth', toNodeHandler(app.get(AccessService).auth));
  app.enableShutdownHooks();
  return app;
}
