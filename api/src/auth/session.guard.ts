import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Session, SESSION_COOKIE } from './session';

/** Exige un cookie de session valide ; la boulangerie vient du jeton, jamais du client. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const token = req.cookies?.[SESSION_COOKIE];
    if (!token) throw new UnauthorizedException('Connectez-vous pour continuer.');
    try {
      const p = await this.jwt.verifyAsync<{ sub: string; bid: string; demo?: boolean }>(token);
      req.session = { userId: p.sub, bakeryId: p.bid, demo: !!p.demo } satisfies Session;
      return true;
    } catch {
      throw new UnauthorizedException('Session expirée : reconnectez-vous.');
    }
  }
}
