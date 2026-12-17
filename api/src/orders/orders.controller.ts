import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { CurrentSession, Session } from '../auth/session';
import { SessionGuard } from '../auth/session.guard';
import { zDate, ZodPipe } from '../common/zod.pipe';
import { orderSchema } from './order.schema';
import { OrdersService } from './orders.service';

const manualSchema = orderSchema.extend({ source: z.enum(['telephone', 'comptoir']) });

@UseGuards(SessionGuard)
@Controller()
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get('orders')
  list(@CurrentSession() s: Session, @Query(new ZodPipe(z.object({ date: zDate.optional(), q: z.string().trim().min(1).max(60).optional() }))) query: { date?: string; q?: string }) {
    if (query.q) return this.orders.search(s.bakeryId, query.q);
    return this.orders.byDate(s.bakeryId, query.date ?? this.orders.today());
  }

  @Get('orders/calendar')
  calendar(@CurrentSession() s: Session, @Query(new ZodPipe(z.object({ from: zDate, days: z.coerce.number().int().min(1).max(62).default(14) }))) q: { from: string; days: number }) {
    return this.orders.calendar(s.bakeryId, q.from, q.days);
  }

  /** Commande prise au téléphone ou au comptoir. */
  @Post('orders')
  create(@CurrentSession() s: Session, @Body(new ZodPipe(manualSchema)) body: z.infer<typeof manualSchema>) {
    const { source, ...input } = body;
    return this.orders.create(s.bakeryId, source, input);
  }

  @Patch('orders/:id/status')
  status(
    @CurrentSession() s: Session,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(z.object({ status: z.enum(['a_preparer', 'prete', 'retiree', 'annulee']) }))) body: { status: 'a_preparer' | 'prete' | 'retiree' | 'annulee' },
  ) {
    return this.orders.setStatus(s.bakeryId, id, body.status);
  }

  @Get('production')
  production(@CurrentSession() s: Session, @Query(new ZodPipe(z.object({ date: zDate }))) q: { date: string }) {
    return this.orders.production(s.bakeryId, q.date);
  }
}
