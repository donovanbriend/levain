import { Body, Controller, Get, HttpCode, Post, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { z } from 'zod';
import { zEmail, ZodPipe } from '../common/zod.pipe';
import { DemoService } from '../demo/demo.service';
import { AuthService } from './auth.service';
import { CurrentSession, Session, SESSION_COOKIE } from './session';
import { SessionGuard } from './session.guard';

const RESERVED = new Set(['api', 'app', 'admin', 'demo', 'levain', 'www', 'connexion', 'inscription']);

const signupSchema = z.object({
  bakeryName: z.string().trim().min(2, 'nom de la boulangerie trop court').max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'lettres minuscules, chiffres et tirets uniquement')
    .min(3, 'au moins 3 caractères')
    .max(40)
    .refine((s) => !RESERVED.has(s), 'cette adresse est réservée'),
  city: z.string().trim().max(80).default(''),
  name: z.string().trim().max(80).default(''),
  email: zEmail,
  password: z.string().min(10, 'au moins 10 caractères').max(200),
});

const loginSchema = z.object({ email: zEmail, password: z.string().min(1).max(200) });

const WEEK = 7 * 24 * 3600 * 1000;

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly demo: DemoService,
  ) {}

  private async open(res: Response, session: Session) {
    res.cookie(SESSION_COOKIE, await this.auth.sign(session), {
      httpOnly: true,
      sameSite: 'lax',
      // Derrière le proxy HTTPS, req.secure vient de X-Forwarded-Proto (trust proxy).
      secure: res.req.secure,
      maxAge: WEEK,
      path: '/',
    });
    return this.auth.me(session);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('signup')
  async signup(@Body(new ZodPipe(signupSchema)) body: z.infer<typeof signupSchema>, @Res({ passthrough: true }) res: Response) {
    return this.open(res, await this.auth.signup(body));
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(@Body(new ZodPipe(loginSchema)) body: z.infer<typeof loginSchema>, @Res({ passthrough: true }) res: Response) {
    return this.open(res, await this.auth.login(body.email, body.password));
  }

  /** Connexion en un clic à la boulangerie de démonstration. */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('demo')
  @HttpCode(200)
  async demoLogin(@Res({ passthrough: true }) res: Response) {
    return this.open(res, await this.demo.session());
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(SESSION_COOKIE, { path: '/' });
  }

  @UseGuards(SessionGuard)
  @Get('me')
  me(@CurrentSession() session: Session) {
    return this.auth.me(session);
  }
}
