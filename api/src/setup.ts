import { INestApplication } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

/** Réglages HTTP communs à la production et aux tests. */
export function configure(app: INestApplication) {
  const express = app as NestExpressApplication;
  // Derrière nginx-proxy-manager : faire confiance au proxy local pour l'IP client (limites de débit).
  express.set('trust proxy', ['loopback', 'uniquelocal']);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", 'data:'],
          styleSrc: ["'self'", "'unsafe-inline'"],
          fontSrc: ["'self'"],
          scriptSrc: ["'self'"],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
    }),
  );
  app.use(cookieParser());
  app.setGlobalPrefix('api', { exclude: ['healthz'] });
  app.enableShutdownHooks();
}
