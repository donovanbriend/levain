import { DynamicModule, Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { existsSync } from 'node:fs';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { BakeryController } from './bakery/bakery.controller';
import { BakeryService } from './bakery/bakery.service';
import { CatalogController } from './catalog/catalog.controller';
import { CatalogService } from './catalog/catalog.service';
import { Clock } from './common/clock';
import { HealthController } from './common/health.controller';
import { Database } from './db/database';
import { DemoService } from './demo/demo.service';
import { OrdersController } from './orders/orders.controller';
import { OrdersService } from './orders/orders.service';
import { StorefrontController } from './storefront/storefront.controller';
import { StorefrontService } from './storefront/storefront.service';
import { WaitlistController } from './waitlist/waitlist.controller';

export interface AppOptions {
  database: Database;
  clock: Clock;
  jwtSecret: string;
  /** Dossier du front compilé, servi en SPA (production uniquement). */
  webDir?: string;
}

@Global()
@Module({})
class CoreModule {
  static with(opts: AppOptions): DynamicModule {
    return {
      module: CoreModule,
      providers: [
        { provide: Database, useValue: opts.database },
        { provide: Clock, useValue: opts.clock },
      ],
      exports: [Database, Clock],
    };
  }
}

@Module({})
export class AppModule {
  static with(opts: AppOptions): DynamicModule {
    const web =
      opts.webDir && existsSync(opts.webDir)
        ? [ServeStaticModule.forRoot({ rootPath: opts.webDir, exclude: ['/api/{*path}', '/healthz'] })]
        : [];
    return {
      module: AppModule,
      imports: [
        CoreModule.with(opts),
        JwtModule.register({ secret: opts.jwtSecret, signOptions: { expiresIn: '7d' } }),
        ScheduleModule.forRoot(),
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
        ...web,
      ],
      controllers: [
        HealthController, AuthController, BakeryController, CatalogController, OrdersController,
        StorefrontController, WaitlistController,
      ],
      providers: [
        AuthService, BakeryService, CatalogService, OrdersService, StorefrontService, DemoService,
        { provide: APP_GUARD, useClass: ThrottlerGuard },
      ],
    };
  }
}
