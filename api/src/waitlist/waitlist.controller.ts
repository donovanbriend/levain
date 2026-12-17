import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { zEmail, ZodPipe } from '../common/zod.pipe';
import { Database } from '../db/database';

const schema = z.object({ email: zEmail, bakeryName: z.string().trim().max(80).default('') });

/** Liste d'attente de la page tarifs : on note l'intérêt, sans rien vendre. */
@Controller('waitlist')
export class WaitlistController {
  constructor(private readonly db: Database) {}

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post()
  @HttpCode(204)
  async join(@Body(new ZodPipe(schema)) body: z.infer<typeof schema>) {
    await this.db.anonymous((sql) =>
      sql.query(`insert into waitlist (email, bakery_name) values ($1, $2) on conflict do nothing`, [body.email, body.bakeryName]),
    );
  }
}
