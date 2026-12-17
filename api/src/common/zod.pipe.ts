import { BadRequestException, PipeTransform } from '@nestjs/common';
import { z } from 'zod';

/** Valide le corps de requête avec un schéma zod ; renvoie la première erreur en clair. */
export class ZodPipe<S extends z.ZodType> implements PipeTransform {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.infer<S> {
    const res = this.schema.safeParse(value);
    if (!res.success) {
      const issue = res.error.issues[0];
      const where = issue.path.length ? `${issue.path.join('.')} : ` : '';
      throw new BadRequestException(`${where}${issue.message}`);
    }
    return res.data;
  }
}

export const zDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date attendue au format AAAA-MM-JJ');
export const zTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'heure attendue au format HH:MM');
export const zEmail = z.string().trim().toLowerCase().regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, 'adresse e-mail invalide').max(160);
