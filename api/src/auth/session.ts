import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface Session {
  userId: string;
  bakeryId: string;
  demo: boolean;
}

export const SESSION_COOKIE = 'levain_session';

/** Session déposée sur la requête par SessionGuard. */
export const CurrentSession = createParamDecorator((_: unknown, ctx: ExecutionContext): Session => {
  return ctx.switchToHttp().getRequest().session;
});
