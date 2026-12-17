import { INestApplication } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

/** Réglages HTTP communs à la production et aux tests. */
export function configure(app: INestApplication) {
  const express = app as NestExpressApplication;
  // Derrière nginx-proxy-manager : faire confiance au proxy local pour l'IP client (limites de débit).
  express.set('trust proxy', ['loopback', 'uniquelocal']);
  // En HTTPS (production derrière le proxy) seulement : forcer https et HSTS casserait le mode dev en http.
  const https = process.env.HTTPS_ONLY === 'true';
  app.use(
    helmet({
      strictTransportSecurity: https,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", 'data:'],
          styleSrc: ["'self'", "'unsafe-inline'"],
          fontSrc: ["'self'"],
          scriptSrc: ["'self'"],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: https ? [] : null,
        },
      },
    }),
  );
  app.use(cookieParser());
  app.setGlobalPrefix('api', { exclude: ['healthz'] });
  app.enableShutdownHooks();
}
