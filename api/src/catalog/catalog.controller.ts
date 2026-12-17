import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { CurrentSession, Session } from '../auth/session';
import { SessionGuard } from '../auth/session.guard';
import { ZodPipe } from '../common/zod.pipe';
import { CatalogService } from './catalog.service';

const productSchema = z.object({
  name: z.string().trim().min(1, 'nom requis').max(80),
  description: z.string().trim().max(400).default(''),
  category: z.string().trim().max(40).default(''),
  active: z.boolean().default(true),
  variants: z
    .array(
      z.object({
        id: z.uuid().optional(),
        label: z.string().trim().max(40).default(''),
        priceCents: z.number().int().min(0).max(1_000_000),
      }),
    )
    .min(1, 'au moins un prix')
    .max(12),
});

@UseGuards(SessionGuard)
@Controller('products')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  list(@CurrentSession() s: Session) {
    return this.catalog.list(s.bakeryId);
  }

  @Post()
  create(@CurrentSession() s: Session, @Body(new ZodPipe(productSchema)) body: z.infer<typeof productSchema>) {
    return this.catalog.create(s.bakeryId, body);
  }

  @Put('order')
  reorder(@CurrentSession() s: Session, @Body(new ZodPipe(z.object({ ids: z.array(z.uuid()).max(500) }))) body: { ids: string[] }) {
    return this.catalog.reorder(s.bakeryId, body.ids);
  }

  @Put(':id')
  update(
    @CurrentSession() s: Session,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(productSchema)) body: z.infer<typeof productSchema>,
  ) {
    return this.catalog.update(s.bakeryId, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentSession() s: Session, @Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.remove(s.bakeryId, id);
  }
}
