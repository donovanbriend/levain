import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Database } from '../db/database';

@SkipThrottle()
@Controller('healthz')
export class HealthController {
  constructor(private readonly db: Database) {}

  @Get()
  async health() {
    await this.db.anonymous((sql) => sql.query('select 1'));
    return { ok: true };
  }
}
