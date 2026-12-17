import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { zDate, ZodPipe } from '../common/zod.pipe';
import { orderSchema } from '../orders/order.schema';
import { StorefrontService } from './storefront.service';

const publicOrderSchema = orderSchema.extend({
  customerPhone: z.string().trim().regex(/^[+\d][\d .-]{8,18}$/, 'numéro de téléphone invalide'),
});

@Controller('public/:slug')
export class StorefrontController {
  constructor(private readonly shop: StorefrontService) {}

  @Get()
  get(@Param('slug') slug: string) {
    return this.shop.shop(slug);
  }

  @Get('slots')
  slots(@Param('slug') slug: string, @Query(new ZodPipe(z.object({ date: zDate }))) q: { date: string }) {
    return this.shop.slots(slug, q.date);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('orders')
  order(@Param('slug') slug: string, @Body(new ZodPipe(publicOrderSchema)) body: z.infer<typeof publicOrderSchema>) {
    return this.shop.order(slug, body);
  }

  @Get('orders/:id')
  receipt(@Param('slug') slug: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.shop.receipt(slug, id);
  }
}
