import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { CurrentSession, Session } from '../auth/session';
import { SessionGuard } from '../auth/session.guard';
import { zDate, zTime, ZodPipe } from '../common/zod.pipe';
import { BakeryService } from './bakery.service';

const settingsSchema = z.object({
  name: z.string().trim().min(2, 'nom trop court').max(80),
  city: z.string().trim().max(80),
  address: z.string().trim().max(160),
  phone: z.string().trim().max(30),
  slotMinutes: z.union([z.literal(15), z.literal(20), z.literal(30), z.literal(60)]),
  slotCapacity: z.number().int().min(1).max(200),
  leadHours: z.number().int().min(0).max(336),
  bookingDays: z.number().int().min(1).max(120),
  hours: z.array(z.object({ weekday: z.number().int().min(1).max(7), opens: zTime, closes: zTime })).max(28),
  closures: z.array(z.object({ day: zDate, reason: z.string().trim().max(80).default('') })).max(100),
});

@UseGuards(SessionGuard)
@Controller('bakery')
export class BakeryController {
  constructor(private readonly bakery: BakeryService) {}

  @Get()
  get(@CurrentSession() s: Session) {
    return this.bakery.get(s.bakeryId);
  }

  @Put()
  update(@CurrentSession() s: Session, @Body(new ZodPipe(settingsSchema)) body: z.infer<typeof settingsSchema>) {
    return this.bakery.update(s.bakeryId, body);
  }
}
